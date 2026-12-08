import test, { before } from "node:test";
import assert from "node:assert/strict";
import { initializeApp, getApps } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { FieldValue, getFirestore } from "firebase-admin/firestore";
const PROJECT_ID = process.env.GCLOUD_PROJECT || "demo-bigburger-saas";
const DATABASE_ID = process.env.FIRESTORE_DATABASE_ID ||
    "ai-studio-restaumaghraoui-42cba512-4475-49fd-ba7e-71ba67a11bb3";
const FUNCTIONS_BASE = `http://127.0.0.1:5001/${PROJECT_ID}/europe-west2`;
const AUTH_EMULATOR_HOST = process.env.FIREBASE_AUTH_EMULATOR_HOST || "127.0.0.1:9099";
const EMULATOR_APP_ID = "1:294737151356:web:b93731a97868ddc343d0f9";
if (getApps().length === 0) {
    initializeApp({ projectId: PROJECT_ID });
}
const adminAuth = getAuth();
const adminDb = getFirestore(DATABASE_ID);
function createEmulatorAppCheckToken() {
    const header = Buffer.from(JSON.stringify({ alg: "none", typ: "JWT" })).toString("base64url");
    const payload = Buffer.from(JSON.stringify({ sub: EMULATOR_APP_ID, iss: "firebaseappcheck.googleapis.com" })).toString("base64url");
    return `${header}.${payload}.emulator-sig`;
}
async function ensureUserAndToken(params) {
    const password = "TestPassword123!";
    await adminAuth.deleteUser(params.uid).catch(() => { });
    await adminAuth.createUser({
        uid: params.uid,
        email: params.email,
        password,
        emailVerified: params.emailVerified ?? true,
        displayName: params.uid,
    });
    if (params.claims) {
        await adminAuth.setCustomUserClaims(params.uid, params.claims);
    }
    const res = await fetch(`http://${AUTH_EMULATOR_HOST}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=emulator-key`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
            email: params.email,
            password,
            returnSecureToken: true,
        }),
    });
    const body = (await res.json());
    assert.ok(body.idToken, `Expected idToken for ${params.uid}, got ${JSON.stringify(body)}`);
    return body.idToken;
}
async function callCallable(name, data, idToken, options) {
    const headers = {
        "Content-Type": "application/json",
    };
    if (idToken) {
        headers.Authorization = `Bearer ${idToken}`;
    }
    if (!options?.skipAppCheck) {
        headers["X-Firebase-AppCheck"] = createEmulatorAppCheckToken();
    }
    const res = await fetch(`${FUNCTIONS_BASE}/${name}`, {
        method: "POST",
        headers,
        body: JSON.stringify({ data }),
    });
    const payload = (await res.json());
    if (!res.ok || payload.error) {
        return {
            ok: false,
            status: res.status,
            errorCode: payload.error?.status,
            errorMessage: payload.error?.message,
        };
    }
    return { ok: true, status: res.status, result: payload.result };
}
before(async () => {
    await adminDb.collection("platformAdmins").doc("platform-admin-1").set({
        uid: "platform-admin-1",
        email: "admin@maghraoui-platform.test",
        role: "platform_owner",
        status: "active",
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
    });
});
test("Cloud Functions emulator: App Check enforcement, tenant isolation, invitations, last-owner protection, invalid/demo order rejection, and suspended block", async () => {
    const adminToken = await ensureUserAndToken({
        uid: "platform-admin-1",
        email: "admin@maghraoui-platform.test",
        claims: { platformRole: "platform_owner" },
    });
    const owner1Token = await ensureUserAndToken({
        uid: "owner-1",
        email: "owner1@rest.test",
    });
    const owner2Token = await ensureUserAndToken({
        uid: "owner-2",
        email: "owner2@rest.test",
    });
    const outsiderToken = await ensureUserAndToken({
        uid: "outsider-1",
        email: "outsider@rest.test",
    });
    // 1. Platform owner provisions tenant
    const created = await callCallable("createRestaurantTenant", {
        slug: "tunis-smash",
        name: "Tunis Smash",
        ownerEmail: "owner1@rest.test",
        whatsappNumber: "21622123456",
    }, adminToken);
    assert.equal(created.ok, true);
    assert.equal(created.result?.restaurantId, "tunis-smash");
    // Seed demo restaurant to ensure live order callable rejects demo tenants
    await adminDb.collection("restaurants").doc("demo-maghraoui").set({
        id: "demo-maghraoui",
        slug: "demo-maghraoui",
        name: "Maghraoui Demo",
        isPublished: true,
        isDemo: true,
        status: "active",
        ownerCount: 1,
        deliveryConfig: { enabled: true, fee: 0, freeThreshold: 0 },
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
    });
    await adminDb
        .collection("restaurants")
        .doc("demo-maghraoui")
        .collection("menuCategories")
        .doc("demo-cat")
        .set({
        id: "demo-cat",
        restaurantId: "demo-maghraoui",
        name: "Burgers",
        navLabel: "Burgers",
        sortOrder: 1,
        isActive: true,
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
    });
    await adminDb
        .collection("restaurants")
        .doc("demo-maghraoui")
        .collection("menuItems")
        .doc("demo-item")
        .set({
        id: "demo-item",
        restaurantId: "demo-maghraoui",
        categoryId: "demo-cat",
        name: "Demo Smash",
        tagline: "",
        description: "",
        price: 10,
        imageUrl: "",
        isAvailable: true,
        isFeaturedInHero: false,
        isUpsell: false,
        sortOrder: 1,
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
    });
    // Seed active/inactive categories & available/unavailable items on tunis-smash
    const restRef = adminDb.collection("restaurants").doc("tunis-smash");
    await restRef.collection("menuCategories").doc("burgers").set({
        id: "burgers",
        restaurantId: "tunis-smash",
        name: "Burgers",
        navLabel: "Burgers",
        sortOrder: 1,
        isActive: true,
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
    });
    await restRef.collection("menuCategories").doc("hidden-cat").set({
        id: "hidden-cat",
        restaurantId: "tunis-smash",
        name: "Hidden",
        navLabel: "Hidden",
        sortOrder: 2,
        isActive: false,
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
    });
    await restRef.collection("menuItems").doc("smash-1").set({
        id: "smash-1",
        restaurantId: "tunis-smash",
        categoryId: "burgers",
        name: "Classic Smash",
        tagline: "Double beef",
        description: "Smash burger",
        price: 12,
        imageUrl: "",
        isAvailable: true,
        isFeaturedInHero: true,
        isUpsell: false,
        sortOrder: 1,
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
    });
    await restRef.collection("menuItems").doc("unavailable-item").set({
        id: "unavailable-item",
        restaurantId: "tunis-smash",
        categoryId: "burgers",
        name: "Sold Out Smash",
        tagline: "",
        description: "",
        price: 14,
        imageUrl: "",
        isAvailable: false,
        isFeaturedInHero: false,
        isUpsell: false,
        sortOrder: 2,
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
    });
    await restRef.collection("menuItems").doc("hidden-item").set({
        id: "hidden-item",
        restaurantId: "tunis-smash",
        categoryId: "hidden-cat",
        name: "Hidden Cat Burger",
        tagline: "",
        description: "",
        price: 15,
        imageUrl: "",
        isAvailable: true,
        isFeaturedInHero: false,
        isUpsell: false,
        sortOrder: 3,
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
    });
    // 2. Last-owner protection blocks removing OR demoting final owner
    const selfRemove = await callCallable("removeTenantMember", { restaurantId: "tunis-smash", memberUid: "owner-1" }, owner1Token);
    assert.equal(selfRemove.ok, false);
    const selfDemote = await callCallable("updateTenantMemberRoleOrStatus", {
        restaurantId: "tunis-smash",
        memberUid: "owner-1",
        role: "restaurant_staff",
        status: "active",
    }, owner1Token);
    assert.equal(selfDemote.ok, false);
    // 3. Cross-tenant/outsider caller cannot invite members, and wrong-email user cannot accept
    const outsiderInvite = await callCallable("inviteTenantMember", { restaurantId: "tunis-smash", email: "outsider@rest.test", role: "restaurant_owner" }, outsiderToken);
    assert.equal(outsiderInvite.ok, false);
    const invite = await callCallable("inviteTenantMember", { restaurantId: "tunis-smash", email: "owner2@rest.test", role: "restaurant_owner" }, owner1Token);
    assert.equal(invite.ok, true);
    const inviteId = String(invite.result?.inviteId);
    const wrongEmailAccept = await callCallable("acceptTenantInvitation", { restaurantId: "tunis-smash", inviteId }, outsiderToken);
    assert.equal(wrongEmailAccept.ok, false);
    const accept = await callCallable("acceptTenantInvitation", { restaurantId: "tunis-smash", inviteId }, owner2Token);
    assert.equal(accept.ok, true);
    // Concurrent last-owner removals: only 1 can succeed
    const [resA, resB] = await Promise.all([
        callCallable("removeTenantMember", { restaurantId: "tunis-smash", memberUid: "owner-1" }, owner2Token),
        callCallable("removeTenantMember", { restaurantId: "tunis-smash", memberUid: "owner-2" }, owner1Token),
    ]);
    const successCount = [resA, resB].filter((r) => r.ok).length;
    assert.equal(successCount, 1, "Concurrent last-owner removals must allow at most one to succeed");
    const activeToken = resA.ok ? owner2Token : owner1Token;
    // 4. App Check enforcement: missing X-Firebase-AppCheck header is rejected
    const missingAppCheck = await callCallable("createOrder", {
        restaurantId: "tunis-smash",
        items: [{ itemId: "smash-1", quantity: 1 }],
        customer: { name: "Ali Ben", phone: "+216 22 000 111", address: "12 Avenue Habib" },
    }, undefined, { skipAppCheck: true });
    assert.equal(missingAppCheck.ok, false);
    assert.equal(missingAppCheck.errorCode, "UNAUTHENTICATED");
    // 5. Invalid guest orders rejected (inactive category, unavailable item, missing item, invalid qty/customer, demo tenant)
    for (const invalidPayload of [
        {
            restaurantId: "tunis-smash",
            items: [{ itemId: "hidden-item", quantity: 1 }],
            customer: { name: "Ali Ben", phone: "+216 22 000 111", address: "12 Avenue Habib" },
        },
        {
            restaurantId: "tunis-smash",
            items: [{ itemId: "unavailable-item", quantity: 1 }],
            customer: { name: "Ali Ben", phone: "+216 22 000 111", address: "12 Avenue Habib" },
        },
        {
            restaurantId: "tunis-smash",
            items: [{ itemId: "does-not-exist", quantity: 1 }],
            customer: { name: "Ali Ben", phone: "+216 22 000 111", address: "12 Avenue Habib" },
        },
        {
            restaurantId: "tunis-smash",
            items: [{ itemId: "smash-1", quantity: 0 }],
            customer: { name: "Ali Ben", phone: "+216 22 000 111", address: "12 Avenue Habib" },
        },
        {
            restaurantId: "tunis-smash",
            items: [{ itemId: "smash-1", quantity: 1 }],
            customer: { name: "A", phone: "abc", address: "12" },
        },
        {
            restaurantId: "demo-maghraoui",
            items: [{ itemId: "demo-item", quantity: 1 }],
            customer: { name: "Ali Ben", phone: "+216 22 000 111", address: "12 Avenue Habib" },
        },
    ]) {
        const res = await callCallable("createOrder", invalidPayload);
        assert.equal(res.ok, false, `Expected invalid order to fail: ${JSON.stringify(invalidPayload)}`);
    }
    // Authoritative order succeeds & calculates totals server-side
    const goodOrder = await callCallable("createOrder", {
        restaurantId: "tunis-smash",
        items: [{ itemId: "smash-1", quantity: 2 }],
        customer: { name: "Ali Ben", phone: "+216 22 000 111", address: "12 Avenue Habib" },
    });
    assert.equal(goodOrder.ok, true);
    assert.equal(goodOrder.result?.subtotal, 24);
    assert.equal(goodOrder.result?.deliveryFee, 2.5);
    assert.equal(goodOrder.result?.total, 26.5);
    assert.ok(String(goodOrder.result?.whatsappUrl).startsWith("https://wa.me/21622123456?text="));
    const orderId = String(goodOrder.result?.orderId);
    // 6. Order status transition matrix & outsider block
    const outsiderOrderUpdate = await callCallable("updateOrderStatus", { restaurantId: "tunis-smash", orderId, status: "confirmed" }, outsiderToken);
    assert.equal(outsiderOrderUpdate.ok, false);
    const invalidJump = await callCallable("updateOrderStatus", { restaurantId: "tunis-smash", orderId, status: "completed" }, activeToken);
    assert.equal(invalidJump.ok, false);
    const validConfirm = await callCallable("updateOrderStatus", { restaurantId: "tunis-smash", orderId, status: "confirmed" }, activeToken);
    assert.equal(validConfirm.ok, true);
    // 7. Suspending restaurant blocks owner operations & public order creation
    const suspended = await callCallable("setRestaurantStatus", { restaurantId: "tunis-smash", status: "suspended" }, adminToken);
    assert.equal(suspended.ok, true);
    const blockedOrder = await callCallable("createOrder", {
        restaurantId: "tunis-smash",
        items: [{ itemId: "smash-1", quantity: 1 }],
        customer: { name: "Ali Ben", phone: "+216 22 000 111", address: "12 Avenue Habib" },
    });
    assert.equal(blockedOrder.ok, false);
    const blockedInvite = await callCallable("inviteTenantMember", { restaurantId: "tunis-smash", email: "newstaff@rest.test", role: "restaurant_staff" }, activeToken);
    assert.equal(blockedInvite.ok, false);
    const blockedStatusUpdate = await callCallable("updateOrderStatus", { restaurantId: "tunis-smash", orderId, status: "preparing" }, activeToken);
    assert.equal(blockedStatusUpdate.ok, false);
});
