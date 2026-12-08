# Firebase Emulator Security Testing & Deployment Guide

> **Current Environment Note:** If Java JRE/JDK is not installed (`java: not found`), the Firebase Emulator Suite (`firestore`, `storage`, `functions`, `auth`) cannot start in that container. **Do not deploy updated rules, storage rules, or Cloud Functions until all emulator suites pass in a local/CI environment with Java 21+.**

---

## 1. Local Prerequisites (Developer Workstation)
1. Install **Node.js 22+** and **Java 21 LTS** (e.g., Eclipse Temurin JDK 21).
2. Verify tools:
   ```bash
   java -version
   firebase --version
   ```
3. Install project dependencies:
   ```bash
   npm install
   npm --prefix functions install
   ```

---

## 2. Run All Unit & Emulator Security Tests

### A. Offline Unit & TypeScript Verification
```bash
npm test
npm --prefix functions test
npm --prefix functions run build
npm --prefix functions run lint
npm run lint
npm run build
npx eslint firestore.rules
npx eslint DRAFT_firestore.rules
```

### B. Firestore & Storage Rules Emulator Tests (Requires Java 21+)
```bash
npm run test:rules
```
(Executes `firebase emulators:exec --only firestore,storage "node --test firestore.rules.test.ts storage.rules.test.ts"`.)

### C. Cloud Functions + Auth + Firestore Emulator Integration Tests (Requires Java 21+)
```bash
npm --prefix functions run test:emulator
```
(Executes `tsc && firebase emulators:exec --only auth,functions,firestore "node --test lib/emulator.integration.test.js"`.)

---

## 3. Pre-Deployment Checklist (When Approved)
1. **Execute Migration & Backup First** (see `docs/MIGRATION_PLAN.md`):
   - Export Cloud Firestore backup to GCS (`gcloud firestore export ...`).
   - Bootstrap initial `platform_owner` outside client using `scripts/bootstrap-platform-admin.mjs`.
   - Run `node scripts/migrate-to-canonical.mjs --dry-run`, inspect conflicts, then `--apply --confirm-backup`.
2. **Verify App Check & Billing Prerequisites:**
   - Note: Deploying Cloud Functions v2 and Cloud Storage rules requires Blaze billing if enabled in Firebase Console (do NOT enable Blaze without explicit owner approval).
   - Configure `VITE_FIREBASE_APPCHECK_SITE_KEY` if enforcing App Check in production.
3. **Deploy in Safe Order:**
   - Deploy Cloud Functions (`firebase deploy --only functions`).
   - Deploy hardened rules (`firebase deploy --only firestore:rules,storage`).
   - Deploy frontend (`npm run build` -> existing Netlify site deploy).
4. **Verify Post-Deploy:**
   - Confirm unauthenticated reads succeed only on published active `/publicStorefronts/{slug}`, active `menuCategories`, and available `menuItems`.
   - Confirm unpublished/suspended storefronts, `/publicStorefronts` directory list, and `/restaurants/{id}/orders/*` return `PERMISSION_DENIED`.
