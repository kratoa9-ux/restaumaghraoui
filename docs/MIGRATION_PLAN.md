# Firestore Canonical Schema Migration Plan, Backup Strategy & Rollback Procedure

> **Requirement:** Review and execute this migration plan before deploying the updated `firestore.rules`, `storage.rules`, or Cloud Functions (`createOrder`, `createRestaurantTenant`, etc.).

---

## 1. Schema Delta Summary

| Legacy Collection / Field | Canonical Collection / Field | Reason for Change |
|---|---|---|
| `/restaurantSlugs/{slug}` + public reads on `/restaurants/{id}` | `/publicStorefronts/{slug}` (public) + private `/restaurants/{id}` (members/platform_owner only) | Eliminates public exposure of `ownerUid`, `ownerCount`, and internal tenant metadata. |
| `/restaurants/{id}` (`ownerUid`, flat `whatsappNumber`, `deliveryFee`, `freeDeliveryThreshold`) | `/restaurants/{id}` (`id`, `slug`, `name`, `isPublished`, `isDemo`, `status`, `ownerCount`, `ordering`, `deliveryConfig`, `createdAt`, `updatedAt`) | Aligns Firestore rules with `Restaurant` domain model and enables transactional last-owner protection via `ownerCount`. |
| `/restaurants/{id}/categories/{categoryId}` | `/restaurants/{id}/menuCategories/{categoryId}` | Canonical naming consistency across TypeScript types, blueprint, Cloud Functions, and rules. |
| `/restaurants/{id}/items/{itemId}` | `/restaurants/{id}/menuItems/{itemId}` (with optional tenant-scoped `imageStoragePath`) | Canonical naming consistency and clear separation for `restaurant_staff` availability-only updates. |
| `/restaurants/{id}/orders/{orderId}` (flattened `customerName`, `customerPhone`, `customerAddress`, missing `items`) | `/restaurants/{id}/orders/{orderId}` with nested `customer: { name, phone, address }` and `items: OrderItem[]` (`1..50`) | Matches canonical `Order` TypeScript contract and enforces server-side price recalculation & immutability. |
| `/users/{uid}` (`role: "customer"`) | `/users/{uid}` (`uid`, `email`, `displayName`, `photoURL?`, `createdAt`, `updatedAt`) | Removes client-stored privilege fields; authorization uses verified custom claims + `/platformAdmins/{uid}` + `/members/{uid}`. |
| Hardcoded email in rules & frontend | Verified custom claim `platformRole == "platform_owner"` + active `/platformAdmins/{uid}` | Removes hardcoded identity backdoor. |

---

## 2. Pre-Migration Backup & Integrity Verification

1. **Freeze Administrative Writes Briefly (Maintenance Window):**
   - Temporarily halt admin onboarding operations on `/platform` while exporting.
2. **Create Managed Firestore Export:**
   - Run from an authorized administrative shell against database `ai-studio-restaumaghraoui-42cba512-4475-49fd-ba7e-71ba67a11bb3`:
     ```bash
     gcloud firestore export gs://<BACKUP_BUCKET>/pre-phase2-3-$(date -u +%Y%m%dT%H%M%SZ) \
       --project=gen-lang-client-0178467390 \
       --database=ai-studio-restaumaghraoui-42cba512-4475-49fd-ba7e-71ba67a11bb3
     ```
3. **Verify Backup Integrity:**
   - Confirm `overall_export_metadata` exists in the GCS bucket (`gsutil ls gs://<BACKUP_BUCKET>/pre-phase2-3-.../overall_export_metadata`).
   - Record pre-export document counts for `restaurants`, `users`, `platformAdmins`, and `orders` and confirm they match the `inspected` counts emitted by the migration dry-run report.
4. **Archive Pre-Migration Rules & Release Artifacts:**
   - Snapshot the currently deployed `firestore.rules` and Netlify deploy ID before changing anything (do not assume `.git` tags exist if the workspace has no `.git` history).

---

## 3. Idempotent Migration Procedure (`scripts/migrate-to-canonical.mjs`)

1. **Install Functions Admin Dependencies (From Repo Root):**
   ```bash
   npm --prefix functions install
   ```
2. **Bootstrap First `platform_owner` Outside Client:**
   ```bash
   GOOGLE_APPLICATION_CREDENTIALS=/path/to/admin.json \
   BOOTSTRAP_ADMIN_EMAIL=<verified-admin-email> \
     node scripts/bootstrap-platform-admin.mjs
   ```
   - Rejects disabled Auth users and unverified emails.
   - Requires explicit `--reactivate` if re-enabling a previously disabled admin.
   - Sign out and sign back in to receive updated ID token custom claims.
3. **Run Migration Dry-Run First (Default Safe Mode):**
   ```bash
   GOOGLE_APPLICATION_CREDENTIALS=/path/to/admin.json \
     node scripts/migrate-to-canonical.mjs --dry-run
   ```
   - Validates all documents, checks for slug or `restaurantId` conflicts, prints the full migration report, and writes **nothing**.
4. **Apply Idempotent Backfill (Preserves Legacy Source Docs):**
   ```bash
   GOOGLE_APPLICATION_CREDENTIALS=/path/to/admin.json \
     node scripts/migrate-to-canonical.mjs --apply --confirm-backup
   ```
   - Creates `/publicStorefronts/{slug}` (public fields only).
   - Backfills `/restaurants/{id}` (`ordering`, `deliveryConfig`, `ownerCount`) and active `members` docs.
   - Copies `categories` -> `menuCategories`, `items` -> `menuItems`, and normalizes `orders`.
   - Strips legacy `role` from `/users/{uid}` BEFORE deploying strict `hasOnly` rules so logins do not fail `PERMISSION_DENIED`.
   - **Never deletes** legacy source collections during initial migration.
5. **Deploy Backend, Rules & Frontend Atomically:**
   - Run `npm --prefix functions run build` and verify emulator tests pass (`npm run test:rules` + `npm --prefix functions run test:emulator`).
   - Deploy `functions`, then `firestore:rules` and `storage:rules`, then frontend (`npm run build` -> Netlify).

---

## 4. Rollback Procedure & Limitations

1. **Immediate Frontend & Rules Rollback:**
   - Roll back the Netlify frontend deploy to the preserved previous deployment ID.
   - Restore the archived pre-migration `firestore.rules` (legacy source docs `categories`, `items`, `restaurantSlugs` remain intact for the first 48h).
2. **Database Restore (If Data Corruption Occurs):**
   ```bash
   gcloud firestore import gs://<BACKUP_BUCKET>/<PRE_PHASE2_3_TIMESTAMP> \
     --project=gen-lang-client-0178467390 \
     --database=ai-studio-restaumaghraoui-42cba512-4475-49fd-ba7e-71ba67a11bb3
   ```
3. **Known Rollback Limitations (Important):**
   - `gcloud firestore export/import` **does NOT back up or restore Firebase Auth custom claims** (`platformRole`). If rolling back admin claims, revoke them explicitly via Firebase Admin SDK (`auth.setCustomUserClaims(uid, null)`) and set `/platformAdmins/{uid}.status = "disabled"`.
   - `gcloud firestore import` does **not** automatically delete *newly created* documents written after the backup timestamp (e.g., new orders or new `publicStorefronts` created post-cutover). A clean full restore requires importing into a fresh recovery database or explicitly deleting post-cutover documents.
   - Because legacy `/users/{uid}.role` is stripped during Step 3.4, if rolling back to old rules/frontend that expected `users/{uid}.role`, restore `/users` from the GCS export.
