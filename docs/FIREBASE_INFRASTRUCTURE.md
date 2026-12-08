# Firebase Infrastructure Hardening Guide (Phase 1)

This document records the Firebase Console and CLI infrastructure prerequisites for project **`gen-lang-client-0178467390`** (`region: europe-west2`, Firestore database `ai-studio-restaumaghraoui-42cba512-4475-49fd-ba7e-71ba67a11bb3`).

---

## 1. Firestore Composite Indexes (`firestore.indexes.json`)

| Collection Group | Query Scope | Fields & Order | Code Call Site |
|---|---|---|---|
| `members` | `COLLECTION_GROUP` | `uid` (`ASCENDING`), `status` (`ASCENDING`) | `src/context/AuthContext.tsx` (`resolveActiveMemberships`) |
| `members` | `COLLECTION` | `email` (`ASCENDING`), `status` (`ASCENDING`) | `functions/src/index.ts` (`inviteTenantMember`) |
| `members` | `COLLECTION` | `role` (`ASCENDING`), `status` (`ASCENDING`) | `functions/src/index.ts` (`acceptTenantInvitation`, `updateTenantMemberRoleOrStatus`, `removeTenantMember`) |

Deploy indexes (when approved):
```bash
firebase deploy --only firestore:indexes
```

---

## 2. Firebase App Check & reCAPTCHA Enterprise Configuration

All 8 Cloud Functions (`createRestaurantTenant`, `setRestaurantStatus`, `inviteTenantMember`, `acceptTenantInvitation`, `updateTenantMemberRoleOrStatus`, `removeTenantMember`, `createOrder`, `updateOrderStatus`) have **`enforceAppCheck: true`**.

### Required Google Cloud / Firebase Console Steps
1. **Create a reCAPTCHA Enterprise Site Key** in Google Cloud Console (`gen-lang-client-0178467390`) of type **Score-based (or Checkbox) Web Key**:
   - Add authorized domains (exact hostnames, no `https://`):
     - Production Netlify domain (e.g., `restaumaghraoui.netlify.app` and any custom domain)
     - Firebase Hosting domains (`gen-lang-client-0178467390.web.app`, `gen-lang-client-0178467390.firebaseapp.com`)
     - AI Studio preview host if testing live functions from preview (`ais-dev-*.run.app` / `ais-pre-*.run.app`)
     - `localhost` / `127.0.0.1` (only if testing App Check locally with a debug token)
2. **Register Web App in Firebase Console -> App Check**:
   - Select the Web App (`1:294737151356:web:b93731a97868ddc343d0f9`).
   - Choose **reCAPTCHA Enterprise** and paste the site key.
   - Set Token TTL (default 1 hour).
3. **Configure Build Environment Variable**:
   - Set `VITE_FIREBASE_APPCHECK_SITE_KEY=<your-recaptcha-enterprise-site-key>` in Netlify environment variables (and `.env.local` for local dev; never commit keys to git).
   - Rebuild the frontend (`npm run build`) so Vite injects `import.meta.env.VITE_FIREBASE_APPCHECK_SITE_KEY`.
4. **Enable Enforcement** in Firebase Console -> App Check -> APIs:
   - Verify **Cloud Functions** enforcement is active once all deployed clients carry `VITE_FIREBASE_APPCHECK_SITE_KEY`.

---

## 3. Firestore TTL Policy (`rateLimits.expireAt`)

`functions/src/index.ts` writes `expireAt` (`Timestamp`) on `/rateLimits/{bucketId}` (`nowMs + 20 minutes`). Without a Firestore TTL policy, expired buckets remain stored indefinitely.

### Manual Enablement (When Approved)
**Option A — gcloud CLI:**
```bash
gcloud firestore fields ttls update expireAt \
  --collection-group=rateLimits \
  --enable-ttl \
  --project=gen-lang-client-0178467390 \
  --database=ai-studio-restaumaghraoui-42cba512-4475-49fd-ba7e-71ba67a11bb3
```

**Option B — Firebase / Google Cloud Console:**
1. Open **Firestore -> Time-to-live (TTL)** for database `ai-studio-restaumaghraoui-42cba512-4475-49fd-ba7e-71ba67a11bb3`.
2. Click **Create Policy**.
3. Set Collection group: `rateLimits`.
4. Set Timestamp field: `expireAt`.
5. Save and verify policy status transitions to `ACTIVE` (typically within 24 hours).
