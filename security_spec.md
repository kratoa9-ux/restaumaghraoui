# Security Specification (`security_spec.md`)

## 1. Data Invariants
1. **Default Deny:** Any path not explicitly matched in `firestore.rules` or `storage.rules` fails closed (`allow read, write: if false;`).
2. **Zero Hardcoded Admin Emails:** Platform owner authorization requires `email_verified == true`, verified custom claim `request.auth.token.platformRole == "platform_owner"`, AND an active `/platformAdmins/{uid}` registry document (`role == "platform_owner" && status == "active"`).
3. **Identity Integrity:** Signed-in email-verified users may only create/read/update their own `/users/{userId}` document (`uid == request.auth.uid`), with NO client-assigned privilege fields and safe HTTPS/relative `photoURL`.
4. **Server-Managed Memberships, Tenants & Last-Owner Protection:** Client writes to `/platformAdmins/*`, `/restaurants/{id}`, `/publicStorefronts/*`, `/restaurants/*/members/*`, and `/restaurants/*/invitations/*` are strictly denied. Membership additions, role updates, status changes, and removals execute inside transactional Cloud Functions (`db.runTransaction`) that enforce verified identity/invitation checks, block suspended tenants, and prohibit removing or demoting the last active `restaurant_owner`.
5. **Suspended Tenant Fail-Closed:** When `/restaurants/{restaurantId}.status != "active"`, Firestore rules, Storage rules, and Cloud Functions reject normal tenant reads/writes, public storefront access, and order creation; only verified `platform_owner` retains recovery access (`setRestaurantStatus`).
6. **Staff Least Privilege:** `restaurant_staff` cannot create, delete, or alter `price`, `name`, `description`, `categoryId`, `menuCategories`, or upload/delete Storage images. Staff direct updates on `menuItems` are restricted strictly to `['isAvailable', 'updatedAt']`.
7. **Public vs. Private Data Separation:** Public users can only `get` published active `/publicStorefronts/{slug}` (directory `list` denied), active `menuCategories` (`isActive == true`), and available `menuItems` (`isAvailable == true`). Private `/restaurants/{restaurantId}` documents and unpublished/suspended storefronts are inaccessible publicly.
8. **Storage Upload Hardening (`storage.rules`):** Uploads/deletes under `restaurants/{restaurantId}/{branding|menu}/{fileName}` are restricted to active `restaurant_owner` or verified `platform_owner`, enforce a 5 MB limit, and allow only safe raster image MIME types (`image/jpeg|png|webp|avif` — no SVG/HTML/scripts).
9. **Server-Authoritative Orders & PII Isolation:** Public guest orders are created exclusively by `createOrder` (Cloud Function with `enforceAppCheck: true`) with Firestore price & active-category recalculation, demo rejection (`isDemo == true` blocked), and transactional TTL rate limiting (`/rateLimits/*` inaccessible to clients); order status updates execute exclusively via `updateOrderStatus` enforcing the status transition matrix and audit `lastStatusUpdatedByUid`.

## 2. Adversarial Payloads (Must All Return `PERMISSION_DENIED` or Cloud Function Error)
1. Unauthenticated read of `/users/u1`, `/restaurants/restA`, `/rateLimits/b1`, or `/restaurants/restA/orders/ord1`.
2. Public read of unpublished or suspended `/publicStorefronts/draft-slug`, or `list` on `/publicStorefronts`.
3. Public read of inactive `/restaurants/restA/menuCategories/cat-hidden` (`isActive: false`) or unavailable `/restaurants/restA/menuItems/item-hidden` (`isAvailable: false`).
4. Cross-tenant `restaurant_owner` or `restaurant_staff` read/write against `/restaurants/restB/*` or Storage `/restaurants/restB/*`.
5. Active `restaurant_owner` or `restaurant_staff` operating on a `suspended` restaurant.
6. `restaurant_staff` modifying `price`, `name`, `description`, deleting an item, uploading Storage files, or modifying `/restaurants/restA/menuCategories/*`.
7. Direct client promotion or write on `/platformAdmins/{uid}`, `/restaurants/{id}/members/{uid}`, or `/restaurants/{id}/invitations/{id}`, or injecting `role` on `/users/{uid}`.
8. User signing in with a previously hardcoded email without server-issued `platformRole` custom claim + active `/platformAdmins/{uid}` doc attempting admin access.
9. Unverified email user (`email_verified: false`) attempting privileged, `collectionGroup("members")`, or profile mutations.
10. Shadow update / ghost field injection on `menuItems` (`{ isAvailable: false, secretField: true, updatedAt: request.time }`), `javascript:` / `data:` XSS `imageUrl`, invalid `categoryId`, or cross-tenant `imageStoragePath`.
11. Direct client `setDoc` or `updateDoc` on `/restaurants/restA/orders/ord1`, or calling `createOrder` on a demo tenant or inactive-category item.
12. Transactional Cloud Function rejection when racing concurrent removals of the last active `restaurant_owner`, or attempting an invalid order status jump (`pending_whatsapp` -> `completed`).
