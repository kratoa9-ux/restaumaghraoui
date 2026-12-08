import test, { after, before, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from "@firebase/rules-unit-testing";
import {
  Timestamp,
  collection,
  collectionGroup,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from "firebase/firestore";

const PROJECT_ID = process.env.GCLOUD_PROJECT || "demo-bigburger-saas";
const RULES_PATH = resolve(process.cwd(), "firestore.rules");

let testEnv: RulesTestEnvironment;

const NOW = Timestamp.fromDate(new Date("2026-01-01T00:00:00.000Z"));
const FUTURE = Timestamp.fromDate(new Date("2030-01-01T00:00:00.000Z"));

before(async () => {
  testEnv = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: {
      rules: readFileSync(RULES_PATH, "utf8"),
      host: "127.0.0.1",
      port: 8080,
    },
  });
});

after(async () => {
  await testEnv?.cleanup();
});

beforeEach(async () => {
  await testEnv.clearFirestore();

  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();

    // Verified platform_owner registry entry
    await setDoc(doc(db, "platformAdmins", "admin-1"), {
      uid: "admin-1",
      email: "platform-admin@example.com",
      role: "platform_owner",
      status: "active",
      createdAt: NOW,
      updatedAt: NOW,
    });

    // Restaurant A (published, active) + PublicStorefront
    await setDoc(doc(db, "restaurants", "rest-a"), {
      id: "rest-a",
      slug: "rest-a",
      name: "Restaurant A",
      heroTitle: "BIG BURGER",
      subtitle: "Published Store",
      isPublished: true,
      isDemo: false,
      status: "active",
      ownerCount: 1,
      branding: { logoUrl: "", primaryColor: "#FFB800", accentColor: "#e63946" },
      ordering: {
        whatsappNumber: "21622123456",
        whatsappEnabled: true,
        currencyCode: "USD",
        currencySymbol: "$",
        orderRefPrefix: "MR",
      },
      deliveryConfig: { enabled: true, fee: 2.5, freeThreshold: 30 },
      createdAt: NOW,
      updatedAt: NOW,
    });

    await setDoc(doc(db, "publicStorefronts", "rest-a"), {
      restaurantId: "rest-a",
      slug: "rest-a",
      name: "Restaurant A",
      heroTitle: "BIG BURGER",
      subtitle: "Published Store",
      isPublished: true,
      isDemo: false,
      status: "active",
      branding: { logoUrl: "", primaryColor: "#FFB800", accentColor: "#e63946" },
      ordering: {
        whatsappNumber: "21622123456",
        whatsappEnabled: true,
        currencyCode: "USD",
        currencySymbol: "$",
        orderRefPrefix: "MR",
      },
      deliveryConfig: { enabled: true, fee: 2.5, freeThreshold: 30 },
      updatedAt: NOW,
    });

    // Restaurant B (unpublished draft) + PublicStorefront
    await setDoc(doc(db, "restaurants", "rest-b"), {
      id: "rest-b",
      slug: "rest-b",
      name: "Restaurant B Draft",
      heroTitle: "DRAFT",
      subtitle: "Hidden",
      isPublished: false,
      isDemo: false,
      status: "active",
      ownerCount: 1,
      branding: { logoUrl: "", primaryColor: "#FFB800", accentColor: "#e63946" },
      ordering: {
        whatsappNumber: "",
        whatsappEnabled: false,
        currencyCode: "USD",
        currencySymbol: "$",
        orderRefPrefix: "MR",
      },
      deliveryConfig: { enabled: true, fee: 2.5, freeThreshold: 30 },
      createdAt: NOW,
      updatedAt: NOW,
    });

    await setDoc(doc(db, "publicStorefronts", "rest-b"), {
      restaurantId: "rest-b",
      slug: "rest-b",
      name: "Restaurant B Draft",
      heroTitle: "DRAFT",
      subtitle: "Hidden",
      isPublished: false,
      isDemo: false,
      status: "active",
      branding: { logoUrl: "", primaryColor: "#FFB800", accentColor: "#e63946" },
      ordering: {
        whatsappNumber: "",
        whatsappEnabled: false,
        currencyCode: "USD",
        currencySymbol: "$",
        orderRefPrefix: "MR",
      },
      deliveryConfig: { enabled: true, fee: 2.5, freeThreshold: 30 },
      updatedAt: NOW,
    });

    // Restaurant S (suspended)
    await setDoc(doc(db, "restaurants", "rest-susp"), {
      id: "rest-susp",
      slug: "rest-susp",
      name: "Suspended Restaurant",
      heroTitle: "SUSPENDED",
      subtitle: "Closed",
      isPublished: true,
      isDemo: false,
      status: "suspended",
      ownerCount: 1,
      branding: { logoUrl: "", primaryColor: "#FFB800", accentColor: "#e63946" },
      ordering: {
        whatsappNumber: "",
        whatsappEnabled: false,
        currencyCode: "USD",
        currencySymbol: "$",
        orderRefPrefix: "MR",
      },
      deliveryConfig: { enabled: true, fee: 2.5, freeThreshold: 30 },
      createdAt: NOW,
      updatedAt: NOW,
    });

    await setDoc(doc(db, "publicStorefronts", "rest-susp"), {
      restaurantId: "rest-susp",
      slug: "rest-susp",
      name: "Suspended Restaurant",
      heroTitle: "SUSPENDED",
      subtitle: "Closed",
      isPublished: true,
      isDemo: false,
      status: "suspended",
      branding: { logoUrl: "", primaryColor: "#FFB800", accentColor: "#e63946" },
      ordering: {
        whatsappNumber: "",
        whatsappEnabled: false,
        currencyCode: "USD",
        currencySymbol: "$",
        orderRefPrefix: "MR",
      },
      deliveryConfig: { enabled: true, fee: 2.5, freeThreshold: 30 },
      updatedAt: NOW,
    });

    // Memberships
    await setDoc(doc(db, "restaurants", "rest-a", "members", "owner-a"), {
      uid: "owner-a",
      restaurantId: "rest-a",
      role: "restaurant_owner",
      status: "active",
      email: "owner-a@example.com",
      createdAt: NOW,
      updatedAt: NOW,
    });
    await setDoc(doc(db, "restaurants", "rest-a", "members", "staff-a"), {
      uid: "staff-a",
      restaurantId: "rest-a",
      role: "restaurant_staff",
      status: "active",
      email: "staff-a@example.com",
      createdAt: NOW,
      updatedAt: NOW,
    });
    await setDoc(doc(db, "restaurants", "rest-b", "members", "owner-b"), {
      uid: "owner-b",
      restaurantId: "rest-b",
      role: "restaurant_owner",
      status: "active",
      email: "owner-b@example.com",
      createdAt: NOW,
      updatedAt: NOW,
    });
    await setDoc(doc(db, "restaurants", "rest-susp", "members", "owner-susp"), {
      uid: "owner-susp",
      restaurantId: "rest-susp",
      role: "restaurant_owner",
      status: "active",
      email: "owner-susp@example.com",
      createdAt: NOW,
      updatedAt: NOW,
    });

    // Invitations in Restaurant A
    await setDoc(doc(db, "restaurants", "rest-a", "invitations", "inv-pending"), {
      id: "inv-pending",
      restaurantId: "rest-a",
      email: "invitee@example.com",
      role: "restaurant_staff",
      status: "pending",
      invitedByUid: "owner-a",
      expiresAt: FUTURE,
      createdAt: NOW,
      updatedAt: NOW,
    });
    await setDoc(doc(db, "restaurants", "rest-a", "invitations", "inv-accepted"), {
      id: "inv-accepted",
      restaurantId: "rest-a",
      email: "invitee@example.com",
      role: "restaurant_staff",
      status: "accepted",
      invitedByUid: "owner-a",
      expiresAt: FUTURE,
      createdAt: NOW,
      updatedAt: NOW,
    });

    // Categories & MenuItems for Restaurant A
    await setDoc(doc(db, "restaurants", "rest-a", "menuCategories", "cat-active"), {
      id: "cat-active",
      restaurantId: "rest-a",
      name: "Burgers",
      navLabel: "Burgers",
      sortOrder: 1,
      isActive: true,
      createdAt: NOW,
      updatedAt: NOW,
    });
    await setDoc(doc(db, "restaurants", "rest-a", "menuCategories", "cat-hidden"), {
      id: "cat-hidden",
      restaurantId: "rest-a",
      name: "Hidden",
      navLabel: "Hidden",
      sortOrder: 2,
      isActive: false,
      createdAt: NOW,
      updatedAt: NOW,
    });

    await setDoc(doc(db, "restaurants", "rest-a", "menuItems", "item-open"), {
      id: "item-open",
      restaurantId: "rest-a",
      categoryId: "cat-active",
      name: "Classic Smash",
      tagline: "Double patty",
      description: "Fresh beef burger",
      price: 12.5,
      imageUrl: "https://example.com/burger.jpg",
      isAvailable: true,
      isFeaturedInHero: true,
      isUpsell: false,
      sortOrder: 1,
      createdAt: NOW,
      updatedAt: NOW,
    });

    await setDoc(doc(db, "restaurants", "rest-a", "menuItems", "item-hidden"), {
      id: "item-hidden",
      restaurantId: "rest-a",
      categoryId: "cat-active",
      name: "Secret Burger",
      tagline: "Hidden",
      description: "Not available",
      price: 15,
      imageUrl: "https://example.com/secret.jpg",
      isAvailable: false,
      isFeaturedInHero: false,
      isUpsell: false,
      sortOrder: 2,
      createdAt: NOW,
      updatedAt: NOW,
    });

    // Menu items/categories under unpublished Restaurant B (must still be hidden publicly)
    await setDoc(doc(db, "restaurants", "rest-b", "menuCategories", "cat-b-active"), {
      id: "cat-b-active",
      restaurantId: "rest-b",
      name: "Draft Burgers",
      navLabel: "Draft Burgers",
      sortOrder: 1,
      isActive: true,
      createdAt: NOW,
      updatedAt: NOW,
    });
    await setDoc(doc(db, "restaurants", "rest-b", "menuItems", "item-b-open"), {
      id: "item-b-open",
      restaurantId: "rest-b",
      categoryId: "cat-b-active",
      name: "Hidden Draft Burger",
      tagline: "Draft",
      description: "Unpublished restaurant item",
      price: 11,
      imageUrl: "",
      isAvailable: true,
      isFeaturedInHero: false,
      isUpsell: false,
      sortOrder: 1,
      createdAt: NOW,
      updatedAt: NOW,
    });

    // Suspended restaurant item & order
    await setDoc(doc(db, "restaurants", "rest-susp", "menuCategories", "cat-susp"), {
      id: "cat-susp",
      restaurantId: "rest-susp",
      name: "Burgers",
      navLabel: "Burgers",
      sortOrder: 1,
      isActive: true,
      createdAt: NOW,
      updatedAt: NOW,
    });
    await setDoc(doc(db, "restaurants", "rest-susp", "menuItems", "item-susp"), {
      id: "item-susp",
      restaurantId: "rest-susp",
      categoryId: "cat-susp",
      name: "Suspended Item",
      tagline: "Closed",
      description: "Unavailable while suspended",
      price: 10,
      imageUrl: "",
      isAvailable: true,
      isFeaturedInHero: false,
      isUpsell: false,
      sortOrder: 1,
      createdAt: NOW,
      updatedAt: NOW,
    });
    await setDoc(doc(db, "restaurants", "rest-susp", "orders", "order-susp"), {
      id: "order-susp",
      restaurantId: "rest-susp",
      orderRef: "MR-260101-SUSP",
      items: [
        {
          itemId: "item-susp",
          name: "Suspended Item",
          unitPrice: 10,
          quantity: 1,
          lineTotal: 10,
        },
      ],
      subtotal: 10,
      deliveryFee: 0,
      total: 10,
      customer: {
        name: "Suspended Customer",
        phone: "+21622000000",
        address: "1 Closed Rd",
      },
      status: "pending_whatsapp",
      createdAt: NOW,
      updatedAt: NOW,
    });

    // Order in Restaurant A (PII)
    await setDoc(doc(db, "restaurants", "rest-a", "orders", "order-1"), {
      id: "order-1",
      restaurantId: "rest-a",
      orderRef: "MR-260101-ABCD",
      items: [
        {
          itemId: "item-open",
          name: "Classic Smash",
          unitPrice: 12.5,
          quantity: 1,
          lineTotal: 12.5,
        },
      ],
      subtotal: 12.5,
      deliveryFee: 2.5,
      total: 15,
      customer: {
        name: "Guest Customer",
        phone: "+21622123456",
        address: "12 Main St",
      },
      status: "pending_whatsapp",
      createdAt: NOW,
      updatedAt: NOW,
    });
  });
});

test("1 & 2. Unauthenticated access: allowed only on published active storefront/menu, denied on private docs", async () => {
  const unauthDb = testEnv.unauthenticatedContext().firestore();

  await assertSucceeds(getDoc(doc(unauthDb, "publicStorefronts", "rest-a")));
  await assertSucceeds(getDoc(doc(unauthDb, "restaurants", "rest-a", "menuCategories", "cat-active")));
  await assertSucceeds(getDoc(doc(unauthDb, "restaurants", "rest-a", "menuItems", "item-open")));
  await assertSucceeds(
    getDocs(
      query(
        collection(unauthDb, "restaurants", "rest-a", "menuItems"),
        where("isAvailable", "==", true)
      )
    )
  );

  // Inactive category / unavailable item / unfiltered menu query denied
  await assertFails(getDoc(doc(unauthDb, "restaurants", "rest-a", "menuCategories", "cat-hidden")));
  await assertFails(getDoc(doc(unauthDb, "restaurants", "rest-a", "menuItems", "item-hidden")));
  await assertFails(getDocs(collection(unauthDb, "restaurants", "rest-a", "menuItems")));

  // Private restaurant doc, user profiles, members, invitations, platformAdmins, rateLimits, and orders denied
  await assertFails(getDoc(doc(unauthDb, "restaurants", "rest-a")));
  await assertFails(getDocs(collection(unauthDb, "restaurants")));
  await assertFails(getDoc(doc(unauthDb, "users", "u-1")));
  await assertFails(getDocs(collection(unauthDb, "users")));
  await assertFails(getDoc(doc(unauthDb, "restaurants", "rest-a", "members", "owner-a")));
  await assertFails(getDocs(collection(unauthDb, "restaurants", "rest-a", "members")));
  await assertFails(getDoc(doc(unauthDb, "restaurants", "rest-a", "invitations", "inv-pending")));
  await assertFails(getDocs(collection(unauthDb, "restaurants", "rest-a", "invitations")));
  await assertFails(getDoc(doc(unauthDb, "platformAdmins", "admin-1")));
  await assertFails(getDoc(doc(unauthDb, "rateLimits", "bucket-1")));
  await assertFails(getDoc(doc(unauthDb, "restaurants", "rest-a", "orders", "order-1")));
  await assertFails(getDocs(collection(unauthDb, "restaurants", "rest-a", "orders")));
});

test("3. Unpublished restaurant denial for public and cross-tenant users", async () => {
  const unauthDb = testEnv.unauthenticatedContext().firestore();
  await assertFails(getDoc(doc(unauthDb, "publicStorefronts", "rest-b")));
  await assertFails(getDoc(doc(unauthDb, "restaurants", "rest-b")));
  await assertFails(getDoc(doc(unauthDb, "restaurants", "rest-b", "menuCategories", "cat-b-active")));
  await assertFails(getDoc(doc(unauthDb, "restaurants", "rest-b", "menuItems", "item-b-open")));
});

test("4 & 5. Cross-tenant owner and staff access denial", async () => {
  const ownerADb = testEnv
    .authenticatedContext("owner-a", { email: "owner-a@example.com", email_verified: true })
    .firestore();
  const staffADb = testEnv
    .authenticatedContext("staff-a", { email: "staff-a@example.com", email_verified: true })
    .firestore();

  await assertFails(getDoc(doc(ownerADb, "restaurants", "rest-b")));
  await assertFails(getDoc(doc(ownerADb, "publicStorefronts", "rest-b")));
  await assertFails(getDoc(doc(ownerADb, "restaurants", "rest-b", "members", "owner-b")));
  await assertFails(getDocs(collection(ownerADb, "restaurants", "rest-b", "members")));
  await assertFails(getDocs(collection(ownerADb, "restaurants", "rest-b", "invitations")));
  await assertFails(getDoc(doc(ownerADb, "restaurants", "rest-b", "orders", "order-1")));
  await assertFails(getDocs(collection(ownerADb, "restaurants", "rest-b", "orders")));
  await assertFails(getDoc(doc(staffADb, "restaurants", "rest-b")));
  await assertFails(
    updateDoc(doc(ownerADb, "restaurants", "rest-b", "menuItems", "item-b-open"), {
      isAvailable: false,
      updatedAt: serverTimestamp(),
    })
  );
  await assertFails(
    setDoc(doc(ownerADb, "restaurants", "rest-b", "menuItems", "item-hijack"), {
      id: "item-hijack",
      restaurantId: "rest-b",
      categoryId: "cat-b-active",
      name: "Hijack",
      tagline: "",
      description: "",
      price: 1,
      imageUrl: "",
      isAvailable: true,
      isFeaturedInHero: false,
      isUpsell: false,
      sortOrder: 9,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );
});

test("6 & 7. Staff price/name/delete denial vs availability-only update permission; owner retains full CRUD", async () => {
  const staffADb = testEnv
    .authenticatedContext("staff-a", { email: "staff-a@example.com", email_verified: true })
    .firestore();
  const ownerADb = testEnv
    .authenticatedContext("owner-a", { email: "owner-a@example.com", email_verified: true })
    .firestore();

  await assertFails(
    updateDoc(doc(staffADb, "restaurants", "rest-a", "menuItems", "item-open"), {
      price: 0.01,
      updatedAt: serverTimestamp(),
    })
  );
  await assertFails(
    updateDoc(doc(staffADb, "restaurants", "rest-a", "menuItems", "item-open"), {
      name: "Free Burger",
      updatedAt: serverTimestamp(),
    })
  );
  await assertFails(deleteDoc(doc(staffADb, "restaurants", "rest-a", "menuItems", "item-open")));
  await assertFails(
    updateDoc(doc(staffADb, "restaurants", "rest-a", "menuCategories", "cat-active"), {
      isActive: false,
      updatedAt: serverTimestamp(),
    })
  );

  await assertSucceeds(
    updateDoc(doc(staffADb, "restaurants", "rest-a", "menuItems", "item-open"), {
      isAvailable: false,
      updatedAt: serverTimestamp(),
    })
  );

  await assertSucceeds(
    updateDoc(doc(ownerADb, "restaurants", "rest-a", "menuItems", "item-open"), {
      price: 13.5,
      updatedAt: serverTimestamp(),
    })
  );

  // Unauthenticated and external authenticated users cannot create/update/delete menu items or categories
  const unauthDb = testEnv.unauthenticatedContext().firestore();
  const custDb = testEnv
    .authenticatedContext("cust-1", { email: "cust@example.com", email_verified: true })
    .firestore();

  await assertFails(
    updateDoc(doc(unauthDb, "restaurants", "rest-a", "menuItems", "item-open"), {
      isAvailable: false,
      updatedAt: serverTimestamp(),
    })
  );
  await assertFails(deleteDoc(doc(unauthDb, "restaurants", "rest-a", "menuItems", "item-open")));
  await assertFails(
    setDoc(doc(custDb, "restaurants", "rest-a", "menuItems", "item-cust"), {
      id: "item-cust",
      restaurantId: "rest-a",
      categoryId: "cat-active",
      name: "Unauthorized Burger",
      tagline: "",
      description: "",
      price: 1,
      imageUrl: "",
      isAvailable: true,
      isFeaturedInHero: false,
      isUpsell: false,
      sortOrder: 9,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );
  await assertFails(
    updateDoc(doc(custDb, "restaurants", "rest-a", "menuItems", "item-open"), {
      price: 0.01,
      updatedAt: serverTimestamp(),
    })
  );
  await assertFails(deleteDoc(doc(custDb, "restaurants", "rest-a", "menuCategories", "cat-active")));
});

test("8. Unauthorized owner promotion and direct member writes denied", async () => {
  const customerDb = testEnv
    .authenticatedContext("cust-1", { email: "cust@example.com", email_verified: true })
    .firestore();

  await assertFails(
    setDoc(doc(customerDb, "platformAdmins", "cust-1"), {
      uid: "cust-1",
      email: "cust@example.com",
      role: "platform_owner",
      status: "active",
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );

  await assertFails(
    setDoc(doc(customerDb, "restaurants", "rest-a", "members", "cust-1"), {
      uid: "cust-1",
      restaurantId: "rest-a",
      role: "restaurant_owner",
      status: "active",
      email: "cust@example.com",
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );
});

test("9 & 10. Orders: public read denied and direct client writes denied (must use Cloud Function)", async () => {
  const custDb = testEnv
    .authenticatedContext("cust-1", { email: "cust@example.com", email_verified: true })
    .firestore();
  const staffADb = testEnv
    .authenticatedContext("staff-a", { email: "staff-a@example.com", email_verified: true })
    .firestore();

  await assertFails(getDoc(doc(custDb, "restaurants", "rest-a", "orders", "order-1")));
  await assertFails(getDocs(collection(custDb, "restaurants", "rest-a", "orders")));
  await assertFails(
    setDoc(doc(custDb, "restaurants", "rest-a", "orders", "order-spoof"), {
      id: "order-spoof",
      restaurantId: "rest-a",
      total: 0.01,
    })
  );

  await assertSucceeds(getDoc(doc(staffADb, "restaurants", "rest-a", "orders", "order-1")));
  await assertFails(
    updateDoc(doc(staffADb, "restaurants", "rest-a", "orders", "order-1"), {
      status: "completed",
      updatedAt: serverTimestamp(),
    })
  );
});

test("12. Platform owner authorization requires both custom claim and active platformAdmins doc", async () => {
  const spoofEmailDb = testEnv
    .authenticatedContext("spoof-uid", { email: "kratoa9@gmail.com", email_verified: true })
    .firestore();
  await assertFails(getDoc(doc(spoofEmailDb, "restaurants", "rest-b")));

  const adminDb = testEnv
    .authenticatedContext("admin-1", {
      email: "platform-admin@example.com",
      email_verified: true,
      platformRole: "platform_owner",
    })
    .firestore();
  await assertSucceeds(getDoc(doc(adminDb, "restaurants", "rest-b")));
  await assertSucceeds(getDoc(doc(adminDb, "publicStorefronts", "rest-b")));
});

test("13. Suspended restaurant blocks public reads and normal tenant member operations, while platform_owner retains access", async () => {
  const unauthDb = testEnv.unauthenticatedContext().firestore();
  const ownerSuspDb = testEnv
    .authenticatedContext("owner-susp", { email: "owner-susp@example.com", email_verified: true })
    .firestore();
  const adminDb = testEnv
    .authenticatedContext("admin-1", {
      email: "platform-admin@example.com",
      email_verified: true,
      platformRole: "platform_owner",
    })
    .firestore();

  await assertFails(getDoc(doc(unauthDb, "publicStorefronts", "rest-susp")));
  await assertFails(getDoc(doc(unauthDb, "restaurants", "rest-susp", "menuCategories", "cat-susp")));
  await assertFails(getDoc(doc(unauthDb, "restaurants", "rest-susp", "menuItems", "item-susp")));

  await assertFails(getDoc(doc(ownerSuspDb, "restaurants", "rest-susp")));
  await assertFails(getDoc(doc(ownerSuspDb, "restaurants", "rest-susp", "orders", "order-susp")));
  await assertFails(getDoc(doc(ownerSuspDb, "restaurants", "rest-susp", "members", "owner-susp")));
  await assertFails(
    updateDoc(doc(ownerSuspDb, "restaurants", "rest-susp", "menuItems", "item-susp"), {
      isAvailable: false,
      updatedAt: serverTimestamp(),
    })
  );
  await assertFails(
    setDoc(doc(ownerSuspDb, "restaurants", "rest-susp", "menuCategories", "cat-new"), {
      id: "cat-new",
      restaurantId: "rest-susp",
      name: "New Cat",
      navLabel: "New",
      sortOrder: 2,
      isActive: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );

  await assertSucceeds(getDoc(doc(adminDb, "restaurants", "rest-susp")));
  await assertSucceeds(getDoc(doc(adminDb, "publicStorefronts", "rest-susp")));
});

test("14. User profiles reject unverified emails, privilege/role field injection, and immutable field tampering", async () => {
  const unverifiedDb = testEnv
    .authenticatedContext("u-unverified", { email: "u@example.com", email_verified: false })
    .firestore();
  await assertFails(
    setDoc(doc(unverifiedDb, "users", "u-unverified"), {
      uid: "u-unverified",
      email: "u@example.com",
      displayName: "Unverified",
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );

  const verifiedDb = testEnv
    .authenticatedContext("u-1", { email: "u1@example.com", email_verified: true })
    .firestore();

  // Reject role injection on /users/{uid}
  await assertFails(
    setDoc(doc(verifiedDb, "users", "u-1"), {
      uid: "u-1",
      email: "u1@example.com",
      displayName: "U1",
      role: "platform_owner",
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );

  // Valid create + displayName update succeed
  await assertSucceeds(
    setDoc(doc(verifiedDb, "users", "u-1"), {
      uid: "u-1",
      email: "u1@example.com",
      displayName: "U1",
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );
  await assertSucceeds(
    updateDoc(doc(verifiedDb, "users", "u-1"), {
      displayName: "Updated U1",
      updatedAt: serverTimestamp(),
    })
  );

  // Immutable email update fails
  await assertFails(
    updateDoc(doc(verifiedDb, "users", "u-1"), {
      email: "spoof@example.com",
      updatedAt: serverTimestamp(),
    })
  );
});

test("15. Invitations allow pending get for matching verified lowercase email only; block list & non-pending", async () => {
  const inviteeDb = testEnv
    .authenticatedContext("invitee-1", { email: "Invitee@Example.com", email_verified: true })
    .firestore();
  const otherDb = testEnv
    .authenticatedContext("other-1", { email: "other@example.com", email_verified: true })
    .firestore();
  const ownerADb = testEnv
    .authenticatedContext("owner-a", { email: "owner-a@example.com", email_verified: true })
    .firestore();

  await assertSucceeds(
    getDoc(doc(inviteeDb, "restaurants", "rest-a", "invitations", "inv-pending"))
  );
  await assertFails(
    getDoc(doc(inviteeDb, "restaurants", "rest-a", "invitations", "inv-accepted"))
  );
  await assertFails(
    getDoc(doc(otherDb, "restaurants", "rest-a", "invitations", "inv-pending"))
  );
  await assertFails(
    getDocs(collection(inviteeDb, "restaurants", "rest-a", "invitations"))
  );
  await assertSucceeds(
    getDocs(collection(ownerADb, "restaurants", "rest-a", "invitations"))
  );
});

test("16. /publicStorefronts denies collection list publicly and handles missing slug get gracefully", async () => {
  const unauthDb = testEnv.unauthenticatedContext().firestore();
  const adminDb = testEnv
    .authenticatedContext("admin-1", {
      email: "platform-admin@example.com",
      email_verified: true,
      platformRole: "platform_owner",
    })
    .firestore();

  const missingSnap = await assertSucceeds(
    getDoc(doc(unauthDb, "publicStorefronts", "nonexistent-slug"))
  );
  assert.equal(missingSnap.exists(), false);

  await assertFails(getDocs(collection(unauthDb, "publicStorefronts")));
  await assertSucceeds(getDocs(collection(adminDb, "publicStorefronts")));
});

test("17. MenuItem blocks XSS URLs, cross-tenant imageStoragePath, missing categoryId, and staff ghost fields", async () => {
  const ownerADb = testEnv
    .authenticatedContext("owner-a", { email: "owner-a@example.com", email_verified: true })
    .firestore();
  const staffADb = testEnv
    .authenticatedContext("staff-a", { email: "staff-a@example.com", email_verified: true })
    .firestore();

  // XSS imageUrl blocked
  await assertFails(
    setDoc(doc(ownerADb, "restaurants", "rest-a", "menuItems", "item-xss"), {
      id: "item-xss",
      restaurantId: "rest-a",
      categoryId: "cat-active",
      name: "XSS Burger",
      tagline: "",
      description: "",
      price: 10,
      imageUrl: "javascript:alert(1)",
      isAvailable: true,
      isFeaturedInHero: false,
      isUpsell: false,
      sortOrder: 3,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );

  // Cross-tenant imageStoragePath blocked
  await assertFails(
    setDoc(doc(ownerADb, "restaurants", "rest-a", "menuItems", "item-path"), {
      id: "item-path",
      restaurantId: "rest-a",
      categoryId: "cat-active",
      name: "Path Burger",
      tagline: "",
      description: "",
      price: 10,
      imageUrl: "",
      imageStoragePath: "restaurants/rest-b/menu/stolen.jpg",
      isAvailable: true,
      isFeaturedInHero: false,
      isUpsell: false,
      sortOrder: 3,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );

  // Nonexistent categoryId blocked
  await assertFails(
    setDoc(doc(ownerADb, "restaurants", "rest-a", "menuItems", "item-nocat"), {
      id: "item-nocat",
      restaurantId: "rest-a",
      categoryId: "cat-does-not-exist",
      name: "Orphan Burger",
      tagline: "",
      description: "",
      price: 10,
      imageUrl: "",
      isAvailable: true,
      isFeaturedInHero: false,
      isUpsell: false,
      sortOrder: 3,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );

  // Staff ghost/shadow field injection blocked
  await assertFails(
    updateDoc(doc(staffADb, "restaurants", "rest-a", "menuItems", "item-open"), {
      isAvailable: false,
      secretField: true,
      updatedAt: serverTimestamp(),
    })
  );
});

test("18. collectionGroup('members') enforces strict self-only query isolation", async () => {
  const staffADb = testEnv
    .authenticatedContext("staff-a", { email: "staff-a@example.com", email_verified: true })
    .firestore();

  const ownSnap = await assertSucceeds(
    getDocs(query(collectionGroup(staffADb, "members"), where("uid", "==", "staff-a")))
  );
  assert.equal(ownSnap.size, 1);

  await assertFails(
    getDocs(query(collectionGroup(staffADb, "members"), where("uid", "==", "owner-b")))
  );
  await assertFails(getDocs(collectionGroup(staffADb, "members")));
});
