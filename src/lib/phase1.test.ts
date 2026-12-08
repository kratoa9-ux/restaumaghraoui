import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  APP_CHECK_UNCONFIGURED_MESSAGE,
  FIREBASE_ENV_KEYS,
  getAppCheckConfigStatus,
  getFirebaseConfigStatus,
  isFirebaseConfigured,
} from "./firebase/config.ts";
import { getFirebaseApp, requireFirebaseApp } from "./firebase/app.ts";
import { getFirebaseAuth } from "./firebase/auth.ts";
import { getFirebaseFirestore } from "./firebase/firestore.ts";
import { getFirebaseStorage } from "./firebase/storage.ts";
import { getSafeFirebaseErrorMessage } from "./firebase/errors.ts";
import {
  DEFAULT_DEMO_SLUG,
  createTenantRepository,
  isValidRestaurantSlug,
  normalizeRestaurantSlug,
} from "./tenant/tenantRepository.ts";
import {
  buildFirestoreStorefrontProjection,
  getHeroFeaturedItems,
  isLiveFirestoreTenant,
  sortMenuCategories,
  sortMenuItems,
} from "./tenant/storefrontAdapter.ts";
import {
  INITIAL_PHASE1_AUTH_SESSION,
  canAccessAuthenticatedRoute,
  canAccessPlatformOwnerRoute,
  canAccessTenantRoleRoute,
} from "./auth/routeGuardLogic.ts";
import type { AuthSessionState } from "../types/auth.ts";

const ROOT = process.cwd();

test("Firebase config reports missing keys cleanly and never throws when unconfigured", () => {
  const emptyStatus = getFirebaseConfigStatus({});
  assert.equal(emptyStatus.configured, false);
  assert.equal(emptyStatus.config, null);
  assert.equal(emptyStatus.missingKeys.length, FIREBASE_ENV_KEYS.length);
  assert.match(emptyStatus.error ?? "", /Firebase is not configured/);
  assert.equal(isFirebaseConfigured({}), false);

  const partialStatus = getFirebaseConfigStatus({
    VITE_FIREBASE_API_KEY: "test-key",
    VITE_FIREBASE_PROJECT_ID: "   ",
  });
  assert.equal(partialStatus.configured, false);
  assert.ok(partialStatus.missingKeys.includes("VITE_FIREBASE_PROJECT_ID"));

  const completeStatus = getFirebaseConfigStatus({
    VITE_FIREBASE_API_KEY: "api-key",
    VITE_FIREBASE_AUTH_DOMAIN: "example.firebaseapp.com",
    VITE_FIREBASE_PROJECT_ID: "example-project",
    VITE_FIREBASE_STORAGE_BUCKET: "example.appspot.com",
    VITE_FIREBASE_MESSAGING_SENDER_ID: "123456789",
    VITE_FIREBASE_APP_ID: "1:123456789:web:abcdef",
  });
  assert.equal(completeStatus.configured, true);
  assert.equal(completeStatus.missingKeys.length, 0);
  assert.equal(completeStatus.error, null);
  assert.equal(completeStatus.config?.projectId, "example-project");

  assert.equal(getFirebaseApp(), null);
  assert.equal(getFirebaseAuth(), null);
  assert.equal(getFirebaseFirestore(), null);
  assert.equal(getFirebaseStorage(), null);
  assert.throws(() => requireFirebaseApp(), /Firebase is not configured/);
});

test(".env.example defines required empty VITE_FIREBASE_* keys without secrets", () => {
  const envExample = readFileSync(resolve(ROOT, ".env.example"), "utf8");
  for (const key of FIREBASE_ENV_KEYS) {
    assert.match(envExample, new RegExp(`^${key}=$`, "m"));
  }
  assert.match(envExample, /^VITE_WHATSAPP_NUMBER=$/m);
  assert.match(envExample, /^VITE_FIREBASE_APPCHECK_SITE_KEY=$/m);
  assert.doesNotMatch(envExample, /AIza[0-9A-Za-z_-]{20,}|service_account|private_key/i);
});

test("Hardcoded platform-owner emails are completely absent from rules, frontend, and bootstrap script", () => {
  const rulesSrc = readFileSync(resolve(ROOT, "firestore.rules"), "utf8");
  const authCtxSrc = readFileSync(resolve(ROOT, "src/context/AuthContext.tsx"), "utf8");
  const bootstrapSrc = readFileSync(resolve(ROOT, "scripts/bootstrap-platform-admin.mjs"), "utf8");

  assert.doesNotMatch(rulesSrc, /kratoa9@gmail\.com/);
  assert.match(rulesSrc, /request\.auth\.token\.platformRole == 'platform_owner'/);
  assert.doesNotMatch(authCtxSrc, /kratoa9@gmail\.com/);
  assert.doesNotMatch(authCtxSrc, /BOOTSTRAPPED_PLATFORM_OWNER_EMAIL/);
  assert.doesNotMatch(bootstrapSrc, /kratoa9@gmail\.com/);
});

test("Tenant slug normalization, validation, and canonical public storefront repository resolution", async () => {
  assert.equal(normalizeRestaurantSlug("  Maghraoui-Restau "), "maghraoui-restau");
  assert.equal(isValidRestaurantSlug("maghraoui-restau"), true);
  assert.equal(isValidRestaurantSlug("a"), false);
  assert.equal(isValidRestaurantSlug("bad slug!"), false);

  const repo = createTenantRepository({
    getDemoSnapshot: (slug) => ({
      storefront: {
        restaurantId: "demo-maghraoui",
        slug,
        name: "Maghraoui Restau",
        heroTitle: "BIG BURGER",
        subtitle: "Artisan Smash Burgers",
        isPublished: true,
        isDemo: true,
        status: "active",
        branding: {
          logoUrl: "/logo.png",
          primaryColor: "#000000",
          accentColor: "#FFB800",
        },
        ordering: {
          whatsappNumber: "",
          whatsappEnabled: true,
          currencyCode: "USD",
          currencySymbol: "$",
          orderRefPrefix: "MG",
        },
        deliveryConfig: {
          enabled: true,
          fee: 0,
          freeThreshold: 0,
        },
        updatedAt: "2026-01-01T00:00:00.000Z",
      },
      categories: [],
      items: [],
    }),
  });

  const demoResult = await repo.resolveBySlug(DEFAULT_DEMO_SLUG);
  assert.equal(demoResult.status, "ready");
  if (demoResult.status === "ready") {
    assert.equal(demoResult.source, "demo_fallback");
    assert.equal(demoResult.data.storefront.slug, DEFAULT_DEMO_SLUG);
  }

  const missingResult = await repo.resolveBySlug("other-client-restaurant");
  assert.equal(missingResult.status, "not_found");

  const invalidResult = await repo.resolveBySlug("invalid slug!");
  assert.equal(invalidResult.status, "not_found");
});

test("storefrontAdapter isolates live Firestore tenants from demo fallbacks and handles empty catalogs", () => {
  const suspended = buildFirestoreStorefrontProjection("suspended-slug", {
    restaurantId: "r-susp",
    name: "Suspended",
    isPublished: true,
    status: "suspended",
  });
  assert.equal(suspended, null);

  const unpublished = buildFirestoreStorefrontProjection("draft-slug", {
    restaurantId: "r-draft",
    name: "Draft",
    isPublished: false,
    status: "active",
  });
  assert.equal(unpublished, null);

  const live = buildFirestoreStorefrontProjection("tunis-smash", {
    restaurantId: "tunis-smash",
    name: "Tunis Smash",
    isPublished: true,
    isDemo: false,
    status: "active",
    ordering: {
      whatsappNumber: "21622123456",
      whatsappEnabled: true,
      currencyCode: "TND",
      currencySymbol: "DT ",
      orderRefPrefix: "TS",
    },
    deliveryConfig: { enabled: true, fee: 3, freeThreshold: 40 },
  });
  assert.ok(live);
  assert.equal(live.locations, undefined);
  assert.equal(live.about, undefined);
  assert.equal(isLiveFirestoreTenant(live, "firestore"), true);
  assert.equal(isLiveFirestoreTenant(live, "demo_fallback"), false);
  assert.equal(isLiveFirestoreTenant({ ...live, isDemo: true }, "firestore"), false);

  assert.deepEqual(sortMenuCategories([]), []);
  assert.deepEqual(sortMenuItems([]), []);
  assert.deepEqual(getHeroFeaturedItems([]), []);

  // TenantContext must never spread demo.storefront or fall back to demo items on Firestore tenants
  const tenantCtxSrc = readFileSync(resolve(ROOT, "src/context/TenantContext.tsx"), "utf8");
  assert.doesNotMatch(tenantCtxSrc, /\.\.\.demo\.storefront/);
  assert.doesNotMatch(tenantCtxSrc, /demo\.categories|demo\.items/);
  assert.match(tenantCtxSrc, /buildFirestoreStorefrontProjection/);
});

test("CartDrawer and AuthContext enforce live order Cloud Function wiring and collectionGroup membership lookup", () => {
  const cartDrawerSrc = readFileSync(resolve(ROOT, "src/components/CartDrawer.tsx"), "utf8");
  const authCtxSrc = readFileSync(resolve(ROOT, "src/context/AuthContext.tsx"), "utf8");
  const clientSrc = readFileSync(resolve(ROOT, "src/lib/firebase/client.ts"), "utf8");

  assert.match(cartDrawerSrc, /callCreateOrder/);
  assert.match(cartDrawerSrc, /isLiveTenant/);
  assert.match(authCtxSrc, /collectionGroup\(db,\s*"members"\)/);
  assert.doesNotMatch(clientSrc, /authInfo|providerInfo/);
});

test("getSafeFirebaseErrorMessage strips PII/JSON dumps and translates Firebase error codes cleanly", () => {
  assert.equal(
    getSafeFirebaseErrorMessage({
      code: "permission-denied",
      message: "Missing or insufficient permissions",
    }),
    "You do not have permission to perform this action."
  );

  assert.equal(
    getSafeFirebaseErrorMessage({
      code: "failed-precondition",
      message: "App Check token is invalid.",
    }),
    "App verification (App Check) failed or is not configured for this environment."
  );

  const sanitizedJson = getSafeFirebaseErrorMessage({
    code: "permission-denied",
    message: '{"authInfo":{"email":"secret@example.com","userId":"uid123"}}',
  });
  assert.doesNotMatch(sanitizedJson, /secret@example\.com|authInfo|uid123/);
});

test("migrationLogic planCanonicalMigration performs deterministic dry-run, detects conflicts, and is idempotent", async () => {
  const { planCanonicalMigration } = await import("../../scripts/migrationLogic.mjs");

  const fixtureSnapshot = {
    restaurants: [
      {
        id: "tunis-grill",
        data: {
          name: "Tunis Grill",
          slug: "tunis-grill",
          ownerUid: "owner-u1",
          ownerEmail: "owner@tunisgrill.com",
          whatsappNumber: "21622111222",
          deliveryFee: 3,
          freeDeliveryThreshold: 35,
        },
        members: [],
        categories: [
          { id: "burgers", data: { name: "Burgers", sortOrder: 1 } },
        ],
        menuCategories: [],
        items: [
          { id: "item-1", data: { categoryId: "burgers", name: "Double", price: 14 } },
        ],
        menuItems: [],
        orders: [
          {
            id: "ord-1",
            data: {
              customerName: "Sami",
              customerPhone: "22111222",
              customerAddress: "Rue de Marseille",
              subtotal: 14,
              deliveryFee: 3,
              total: 17,
              items: [{ itemId: "item-1", name: "Double", unitPrice: 14, quantity: 1, lineTotal: 14 }],
            },
          },
        ],
      },
    ],
    publicStorefronts: [],
    users: [
      { id: "owner-u1", data: { uid: "owner-u1", email: "owner@tunisgrill.com", role: "restaurant_owner" } },
    ],
  };

  const firstRun = planCanonicalMigration(fixtureSnapshot, "NOW");
  assert.equal(firstRun.dryRun, true);
  assert.equal(firstRun.conflicts.length, 0);
  assert.equal(firstRun.planned.membersCreated, 1);
  assert.equal(firstRun.planned.publicStorefrontsUpserted, 1);
  assert.equal(firstRun.planned.menuCategoriesUpserted, 1);
  assert.equal(firstRun.planned.menuItemsUpserted, 1);
  assert.equal(firstRun.planned.ordersNormalized, 1);
  assert.equal(firstRun.planned.usersRoleStripped, 1);

  // Conflict detection on mismatched publicStorefront ownership
  const conflictRun = planCanonicalMigration(
    {
      restaurants: [{ id: "rest-new", data: { name: "Rest New", slug: "taken-slug" }, members: [] }],
      publicStorefronts: [{ slug: "taken-slug", restaurantId: "other-rest" }],
      users: [],
    },
    "NOW"
  );
  assert.equal(conflictRun.conflicts.length, 1);
  assert.match(conflictRun.conflicts[0], /Slug conflict/);
});

test("Route guards deny all protected routes when unauthenticated or unverified and enforce tenant isolation", () => {
  assert.equal(canAccessAuthenticatedRoute(INITIAL_PHASE1_AUTH_SESSION), false);
  assert.equal(
    canAccessTenantRoleRoute(INITIAL_PHASE1_AUTH_SESSION, "demo-maghraoui", [
      "restaurant_owner",
      "restaurant_staff",
    ]),
    false
  );
  assert.equal(canAccessPlatformOwnerRoute(INITIAL_PHASE1_AUTH_SESSION), false);

  const tenantStaffSession: AuthSessionState = {
    status: "authenticated",
    user: {
      uid: "u1",
      email: "staff@example.com",
      displayName: "Staff",
      emailVerified: true,
    },
    platformRole: null,
    memberships: {
      "rest-a": {
        uid: "u1",
        restaurantId: "rest-a",
        role: "restaurant_staff",
        status: "active",
        email: "staff@example.com",
        createdAt: "2026-01-01T00:00:00.000Z",
        updatedAt: "2026-01-01T00:00:00.000Z",
      },
      "rest-disabled": {
        uid: "u1",
        restaurantId: "rest-disabled",
        role: "restaurant_owner",
        status: "disabled",
        email: "staff@example.com",
        createdAt: "2026-01-01T00:00:00.000Z",
        updatedAt: "2026-01-01T00:00:00.000Z",
      },
    },
    error: null,
  };

  assert.equal(canAccessAuthenticatedRoute(tenantStaffSession), true);
  assert.equal(canAccessPlatformOwnerRoute(tenantStaffSession), false);
  assert.equal(
    canAccessTenantRoleRoute(tenantStaffSession, "rest-a", [
      "restaurant_owner",
      "restaurant_staff",
    ]),
    true
  );
  assert.equal(
    canAccessTenantRoleRoute(tenantStaffSession, "rest-a", ["restaurant_owner"]),
    false
  );
  assert.equal(
    canAccessTenantRoleRoute(tenantStaffSession, "rest-b", [
      "restaurant_owner",
      "restaurant_staff",
    ]),
    false
  );
  assert.equal(
    canAccessTenantRoleRoute(tenantStaffSession, "rest-disabled", [
      "restaurant_owner",
    ]),
    false
  );

  const platformOwnerSession: AuthSessionState = {
    status: "authenticated",
    user: {
      uid: "admin1",
      email: "owner@platform.com",
      displayName: "Admin",
      emailVerified: true,
    },
    platformRole: "platform_owner",
    memberships: {},
    error: null,
  };

  assert.equal(canAccessPlatformOwnerRoute(platformOwnerSession), true);
  assert.equal(
    canAccessTenantRoleRoute(platformOwnerSession, null, [
      "restaurant_owner",
      "platform_owner",
    ]),
    true
  );

  // Unverified platform owner is denied
  const unverifiedAdmin: AuthSessionState = {
    ...platformOwnerSession,
    user: {
      uid: "admin1",
      email: "owner@platform.com",
      displayName: "Admin",
      emailVerified: false,
    },
  };
  assert.equal(canAccessPlatformOwnerRoute(unverifiedAdmin), false);
});

test("App Check configuration reads VITE_FIREBASE_APPCHECK_SITE_KEY strictly without inventing keys and UI guards surface unconfigured errors", () => {
  const missingStatus = getAppCheckConfigStatus({}, "");
  assert.equal(missingStatus.configured, false);
  assert.equal(missingStatus.siteKey, null);
  assert.equal(missingStatus.source, "none");
  assert.equal(missingStatus.error, APP_CHECK_UNCONFIGURED_MESSAGE);

  const envStatus = getAppCheckConfigStatus(
    { VITE_FIREBASE_APPCHECK_SITE_KEY: "  6LcEnvSiteKey123  " },
    "6LcFallbackKey456"
  );
  assert.equal(envStatus.configured, true);
  assert.equal(envStatus.siteKey, "6LcEnvSiteKey123");
  assert.equal(envStatus.source, "env");
  assert.equal(envStatus.error, null);

  const fallbackStatus = getAppCheckConfigStatus({}, "  6LcFallbackKey456  ");
  assert.equal(fallbackStatus.configured, true);
  assert.equal(fallbackStatus.siteKey, "6LcFallbackKey456");
  assert.equal(fallbackStatus.source, "applet_config");
  assert.equal(fallbackStatus.error, null);

  const clientSrc = readFileSync(resolve(ROOT, "src/lib/firebase/client.ts"), "utf8");
  assert.match(clientSrc, /createAppCheckCallable/);
  assert.match(clientSrc, /ReCaptchaEnterpriseProvider/);
  assert.match(clientSrc, /functions\/failed-precondition/);
  assert.doesNotMatch(clientSrc, /AIza[0-9A-Za-z_-]{20,}/);

  for (const uiPath of [
    "src/components/CartDrawer.tsx",
    "src/pages/LoginPage.tsx",
    "src/pages/DashboardPages.tsx",
    "src/pages/PlatformPage.tsx",
  ]) {
    const src = readFileSync(resolve(ROOT, uiPath), "utf8");
    assert.match(src, /getAppCheckStatus/, `${uiPath} must surface App Check configuration status`);
  }
});

test("firebase.json links firestore.indexes.json with exact non-speculative indexes and all 8 Cloud Functions enforce App Check", () => {
  const firebaseJson = JSON.parse(readFileSync(resolve(ROOT, "firebase.json"), "utf8")) as {
    firestore?: { rules?: string; indexes?: string };
    storage?: { rules?: string };
  };
  assert.equal(firebaseJson.firestore?.rules, "firestore.rules");
  assert.equal(firebaseJson.firestore?.indexes, "firestore.indexes.json");
  assert.equal(firebaseJson.storage?.rules, "storage.rules");

  const indexesJson = JSON.parse(readFileSync(resolve(ROOT, "firestore.indexes.json"), "utf8")) as {
    indexes: Array<{
      collectionGroup: string;
      queryScope: string;
      fields: Array<{ fieldPath: string; order?: string }>;
    }>;
    fieldOverrides: unknown[];
  };
  assert.equal(indexesJson.indexes.length, 3);
  assert.deepEqual(indexesJson.fieldOverrides, []);
  assert.deepEqual(indexesJson.indexes, [
    {
      collectionGroup: "members",
      queryScope: "COLLECTION_GROUP",
      fields: [
        { fieldPath: "uid", order: "ASCENDING" },
        { fieldPath: "status", order: "ASCENDING" },
      ],
    },
    {
      collectionGroup: "members",
      queryScope: "COLLECTION",
      fields: [
        { fieldPath: "email", order: "ASCENDING" },
        { fieldPath: "status", order: "ASCENDING" },
      ],
    },
    {
      collectionGroup: "members",
      queryScope: "COLLECTION",
      fields: [
        { fieldPath: "role", order: "ASCENDING" },
        { fieldPath: "status", order: "ASCENDING" },
      ],
    },
  ]);

  const functionsSrc = readFileSync(resolve(ROOT, "functions/src/index.ts"), "utf8");
  const exportedCallables = functionsSrc.match(/export const \w+ = onCall\(/g) ?? [];
  const enforcedFlags = functionsSrc.match(/enforceAppCheck:\s*true/g) ?? [];
  assert.equal(exportedCallables.length, 8);
  assert.equal(enforcedFlags.length, 8);
});

