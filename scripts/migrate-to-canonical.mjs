#!/usr/bin/env node
/**
 * Idempotent Admin SDK migration script to backfill Phase 1 Firestore collections
 * into the canonical Phase 2.1+ schema.
 *
 * SAFETY DEFAULTS:
 * - Runs in DRY-RUN mode by default (`--dry-run`).
 * - Writes ONLY when `--apply --confirm-backup` are both explicitly provided.
 * - Stops immediately if any validation error or slug/document conflict is detected.
 * - NEVER deletes legacy source documents (`categories`, `items`, `restaurantSlugs`).
 *
 * Execution directory:
 *   Run from repository root after `npm --prefix functions install`:
 *   GOOGLE_APPLICATION_CREDENTIALS=/path/to/admin.json node scripts/migrate-to-canonical.mjs --dry-run
 *   GOOGLE_APPLICATION_CREDENTIALS=/path/to/admin.json node scripts/migrate-to-canonical.mjs --apply --confirm-backup
 */

import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { planCanonicalMigration } from "./migrationLogic.mjs";

const __dirname = dirname(fileURLToPath(import.meta.url));

function loadFirebaseAdmin() {
  const candidates = [
    import.meta.url,
    resolve(__dirname, "../functions/package.json"),
  ];
  for (const anchor of candidates) {
    try {
      const req = createRequire(anchor);
      return {
        app: req("firebase-admin/app"),
        auth: req("firebase-admin/auth"),
        firestore: req("firebase-admin/firestore"),
      };
    } catch {
      // try next anchor
    }
  }
  throw new Error(
    "Unable to resolve 'firebase-admin'. Run 'npm --prefix functions install' first."
  );
}

const applyMode = process.argv.includes("--apply");
const confirmBackup = process.argv.includes("--confirm-backup");

if (applyMode && !confirmBackup) {
  console.error(
    "Error: --apply requires --confirm-backup after verifying a managed `gcloud firestore export` backup."
  );
  process.exit(1);
}

const { app: adminApp, auth: adminAuth, firestore: adminFirestore } =
  loadFirebaseAdmin();
const { initializeApp, applicationDefault } = adminApp;
const { getAuth } = adminAuth;
const { FieldValue, getFirestore } = adminFirestore;

const PROJECT_ID = process.env.FIREBASE_PROJECT_ID || "gen-lang-client-0178467390";
const DATABASE_ID =
  process.env.FIRESTORE_DATABASE_ID ||
  "ai-studio-restaumaghraoui-42cba512-4475-49fd-ba7e-71ba67a11bb3";

initializeApp({
  credential: applicationDefault(),
  projectId: PROJECT_ID,
});

const db = getFirestore(DATABASE_ID);
const auth = getAuth();

async function collectSnapshot() {
  const [restSnap, pubSnap, usersSnap] = await Promise.all([
    db.collection("restaurants").get(),
    db.collection("publicStorefronts").get(),
    db.collection("users").get(),
  ]);

  const restaurants = [];
  for (const docSnap of restSnap.docs) {
    const data = docSnap.data();
    const [membersSnap, catsSnap, menuCatsSnap, itemsSnap, menuItemsSnap, ordersSnap] =
      await Promise.all([
        docSnap.ref.collection("members").get(),
        docSnap.ref.collection("categories").get(),
        docSnap.ref.collection("menuCategories").get(),
        docSnap.ref.collection("items").get(),
        docSnap.ref.collection("menuItems").get(),
        docSnap.ref.collection("orders").get(),
      ]);

    if (
      membersSnap.empty &&
      typeof data.ownerUid === "string" &&
      data.ownerUid.length > 0 &&
      !data.ownerEmail
    ) {
      const userRec = await auth.getUser(data.ownerUid).catch(() => null);
      if (userRec?.email) {
        data.ownerEmail = userRec.email.toLowerCase();
      }
    }

    restaurants.push({
      id: docSnap.id,
      data,
      members: membersSnap.docs.map((d) => ({ id: d.id, ...d.data() })),
      categories: catsSnap.docs.map((d) => ({ id: d.id, data: d.data() })),
      menuCategories: menuCatsSnap.docs.map((d) => ({ id: d.id, ...d.data() })),
      items: itemsSnap.docs.map((d) => ({ id: d.id, data: d.data() })),
      menuItems: menuItemsSnap.docs.map((d) => ({ id: d.id, ...d.data() })),
      orders: ordersSnap.docs.map((d) => ({ id: d.id, data: d.data() })),
    });
  }

  return {
    restaurants,
    publicStorefronts: pubSnap.docs.map((d) => ({ id: d.id, ...d.data() })),
    users: usersSnap.docs.map((d) => ({ id: d.id, data: d.data() })),
  };
}

async function main() {
  const snapshot = await collectSnapshot();
  const plan = planCanonicalMigration(snapshot, FieldValue.serverTimestamp());
  plan.dryRun = !applyMode;

  if (plan.conflicts.length > 0) {
    console.error("Migration halted due to validation/conflict errors:");
    console.error(JSON.stringify({ ...plan, operations: undefined }, null, 2));
    process.exit(1);
  }

  if (!applyMode) {
    console.log("DRY-RUN COMPLETE (no Firestore writes performed):");
    console.log(JSON.stringify({ ...plan, operations: undefined }, null, 2));
    return;
  }

  // Execute batched writes in chunks of 400 (well under Firestore 500-write batch limit)
  const ops = plan.operations;
  for (let i = 0; i < ops.length; i += 400) {
    const chunk = ops.slice(i, i + 400);
    const batch = db.batch();
    for (const op of chunk) {
      const ref = db.doc(op.path);
      if (op.type === "strip_user_role") {
        batch.update(ref, {
          role: FieldValue.delete(),
          updatedAt: FieldValue.serverTimestamp(),
        });
      } else if (op.type === "normalize_order") {
        batch.set(ref, op.data);
      } else {
        batch.set(ref, op.data, { merge: true });
      }
    }
    await batch.commit();
  }

  console.log("MIGRATION APPLIED SUCCESSFULLY (legacy source docs preserved):");
  console.log(JSON.stringify({ ...plan, operations: undefined }, null, 2));
}

main().catch((err) => {
  console.error("Migration failed:", err instanceof Error ? err.message : err);
  process.exit(1);
});
