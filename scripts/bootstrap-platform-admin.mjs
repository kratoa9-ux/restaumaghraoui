#!/usr/bin/env node
/**
 * One-time administrative script to bootstrap the first verified platform_owner.
 *
 * SECURITY REQUIREMENTS:
 * - Run ONLY from a secure administrative environment (never from client code or CI).
 * - Execute from the repository root (`node scripts/bootstrap-platform-admin.mjs`)
 *   after running `npm --prefix functions install` (uses `functions/node_modules/firebase-admin`).
 * - Requires Application Default Credentials (GOOGLE_APPLICATION_CREDENTIALS=/path/to/key.json)
 *   or `gcloud auth application-default login` with Firebase Admin permissions.
 * - Never commit service account keys or credentials into the repository.
 *
 * Usage:
 *   BOOTSTRAP_ADMIN_EMAIL=owner@example.com node scripts/bootstrap-platform-admin.mjs
 *   # or:
 *   BOOTSTRAP_ADMIN_UID=<firebase-uid> node scripts/bootstrap-platform-admin.mjs
 *   # Reactivating a previously disabled platformAdmin requires explicit confirmation:
 *   BOOTSTRAP_ADMIN_UID=<uid> node scripts/bootstrap-platform-admin.mjs --reactivate
 */

import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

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
      // try next resolution anchor
    }
  }
  throw new Error(
    "Unable to resolve 'firebase-admin'. Run 'npm --prefix functions install' from repository root first."
  );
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
const targetUid = process.env.BOOTSTRAP_ADMIN_UID?.trim();
const targetEmail = process.env.BOOTSTRAP_ADMIN_EMAIL?.trim().toLowerCase();
const allowReactivate =
  process.argv.includes("--reactivate") ||
  process.env.BOOTSTRAP_ALLOW_REACTIVATE === "true";

if (!targetUid && !targetEmail) {
  console.error(
    "Error: Provide BOOTSTRAP_ADMIN_UID or BOOTSTRAP_ADMIN_EMAIL in environment variables."
  );
  process.exit(1);
}

initializeApp({
  credential: applicationDefault(),
  projectId: PROJECT_ID,
});

const auth = getAuth();
const db = getFirestore(DATABASE_ID);

async function main() {
  const userRecord = targetUid
    ? await auth.getUser(targetUid)
    : await auth.getUserByEmail(targetEmail);

  if (userRecord.disabled) {
    throw new Error(
      `Target Firebase Auth user ${userRecord.uid} is disabled and cannot be bootstrapped as platform_owner.`
    );
  }

  if (!userRecord.email || !userRecord.emailVerified) {
    throw new Error(
      `Target user ${userRecord.uid} must have a verified email address before becoming platform_owner.`
    );
  }

  const adminRef = db.collection("platformAdmins").doc(userRecord.uid);
  const existingDoc = await adminRef.get();

  if (
    existingDoc.exists &&
    existingDoc.data()?.status === "disabled" &&
    !allowReactivate
  ) {
    throw new Error(
      `Existing /platformAdmins/${userRecord.uid} record is disabled. Pass --reactivate (or BOOTSTRAP_ALLOW_REACTIVATE=true) to explicitly reactivate.`
    );
  }

  const existingClaims = userRecord.customClaims || {};
  await auth.setCustomUserClaims(userRecord.uid, {
    ...existingClaims,
    platformRole: "platform_owner",
  });

  await adminRef.set(
    {
      uid: userRecord.uid,
      email: userRecord.email.toLowerCase(),
      role: "platform_owner",
      status: "active",
      createdAt: existingDoc.exists
        ? existingDoc.data()?.createdAt ?? FieldValue.serverTimestamp()
        : FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    },
    { merge: true }
  );

  console.log(
    `Bootstrapped platform_owner claim and /platformAdmins/${userRecord.uid} for ${userRecord.email}.`
  );
  console.log(
    "Reminder: The user must sign out and sign in again (or refresh their ID token) to receive the new custom claim."
  );
}

main().catch((err) => {
  console.error("Bootstrap failed:", err instanceof Error ? err.message : err);
  process.exit(1);
});
