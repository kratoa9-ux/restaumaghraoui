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
import { deleteApp, initializeApp, type FirebaseApp } from "firebase/app";
import {
  Timestamp,
  connectFirestoreEmulator,
  doc,
  getFirestore,
  setDoc,
  type Firestore,
} from "firebase/firestore";
import { deleteObject, getBytes, ref, uploadBytes } from "firebase/storage";

const PROJECT_ID = process.env.GCLOUD_PROJECT || "demo-bigburger-saas";
const DATABASE_ID =
  process.env.FIRESTORE_DATABASE_ID ||
  "ai-studio-restaumaghraoui-42cba512-4475-49fd-ba7e-71ba67a11bb3";
const FIRESTORE_RULES_PATH = resolve(process.cwd(), "firestore.rules");
const STORAGE_RULES_PATH = resolve(process.cwd(), "storage.rules");

let testEnv: RulesTestEnvironment;
let seedApp: FirebaseApp;
let namedDb: Firestore;
const NOW = Timestamp.fromDate(new Date("2026-01-01T00:00:00.000Z"));

async function clearNamedFirestoreEmulator(): Promise<void> {
  const resp = await fetch(
    `http://127.0.0.1:8080/emulator/v1/projects/${PROJECT_ID}/databases/${DATABASE_ID}/documents`,
    { method: "DELETE" }
  );
  if (!resp.ok) {
    throw new Error(`Failed clearing named Firestore emulator: ${await resp.text()}`);
  }
}

before(async () => {
  testEnv = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: {
      rules: readFileSync(FIRESTORE_RULES_PATH, "utf8"),
      host: "127.0.0.1",
      port: 8080,
    },
    storage: {
      rules: readFileSync(STORAGE_RULES_PATH, "utf8"),
      host: "127.0.0.1",
      port: 9199,
    },
  });

  // storage.rules resolves restaurant/member/admin authorization against the named Firestore database ID.
  seedApp = initializeApp({ projectId: PROJECT_ID }, `storage-rules-seed-${Date.now()}`);
  namedDb = getFirestore(seedApp, DATABASE_ID);
  connectFirestoreEmulator(namedDb, "127.0.0.1", 8080, { mockUserToken: "owner" });
});

after(async () => {
  await testEnv?.cleanup();
  if (seedApp) {
    await deleteApp(seedApp);
  }
});

beforeEach(async () => {
  await testEnv.clearFirestore();
  await clearNamedFirestoreEmulator();
  await testEnv.clearStorage();

  // Seed named Firestore database referenced by storage.rules
  await setDoc(doc(namedDb, "platformAdmins", "admin-1"), {
    uid: "admin-1",
    email: "platform-admin@example.com",
    role: "platform_owner",
    status: "active",
    createdAt: NOW,
    updatedAt: NOW,
  });

  await setDoc(doc(namedDb, "restaurants", "rest-a"), {
    id: "rest-a",
    slug: "rest-a",
    name: "Restaurant A",
    isPublished: true,
    status: "active",
    ownerCount: 1,
    createdAt: NOW,
    updatedAt: NOW,
  });
  await setDoc(doc(namedDb, "restaurants", "rest-a", "members", "owner-a"), {
    uid: "owner-a",
    restaurantId: "rest-a",
    role: "restaurant_owner",
    status: "active",
    email: "owner-a@example.com",
    createdAt: NOW,
    updatedAt: NOW,
  });
  await setDoc(doc(namedDb, "restaurants", "rest-a", "members", "staff-a"), {
    uid: "staff-a",
    restaurantId: "rest-a",
    role: "restaurant_staff",
    status: "active",
    email: "staff-a@example.com",
    createdAt: NOW,
    updatedAt: NOW,
  });

  await setDoc(doc(namedDb, "restaurants", "rest-b"), {
    id: "rest-b",
    slug: "rest-b",
    name: "Restaurant B Hidden",
    isPublished: false,
    status: "active",
    ownerCount: 1,
    createdAt: NOW,
    updatedAt: NOW,
  });
  await setDoc(doc(namedDb, "restaurants", "rest-b", "members", "owner-b"), {
    uid: "owner-b",
    restaurantId: "rest-b",
    role: "restaurant_owner",
    status: "active",
    email: "owner-b@example.com",
    createdAt: NOW,
    updatedAt: NOW,
  });

  await setDoc(doc(namedDb, "restaurants", "rest-susp"), {
    id: "rest-susp",
    slug: "rest-susp",
    name: "Suspended Restaurant",
    isPublished: true,
    status: "suspended",
    ownerCount: 1,
    createdAt: NOW,
    updatedAt: NOW,
  });
  await setDoc(doc(namedDb, "restaurants", "rest-susp", "members", "owner-susp"), {
    uid: "owner-susp",
    restaurantId: "rest-susp",
    role: "restaurant_owner",
    status: "active",
    email: "owner-susp@example.com",
    createdAt: NOW,
    updatedAt: NOW,
  });
});

test("Storage rules enforce owner-only image uploads, deny staff/unauth/cross-tenant/SVG/oversized uploads, and scope public reads", async () => {
  const ownerAStorage = testEnv
    .authenticatedContext("owner-a", { email: "owner-a@example.com", email_verified: true })
    .storage();
  const ownerBStorage = testEnv
    .authenticatedContext("owner-b", { email: "owner-b@example.com", email_verified: true })
    .storage();
  const staffAStorage = testEnv
    .authenticatedContext("staff-a", { email: "staff-a@example.com", email_verified: true })
    .storage();
  const unauthStorage = testEnv.unauthenticatedContext().storage();

  const validJpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0]);
  const ownerMenuRef = ref(ownerAStorage, "restaurants/rest-a/menu/burger.jpg");

  // Active owner CAN upload valid JPEG <= 5MB
  await assertSucceeds(uploadBytes(ownerMenuRef, validJpeg, { contentType: "image/jpeg" }));

  // Public CAN read published active asset
  await assertSucceeds(getBytes(ref(unauthStorage, "restaurants/rest-a/menu/burger.jpg")));

  // Unauthenticated CANNOT upload or delete assets
  await assertFails(
    uploadBytes(ref(unauthStorage, "restaurants/rest-a/menu/anon.jpg"), validJpeg, {
      contentType: "image/jpeg",
    })
  );
  await assertFails(deleteObject(ref(unauthStorage, "restaurants/rest-a/menu/burger.jpg")));

  // Unpublished restaurant asset cannot be read publicly
  await assertSucceeds(
    uploadBytes(ref(ownerBStorage, "restaurants/rest-b/menu/draft.jpg"), validJpeg, {
      contentType: "image/jpeg",
    })
  );
  await assertFails(getBytes(ref(unauthStorage, "restaurants/rest-b/menu/draft.jpg")));

  // Staff CANNOT upload or delete images
  await assertFails(
    uploadBytes(ref(staffAStorage, "restaurants/rest-a/menu/staff.jpg"), validJpeg, {
      contentType: "image/jpeg",
    })
  );
  await assertFails(deleteObject(ref(staffAStorage, "restaurants/rest-a/menu/burger.jpg")));

  // Cross-tenant upload and read/delete denied
  await assertFails(
    uploadBytes(ref(ownerAStorage, "restaurants/rest-b/menu/hijack.jpg"), validJpeg, {
      contentType: "image/jpeg",
    })
  );
  await assertFails(getBytes(ref(ownerAStorage, "restaurants/rest-b/menu/draft.jpg")));
  await assertFails(deleteObject(ref(ownerAStorage, "restaurants/rest-b/menu/draft.jpg")));

  // Disallowed folders and unsafe content types denied (SVG, HTML, JS)
  await assertFails(
    uploadBytes(ref(ownerAStorage, "restaurants/rest-a/private/leak.jpg"), validJpeg, {
      contentType: "image/jpeg",
    })
  );
  await assertFails(
    uploadBytes(
      ref(ownerAStorage, "restaurants/rest-a/menu/xss.svg"),
      new TextEncoder().encode("<svg onload=alert(1)></svg>"),
      { contentType: "image/svg+xml" }
    )
  );
  await assertFails(
    uploadBytes(
      ref(ownerAStorage, "restaurants/rest-a/menu/page.html"),
      new TextEncoder().encode("<script>alert(1)</script>"),
      { contentType: "text/html" }
    )
  );

  // Oversized upload (>5MB) denied
  const oversized = new Uint8Array(5 * 1024 * 1024 + 1);
  await assertFails(
    uploadBytes(ref(ownerAStorage, "restaurants/rest-a/menu/huge.png"), oversized, {
      contentType: "image/png",
    })
  );

  // Owner CAN delete own menu asset
  await assertSucceeds(deleteObject(ownerMenuRef));
});

test("Storage rules block suspended tenants from uploads/reads/deletes while platform_owner retains access", async () => {
  const ownerSuspStorage = testEnv
    .authenticatedContext("owner-susp", { email: "owner-susp@example.com", email_verified: true })
    .storage();
  const adminStorage = testEnv
    .authenticatedContext("admin-1", {
      email: "platform-admin@example.com",
      email_verified: true,
      platformRole: "platform_owner",
    })
    .storage();
  const unauthStorage = testEnv.unauthenticatedContext().storage();

  const validWebp = new Uint8Array([0x52, 0x49, 0x46, 0x46]);

  // Platform owner can upload/read/delete even for suspended tenant
  await assertSucceeds(
    uploadBytes(ref(adminStorage, "restaurants/rest-susp/branding/logo.webp"), validWebp, {
      contentType: "image/webp",
    })
  );
  await assertSucceeds(getBytes(ref(adminStorage, "restaurants/rest-susp/branding/logo.webp")));

  // Suspended tenant owner and public are denied
  await assertFails(
    uploadBytes(ref(ownerSuspStorage, "restaurants/rest-susp/menu/new.webp"), validWebp, {
      contentType: "image/webp",
    })
  );
  await assertFails(getBytes(ref(ownerSuspStorage, "restaurants/rest-susp/branding/logo.webp")));
  await assertFails(deleteObject(ref(ownerSuspStorage, "restaurants/rest-susp/branding/logo.webp")));
  await assertFails(getBytes(ref(unauthStorage, "restaurants/rest-susp/branding/logo.webp")));

  // Platform owner cleanup succeeds
  await assertSucceeds(deleteObject(ref(adminStorage, "restaurants/rest-susp/branding/logo.webp")));
});
