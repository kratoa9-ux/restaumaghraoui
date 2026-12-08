import { createHash, randomBytes } from "node:crypto";
import { initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import {
  FieldValue,
  Timestamp,
  getFirestore,
  type Transaction,
} from "firebase-admin/firestore";
import { HttpsError, onCall } from "firebase-functions/v2/https";
import {
  assertLastOwnerProtected,
  buildLiveWhatsAppOrderUrl,
  calculateServerOrderTotals,
  evaluateRateLimitWindow,
  formatLiveWhatsAppOrderMessage,
  isValidEmail,
  isValidId,
  isValidOrderStatusTransition,
  isValidSlug,
  validateCustomerInput,
  type AuthoritativeMenuItem,
  type MemberStatus,
  type OrderStatus,
  type TenantRole,
} from "./logic.js";

initializeApp();

const DATABASE_ID =
  process.env.FIRESTORE_DATABASE_ID ||
  "ai-studio-restaumaghraoui-42cba512-4475-49fd-ba7e-71ba67a11bb3";

const db = getFirestore(DATABASE_ID);
const auth = getAuth();

const REGION = "europe-west2";
const INVITATION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const RATE_LIMIT_MAX_ORDERS = 5;
const RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000;
const RATE_LIMIT_TTL_MS = 2 * RATE_LIMIT_WINDOW_MS;

type AuthContext = { uid: string; token: Record<string, unknown> } | undefined;

async function assertPlatformOwnerInTx(
  tx: Transaction,
  authContext: AuthContext
): Promise<string> {
  if (!authContext?.uid) {
    throw new HttpsError("unauthenticated", "Authentication required.");
  }
  if (authContext.token.email_verified !== true) {
    throw new HttpsError("permission-denied", "Verified email is required.");
  }
  if (authContext.token.platformRole !== "platform_owner") {
    throw new HttpsError(
      "permission-denied",
      "Platform owner custom claim is required."
    );
  }

  const adminSnap = await tx.get(db.collection("platformAdmins").doc(authContext.uid));
  if (!adminSnap.exists) {
    throw new HttpsError(
      "permission-denied",
      "Platform admin registry entry not found."
    );
  }
  const data = adminSnap.data();
  if (data?.role !== "platform_owner" || data?.status !== "active") {
    throw new HttpsError(
      "permission-denied",
      "Platform admin record is not active."
    );
  }

  return authContext.uid;
}

async function assertTenantRoleInTx(
  tx: Transaction,
  authContext: AuthContext,
  restaurantId: string,
  allowedRoles: readonly TenantRole[]
): Promise<{
  uid: string;
  isPlatform: boolean;
  restaurantData: FirebaseFirestore.DocumentData;
}> {
  if (!authContext?.uid) {
    throw new HttpsError("unauthenticated", "Authentication required.");
  }
  if (authContext.token.email_verified !== true) {
    throw new HttpsError("permission-denied", "Verified email is required.");
  }

  const restaurantRef = db.collection("restaurants").doc(restaurantId);
  const restSnap = await tx.get(restaurantRef);
  if (!restSnap.exists) {
    throw new HttpsError("not-found", "Restaurant does not exist.");
  }
  const restaurantData = restSnap.data()!;

  if (authContext.token.platformRole === "platform_owner") {
    const adminSnap = await tx.get(db.collection("platformAdmins").doc(authContext.uid));
    if (
      adminSnap.exists &&
      adminSnap.data()?.role === "platform_owner" &&
      adminSnap.data()?.status === "active"
    ) {
      return { uid: authContext.uid, isPlatform: true, restaurantData };
    }
  }

  if (restaurantData.status !== "active") {
    throw new HttpsError(
      "failed-precondition",
      "Restaurant is currently suspended."
    );
  }

  const memberSnap = await tx.get(
    restaurantRef.collection("members").doc(authContext.uid)
  );
  if (!memberSnap.exists) {
    throw new HttpsError("permission-denied", "Not a member of this restaurant.");
  }

  const member = memberSnap.data();
  if (
    member?.status !== "active" ||
    member?.restaurantId !== restaurantId ||
    !allowedRoles.includes(member?.role as TenantRole)
  ) {
    throw new HttpsError(
      "permission-denied",
      "Insufficient restaurant role for this operation."
    );
  }

  return { uid: authContext.uid, isPlatform: false, restaurantData };
}

function generateOrderRef(prefix = "MR"): string {
  const safePrefix = /^[A-Z0-9]{2,6}$/.test(prefix) ? prefix : "MR";
  const now = new Date();
  const yy = String(now.getUTCFullYear()).slice(-2);
  const mm = String(now.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(now.getUTCDate()).padStart(2, "0");
  const token = randomBytes(4).toString("hex").toUpperCase();
  return `${safePrefix}-${yy}${mm}${dd}-${token}`;
}

function resolveRateLimitSubject(
  request: { auth?: AuthContext; rawRequest?: { ip?: string; headers?: Record<string, unknown> } },
  customerPhone: string
): string {
  if (request.auth?.uid) {
    return `uid:${request.auth.uid}`;
  }

  const directIp = typeof request.rawRequest?.ip === "string" ? request.rawRequest.ip.trim() : "";
  if (directIp && directIp !== "unknown") {
    return `ip:${directIp}`;
  }

  const forwarded = request.rawRequest?.headers?.["x-forwarded-for"];
  if (typeof forwarded === "string" && forwarded.trim().length > 0) {
    const parts = forwarded
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const lastHop = parts[parts.length - 1];
    if (lastHop) {
      return `ip:${lastHop}`;
    }
  }

  const phoneDigits = customerPhone.replace(/\D/g, "");
  return `phone:${phoneDigits}`;
}

export const createRestaurantTenant = onCall(
  { region: REGION, enforceAppCheck: true },
  async (request) => {
    const payload = (request.data ?? {}) as Record<string, unknown>;
    const slug = typeof payload.slug === "string" ? payload.slug.trim().toLowerCase() : "";
    const name = typeof payload.name === "string" ? payload.name.trim() : "";
    const ownerEmail =
      typeof payload.ownerEmail === "string"
        ? payload.ownerEmail.trim().toLowerCase()
        : "";
    const whatsappNumber =
      typeof payload.whatsappNumber === "string"
        ? payload.whatsappNumber.trim()
        : "";

    if (!isValidSlug(slug)) {
      throw new HttpsError("invalid-argument", "Invalid restaurant slug.");
    }
    if (name.length < 2 || name.length > 120) {
      throw new HttpsError("invalid-argument", "Invalid restaurant name.");
    }
    if (!isValidEmail(ownerEmail)) {
      throw new HttpsError("invalid-argument", "Valid ownerEmail is required.");
    }
    if (whatsappNumber.length > 0 && !/^[1-9][0-9]{7,14}$/.test(whatsappNumber)) {
      throw new HttpsError("invalid-argument", "Invalid WhatsApp number format.");
    }

    const ownerUser = await auth.getUserByEmail(ownerEmail).catch(() => null);
    if (!ownerUser || ownerUser.disabled || !ownerUser.emailVerified || !ownerUser.email) {
      throw new HttpsError(
        "failed-precondition",
        "Target owner must exist as an active, email-verified Firebase Auth user."
      );
    }

    const restaurantId = slug;
    const restaurantRef = db.collection("restaurants").doc(restaurantId);
    const publicRef = db.collection("publicStorefronts").doc(slug);
    const memberRef = restaurantRef.collection("members").doc(ownerUser.uid);

    await db.runTransaction(async (tx) => {
      await assertPlatformOwnerInTx(tx, request.auth);

      const [restSnap, pubSnap] = await Promise.all([
        tx.get(restaurantRef),
        tx.get(publicRef),
      ]);
      if (restSnap.exists || pubSnap.exists) {
        throw new HttpsError(
          "already-exists",
          `Restaurant or storefront slug "${slug}" already exists.`
        );
      }

      const branding = {
        logoUrl: "",
        primaryColor: "#FFB800",
        accentColor: "#e63946",
      };
      const ordering = {
        whatsappNumber,
        whatsappEnabled: whatsappNumber.length > 0,
        currencyCode: "USD",
        currencySymbol: "$",
        orderRefPrefix: "MR",
      };
      const deliveryConfig = {
        enabled: true,
        fee: 2.5,
        freeThreshold: 30,
      };

      tx.set(restaurantRef, {
        id: restaurantId,
        slug,
        name,
        heroTitle: name.toUpperCase().slice(0, 80),
        subtitle: "Freshly Prepared Online Menu",
        isPublished: true,
        isDemo: false,
        status: "active",
        ownerCount: 1,
        branding,
        ordering,
        deliveryConfig,
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      });

      tx.set(publicRef, {
        restaurantId,
        slug,
        name,
        heroTitle: name.toUpperCase().slice(0, 80),
        subtitle: "Freshly Prepared Online Menu",
        isPublished: true,
        isDemo: false,
        status: "active",
        branding,
        ordering,
        deliveryConfig,
        updatedAt: FieldValue.serverTimestamp(),
      });

      tx.set(memberRef, {
        uid: ownerUser.uid,
        restaurantId,
        role: "restaurant_owner",
        status: "active",
        email: ownerUser.email!.toLowerCase(),
        displayName: (ownerUser.displayName || name).slice(0, 120),
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      });
    });

    return { restaurantId, slug, ownerUid: ownerUser.uid };
  }
);

export const setRestaurantStatus = onCall(
  { region: REGION, enforceAppCheck: true },
  async (request) => {
    const payload = (request.data ?? {}) as Record<string, unknown>;
    const restaurantId = payload.restaurantId;
    const status = payload.status;
    const isPublished = payload.isPublished;

    if (!isValidId(restaurantId)) {
      throw new HttpsError("invalid-argument", "Invalid restaurantId.");
    }
    if (status !== undefined && status !== "active" && status !== "suspended") {
      throw new HttpsError("invalid-argument", "Invalid restaurant status.");
    }
    if (isPublished !== undefined && typeof isPublished !== "boolean") {
      throw new HttpsError("invalid-argument", "isPublished must be a boolean.");
    }

    const restaurantRef = db.collection("restaurants").doc(restaurantId);

    const updated = await db.runTransaction(async (tx) => {
      await assertPlatformOwnerInTx(tx, request.auth);

      const restSnap = await tx.get(restaurantRef);
      if (!restSnap.exists) {
        throw new HttpsError("not-found", "Restaurant does not exist.");
      }

      const current = restSnap.data()!;
      const nextStatus = status ?? current.status;
      const nextPublished = isPublished ?? current.isPublished;
      const slug = typeof current.slug === "string" ? current.slug : restaurantId;
      const publicRef = db.collection("publicStorefronts").doc(slug);

      tx.update(restaurantRef, {
        status: nextStatus,
        isPublished: nextPublished,
        updatedAt: FieldValue.serverTimestamp(),
      });

      tx.set(
        publicRef,
        {
          status: nextStatus,
          isPublished: nextPublished,
          updatedAt: FieldValue.serverTimestamp(),
        },
        { merge: true }
      );

      return { restaurantId, slug, status: nextStatus, isPublished: nextPublished };
    });

    return updated;
  }
);

export const inviteTenantMember = onCall(
  { region: REGION, enforceAppCheck: true },
  async (request) => {
    const payload = (request.data ?? {}) as Record<string, unknown>;
    const restaurantId = payload.restaurantId;
    const rawEmail = typeof payload.email === "string" ? payload.email.trim().toLowerCase() : "";
    const role = payload.role;

    if (!isValidId(restaurantId)) {
      throw new HttpsError("invalid-argument", "Invalid restaurantId.");
    }
    if (!isValidEmail(rawEmail)) {
      throw new HttpsError("invalid-argument", "Valid invitee email is required.");
    }
    if (role !== "restaurant_owner" && role !== "restaurant_staff") {
      throw new HttpsError("invalid-argument", "Invalid tenant role.");
    }

    const inviteId = createHash("sha256")
      .update(`${restaurantId}:${rawEmail}`)
      .digest("hex")
      .slice(0, 32);

    const restaurantRef = db.collection("restaurants").doc(restaurantId);
    const inviteRef = restaurantRef.collection("invitations").doc(inviteId);
    const expiresAt = Timestamp.fromMillis(Date.now() + INVITATION_TTL_MS);

    await db.runTransaction(async (tx) => {
      const caller = await assertTenantRoleInTx(tx, request.auth, restaurantId, [
        "restaurant_owner",
      ]);

      const existingMemberSnap = await tx.get(
        restaurantRef
          .collection("members")
          .where("email", "==", rawEmail)
          .where("status", "==", "active")
          .limit(1)
      );
      if (!existingMemberSnap.empty) {
        throw new HttpsError(
          "already-exists",
          "User is already an active member of this restaurant."
        );
      }

      tx.set(inviteRef, {
        id: inviteId,
        restaurantId,
        email: rawEmail,
        role,
        status: "pending",
        invitedByUid: caller.uid,
        expiresAt,
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      });
    });

    return { inviteId, restaurantId, email: rawEmail, role };
  }
);

export const acceptTenantInvitation = onCall(
  { region: REGION, enforceAppCheck: true },
  async (request) => {
    if (!request.auth?.uid || request.auth.token.email_verified !== true) {
      throw new HttpsError(
        "unauthenticated",
        "Verified authentication is required to accept an invitation."
      );
    }

    const callerEmail =
      typeof request.auth.token.email === "string"
        ? request.auth.token.email.trim().toLowerCase()
        : "";
    if (!isValidEmail(callerEmail)) {
      throw new HttpsError("failed-precondition", "Verified account email missing.");
    }

    const payload = (request.data ?? {}) as Record<string, unknown>;
    const restaurantId = payload.restaurantId;
    const inviteId = payload.inviteId;

    if (!isValidId(restaurantId) || !isValidId(inviteId)) {
      throw new HttpsError("invalid-argument", "Invalid restaurantId or inviteId.");
    }

    const restaurantRef = db.collection("restaurants").doc(restaurantId);
    const inviteRef = restaurantRef.collection("invitations").doc(inviteId);
    const memberRef = restaurantRef.collection("members").doc(request.auth.uid);

    let expiredError = false;

    await db.runTransaction(async (tx) => {
      const [restSnap, inviteSnap, memberSnap, activeOwnersSnap] = await Promise.all([
        tx.get(restaurantRef),
        tx.get(inviteRef),
        tx.get(memberRef),
        tx.get(
          restaurantRef
            .collection("members")
            .where("role", "==", "restaurant_owner")
            .where("status", "==", "active")
        ),
      ]);

      if (!restSnap.exists) {
        throw new HttpsError("not-found", "Restaurant does not exist.");
      }
      if (restSnap.data()?.status !== "active") {
        throw new HttpsError("failed-precondition", "Restaurant is currently suspended.");
      }
      if (!inviteSnap.exists) {
        throw new HttpsError("not-found", "Invitation not found.");
      }

      const invite = inviteSnap.data()!;
      if (invite.status !== "pending") {
        throw new HttpsError("failed-precondition", "Invitation is no longer pending.");
      }
      if (String(invite.email ?? "").toLowerCase() !== callerEmail) {
        throw new HttpsError(
          "permission-denied",
          "Invitation email does not match the signed-in account."
        );
      }
      if (invite.expiresAt instanceof Timestamp && invite.expiresAt.toMillis() < Date.now()) {
        tx.update(inviteRef, {
          status: "expired",
          updatedAt: FieldValue.serverTimestamp(),
        });
        expiredError = true;
        return;
      }

      const targetRole = invite.role as TenantRole;
      const wasActiveOwner =
        memberSnap.exists &&
        memberSnap.data()?.role === "restaurant_owner" &&
        memberSnap.data()?.status === "active";

      const nextOwnerCount =
        activeOwnersSnap.size + (targetRole === "restaurant_owner" && !wasActiveOwner ? 1 : 0);

      tx.update(restaurantRef, {
        ownerCount: nextOwnerCount,
        updatedAt: FieldValue.serverTimestamp(),
      });

      tx.set(memberRef, {
        uid: request.auth!.uid,
        restaurantId,
        role: targetRole,
        status: "active",
        email: callerEmail,
        displayName:
          typeof request.auth!.token.name === "string"
            ? request.auth!.token.name.slice(0, 120)
            : callerEmail.split("@")[0],
        createdAt: memberSnap.exists
          ? memberSnap.data()?.createdAt ?? FieldValue.serverTimestamp()
          : FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      });

      tx.update(inviteRef, {
        status: "accepted",
        updatedAt: FieldValue.serverTimestamp(),
      });
    });

    if (expiredError) {
      throw new HttpsError("deadline-exceeded", "Invitation has expired.");
    }

    return { restaurantId, uid: request.auth.uid, status: "active" };
  }
);

export const updateTenantMemberRoleOrStatus = onCall(
  { region: REGION, enforceAppCheck: true },
  async (request) => {
    const payload = (request.data ?? {}) as Record<string, unknown>;
    const restaurantId = payload.restaurantId;
    const memberUid = payload.memberUid;
    const nextRole = payload.role;
    const nextStatus = payload.status;

    if (!isValidId(restaurantId) || !isValidId(memberUid)) {
      throw new HttpsError("invalid-argument", "Invalid restaurantId or memberUid.");
    }
    if (nextRole !== "restaurant_owner" && nextRole !== "restaurant_staff") {
      throw new HttpsError("invalid-argument", "Invalid role.");
    }
    if (nextStatus !== "active" && nextStatus !== "disabled") {
      throw new HttpsError("invalid-argument", "Invalid status.");
    }

    const restaurantRef = db.collection("restaurants").doc(restaurantId);
    const memberRef = restaurantRef.collection("members").doc(memberUid);

    await db.runTransaction(async (tx) => {
      await assertTenantRoleInTx(tx, request.auth, restaurantId, ["restaurant_owner"]);

      const [memberSnap, activeOwnersSnap] = await Promise.all([
        tx.get(memberRef),
        tx.get(
          restaurantRef
            .collection("members")
            .where("role", "==", "restaurant_owner")
            .where("status", "==", "active")
        ),
      ]);

      if (!memberSnap.exists) {
        throw new HttpsError("not-found", "Target member does not exist.");
      }

      const current = memberSnap.data()!;
      const currentRole = current.role as TenantRole;
      const currentStatus = current.status as MemberStatus;
      const activeOwnerCount = activeOwnersSnap.size;

      try {
        assertLastOwnerProtected({
          targetCurrentRole: currentRole,
          targetCurrentStatus: currentStatus,
          nextRole,
          nextStatus,
          activeOwnerCount,
        });
      } catch (err) {
        throw new HttpsError(
          "failed-precondition",
          err instanceof Error ? err.message : "Last owner protection violated."
        );
      }

      const wasActiveOwner =
        currentRole === "restaurant_owner" && currentStatus === "active";
      const willBeActiveOwner =
        nextRole === "restaurant_owner" && nextStatus === "active";

      const nextOwnerCount =
        activeOwnerCount +
        (!wasActiveOwner && willBeActiveOwner ? 1 : 0) -
        (wasActiveOwner && !willBeActiveOwner ? 1 : 0);

      tx.update(memberRef, {
        role: nextRole,
        status: nextStatus,
        updatedAt: FieldValue.serverTimestamp(),
      });
      tx.update(restaurantRef, {
        ownerCount: nextOwnerCount,
        updatedAt: FieldValue.serverTimestamp(),
      });
    });

    return { restaurantId, memberUid, role: nextRole, status: nextStatus };
  }
);

export const removeTenantMember = onCall(
  { region: REGION, enforceAppCheck: true },
  async (request) => {
    const payload = (request.data ?? {}) as Record<string, unknown>;
    const restaurantId = payload.restaurantId;
    const memberUid = payload.memberUid;

    if (!isValidId(restaurantId) || !isValidId(memberUid)) {
      throw new HttpsError("invalid-argument", "Invalid restaurantId or memberUid.");
    }

    const restaurantRef = db.collection("restaurants").doc(restaurantId);
    const memberRef = restaurantRef.collection("members").doc(memberUid);

    await db.runTransaction(async (tx) => {
      await assertTenantRoleInTx(tx, request.auth, restaurantId, ["restaurant_owner"]);

      const [memberSnap, activeOwnersSnap] = await Promise.all([
        tx.get(memberRef),
        tx.get(
          restaurantRef
            .collection("members")
            .where("role", "==", "restaurant_owner")
            .where("status", "==", "active")
        ),
      ]);

      if (!memberSnap.exists) {
        throw new HttpsError("not-found", "Member does not exist.");
      }

      const current = memberSnap.data()!;
      const currentRole = current.role as TenantRole;
      const currentStatus = current.status as MemberStatus;
      const activeOwnerCount = activeOwnersSnap.size;

      try {
        assertLastOwnerProtected({
          targetCurrentRole: currentRole,
          targetCurrentStatus: currentStatus,
          nextRole: null,
          nextStatus: null,
          activeOwnerCount,
        });
      } catch (err) {
        throw new HttpsError(
          "failed-precondition",
          err instanceof Error ? err.message : "Cannot remove the last active owner."
        );
      }

      const wasActiveOwner =
        currentRole === "restaurant_owner" && currentStatus === "active";

      tx.delete(memberRef);
      tx.update(restaurantRef, {
        ownerCount: activeOwnerCount - (wasActiveOwner ? 1 : 0),
        updatedAt: FieldValue.serverTimestamp(),
      });
    });

    return { restaurantId, memberUid, removed: true };
  }
);

export const createOrder = onCall(
  { region: REGION, enforceAppCheck: true },
  async (request) => {
    const payload = (request.data ?? {}) as Record<string, unknown>;
    const restaurantId = payload.restaurantId;

    if (!isValidId(restaurantId)) {
      throw new HttpsError("invalid-argument", "Invalid restaurantId.");
    }

    let customer;
    try {
      customer = validateCustomerInput(payload.customer);
    } catch (err) {
      throw new HttpsError(
        "invalid-argument",
        err instanceof Error ? err.message : "Invalid customer fields."
      );
    }

    const requestedItems = Array.isArray(payload.items) ? payload.items : [];
    const uniqueIds = Array.from(
      new Set(
        requestedItems
          .map((entry) =>
            entry && typeof entry === "object"
              ? (entry as Record<string, unknown>).itemId
              : null
          )
          .filter(isValidId)
      )
    );

    if (uniqueIds.length === 0 || uniqueIds.length > 50 || requestedItems.length > 50) {
      throw new HttpsError("invalid-argument", "Invalid order items list.");
    }

    const subject = resolveRateLimitSubject(request, customer.phone);
    const bucketId = createHash("sha256")
      .update(`${restaurantId}:${subject}`)
      .digest("hex")
      .slice(0, 32);

    const restaurantRef = db.collection("restaurants").doc(restaurantId);
    const rateLimitRef = db.collection("rateLimits").doc(bucketId);
    const orderRefDoc = restaurantRef.collection("orders").doc();

    const txOutcome = await db.runTransaction(async (tx) => {
      const nowMs = Date.now();
      const [restSnap, rateSnap] = await Promise.all([
        tx.get(restaurantRef),
        tx.get(rateLimitRef),
      ]);

      if (!restSnap.exists) {
        return {
          ok: false as const,
          code: "not-found" as const,
          message: "Restaurant not found.",
        };
      }

      const restData = restSnap.data()!;
      if (restData.isDemo === true) {
        return {
          ok: false as const,
          code: "failed-precondition" as const,
          message: "Demo storefronts do not accept live orders.",
        };
      }
      if (restData.isPublished !== true || restData.status !== "active") {
        return {
          ok: false as const,
          code: "failed-precondition" as const,
          message: "Restaurant is not currently accepting orders.",
        };
      }

      const existingCount = rateSnap.exists ? Number(rateSnap.data()?.count ?? 0) : 0;
      const windowStartMs =
        rateSnap.exists && rateSnap.data()?.windowStart instanceof Timestamp
          ? rateSnap.data()!.windowStart.toMillis()
          : nowMs;

      const rateDecision = evaluateRateLimitWindow({
        existingCount,
        windowStartMs,
        nowMs,
        maxRequests: RATE_LIMIT_MAX_ORDERS,
        windowMs: RATE_LIMIT_WINDOW_MS,
      });

      if (!rateDecision.allowed) {
        return {
          ok: false as const,
          code: "resource-exhausted" as const,
          message: "Too many order requests. Please wait a few minutes and try again.",
        };
      }

      // Always persist the rate-limit increment once a published active restaurant is targeted
      tx.set(rateLimitRef, {
        count: rateDecision.nextCount,
        windowStart: Timestamp.fromMillis(rateDecision.nextWindowStartMs),
        expireAt: Timestamp.fromMillis(nowMs + RATE_LIMIT_TTL_MS),
        updatedAt: FieldValue.serverTimestamp(),
      });

      const itemSnaps = await Promise.all(
        uniqueIds.map((id) => tx.get(restaurantRef.collection("menuItems").doc(id)))
      );

      const catalogMap = new Map<string, AuthoritativeMenuItem>();
      const categoryIds = new Set<string>();
      for (const snap of itemSnaps) {
        if (snap.exists) {
          const d = snap.data()!;
          const categoryId = String(d.categoryId ?? "");
          if (isValidId(categoryId)) {
            categoryIds.add(categoryId);
          }
          catalogMap.set(snap.id, {
            id: snap.id,
            categoryId,
            name: String(d.name ?? ""),
            price: Number(d.price),
            isAvailable: Boolean(d.isAvailable),
          });
        }
      }

      const categorySnaps = await Promise.all(
        Array.from(categoryIds).map((catId) =>
          tx.get(restaurantRef.collection("menuCategories").doc(catId))
        )
      );
      const activeCategoryIds = new Set<string>();
      for (const catSnap of categorySnaps) {
        if (catSnap.exists && catSnap.data()?.isActive === true) {
          activeCategoryIds.add(catSnap.id);
        }
      }

      const deliveryConfig = {
        enabled: Boolean(restData.deliveryConfig?.enabled ?? true),
        fee: Number(restData.deliveryConfig?.fee ?? 0),
        freeThreshold: Number(restData.deliveryConfig?.freeThreshold ?? 0),
      };

      let totals;
      try {
        totals = calculateServerOrderTotals(
          requestedItems,
          catalogMap,
          deliveryConfig,
          activeCategoryIds
        );
      } catch (err) {
        return {
          ok: false as const,
          code: "invalid-argument" as const,
          message: err instanceof Error ? err.message : "Invalid order calculation.",
        };
      }

      const orderRefPrefix =
        typeof restData.ordering?.orderRefPrefix === "string"
          ? restData.ordering.orderRefPrefix
          : "MR";
      const orderRefCode = generateOrderRef(orderRefPrefix);

      tx.set(orderRefDoc, {
        id: orderRefDoc.id,
        restaurantId,
        orderRef: orderRefCode,
        items: totals.items,
        subtotal: totals.subtotal,
        deliveryFee: totals.deliveryFee,
        total: totals.total,
        customer,
        status: "pending_whatsapp" as OrderStatus,
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      });

      const restaurantName = String(restData.name ?? "Restaurant");
      const currencySymbol = String(restData.ordering?.currencySymbol ?? "$");
      const whatsappEnabled = Boolean(restData.ordering?.whatsappEnabled);
      const orderMessage = formatLiveWhatsAppOrderMessage({
        restaurantName,
        orderRef: orderRefCode,
        currencySymbol,
        totals,
        customer,
      });
      const whatsappUrl = whatsappEnabled
        ? buildLiveWhatsAppOrderUrl(restData.ordering?.whatsappNumber, orderMessage)
        : null;

      return {
        ok: true as const,
        orderId: orderRefDoc.id,
        orderRef: orderRefCode,
        restaurantId,
        status: "pending_whatsapp" as const,
        totals,
        orderMessage,
        whatsappUrl,
      };
    });

    if (!txOutcome.ok) {
      throw new HttpsError(txOutcome.code, txOutcome.message);
    }

    return {
      orderId: txOutcome.orderId,
      orderRef: txOutcome.orderRef,
      restaurantId: txOutcome.restaurantId,
      status: txOutcome.status,
      items: txOutcome.totals.items,
      subtotal: txOutcome.totals.subtotal,
      deliveryFee: txOutcome.totals.deliveryFee,
      total: txOutcome.totals.total,
      orderMessage: txOutcome.orderMessage,
      whatsappUrl: txOutcome.whatsappUrl,
    };
  }
);

export const updateOrderStatus = onCall(
  { region: REGION, enforceAppCheck: true },
  async (request) => {
    const payload = (request.data ?? {}) as Record<string, unknown>;
    const restaurantId = payload.restaurantId;
    const orderId = payload.orderId;
    const nextStatus = payload.status as OrderStatus;

    if (!isValidId(restaurantId) || !isValidId(orderId)) {
      throw new HttpsError("invalid-argument", "Invalid restaurantId or orderId.");
    }

    const validStatuses: ReadonlySet<string> = new Set([
      "pending_whatsapp",
      "confirmed",
      "preparing",
      "out_for_delivery",
      "completed",
      "cancelled",
    ]);
    if (typeof nextStatus !== "string" || !validStatuses.has(nextStatus)) {
      throw new HttpsError("invalid-argument", "Invalid target order status.");
    }

    const orderRef = db
      .collection("restaurants")
      .doc(restaurantId)
      .collection("orders")
      .doc(orderId);

    await db.runTransaction(async (tx) => {
      const caller = await assertTenantRoleInTx(tx, request.auth, restaurantId, [
        "restaurant_owner",
        "restaurant_staff",
      ]);

      const snap = await tx.get(orderRef);
      if (!snap.exists) {
        throw new HttpsError("not-found", "Order not found.");
      }

      const currentStatus = snap.data()!.status as OrderStatus;
      if (!isValidOrderStatusTransition(currentStatus, nextStatus)) {
        throw new HttpsError(
          "failed-precondition",
          `Invalid order status transition from "${currentStatus}" to "${nextStatus}".`
        );
      }

      tx.update(orderRef, {
        status: nextStatus,
        lastStatusUpdatedByUid: caller.uid,
        updatedAt: FieldValue.serverTimestamp(),
      });
    });

    return { restaurantId, orderId, status: nextStatus };
  }
);
