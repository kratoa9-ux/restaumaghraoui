# Phase 1 Security Rules Draft (Reference Only — Not Deployed)

> **Status:** Documentation draft only. Deployable `firestore.rules` and `storage.rules` are intentionally deferred until Phase 2 when the Firebase project and Firebase Local Emulator Suite are configured so rules can be tested against real emulator assertions before deployment.

## Phase 1 Security Guarantees

1. **No permissive wildcards:** Never use `allow read, write: if true;`.
2. **No self-role assignment:** Clients cannot create or mutate `platformAdmins/{uid}` or `restaurants/{restaurantId}/members/{uid}` to grant or escalate their own role.
3. **No public PII or orders access:** Customer names, phone numbers, delivery addresses, and order records in `restaurants/{restaurantId}/orders/{orderId}` are strictly inaccessible to unauthenticated users and cross-tenant staff.
4. **Tenant isolation:** Every tenant-scoped read/write checks verified authentication (`request.auth != null`), verified membership document existence, `status == "active"`, and explicit role (`restaurant_owner` vs `restaurant_staff`).
5. **No Admin SDK credentials in frontend:** Only `VITE_FIREBASE_*` public Web SDK config variables are read on the client.

---

## Draft Cloud Firestore Rules (`firestore.rules` target for Phase 2)

```javascript
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    function isSignedIn() {
      return request.auth != null;
    }

    function isPlatformOwner() {
      return isSignedIn() &&
        exists(/databases/$(database)/documents/platformAdmins/$(request.auth.uid)) &&
        get(/databases/$(database)/documents/platformAdmins/$(request.auth.uid)).data.role == 'platform_owner' &&
        get(/databases/$(database)/documents/platformAdmins/$(request.auth.uid)).data.status == 'active';
    }

    function memberDoc(restaurantId) {
      return get(/databases/$(database)/documents/restaurants/$(restaurantId)/members/$(request.auth.uid));
    }

    function isActiveMember(restaurantId) {
      return isSignedIn() &&
        exists(/databases/$(database)/documents/restaurants/$(restaurantId)/members/$(request.auth.uid)) &&
        memberDoc(restaurantId).data.status == 'active';
    }

    function hasTenantRole(restaurantId, roles) {
      return isActiveMember(restaurantId) && memberDoc(restaurantId).data.role in roles;
    }

    function isPublishedActiveRestaurant(restaurantData) {
      return restaurantData.isPublished == true && restaurantData.status == 'active';
    }

    // Platform admin registry: strictly server/console-managed; never client-writable.
    match /platformAdmins/{uid} {
      allow read: if isSignedIn() && (request.auth.uid == uid || isPlatformOwner());
      allow write: if false;
    }

    // Slug lookup directory (maps public slug -> restaurantId)
    match /restaurantSlugs/{slug} {
      allow read: if true;
      allow write: if isPlatformOwner();
    }

    match /restaurants/{restaurantId} {
      // Public storefront can read published active restaurants; tenant staff & platform owners can read theirs.
      allow read: if isPublishedActiveRestaurant(resource.data)
        || isActiveMember(restaurantId)
        || isPlatformOwner();

      // Only platform_owner creates/deletes restaurants; owners can update safe restaurant settings only.
      allow create, delete: if isPlatformOwner();
      allow update: if isPlatformOwner() || (
        hasTenantRole(restaurantId, ['restaurant_owner']) &&
        request.resource.data.ownerUid == resource.data.ownerUid &&
        request.resource.data.status == resource.data.status
      );

      // Tenant members: owners/platform_owner manage staff, never self-escalating.
      match /members/{memberUid} {
        allow read: if (isSignedIn() && request.auth.uid == memberUid)
          || hasTenantRole(restaurantId, ['restaurant_owner'])
          || isPlatformOwner();
        allow create, update, delete: if isPlatformOwner() || (
          hasTenantRole(restaurantId, ['restaurant_owner']) &&
          memberUid != request.auth.uid &&
          request.resource.data.role in ['restaurant_owner', 'restaurant_staff'] &&
          request.resource.data.restaurantId == restaurantId
        );
      }

      // Public catalog categories & menu items
      match /categories/{categoryId} {
        allow read: if isPublishedActiveRestaurant(
          get(/databases/$(database)/documents/restaurants/$(restaurantId)).data
        ) || isActiveMember(restaurantId) || isPlatformOwner();
        allow write: if hasTenantRole(restaurantId, ['restaurant_owner', 'restaurant_staff'])
          || isPlatformOwner();
      }

      match /items/{itemId} {
        allow read: if isPublishedActiveRestaurant(
          get(/databases/$(database)/documents/restaurants/$(restaurantId)).data
        ) || isActiveMember(restaurantId) || isPlatformOwner();
        allow write: if hasTenantRole(restaurantId, ['restaurant_owner', 'restaurant_staff'])
          || isPlatformOwner();
      }

      // Orders contain customer PII — NEVER publicly readable.
      // Public customer order creation should be validated in Cloud Functions or strictly constrained schema.
      match /orders/{orderId} {
        allow read: if hasTenantRole(restaurantId, ['restaurant_owner', 'restaurant_staff'])
          || isPlatformOwner();
        allow create: if false; // Server-validated creation via Cloud Function in later phase
        allow update: if hasTenantRole(restaurantId, ['restaurant_owner', 'restaurant_staff'])
          || isPlatformOwner();
        allow delete: if false;
      }
    }

    // Default deny everything else
    match /{document=**} {
      allow read, write: if false;
    }
  }
}
```

---

## Draft Firebase Storage Rules (`storage.rules` target for Phase 2)

```javascript
rules_version = '2';
service firebase.storage {
  match /b/{bucket}/o {
    match /restaurants/{restaurantId}/{allPaths=**} {
      // Public menu & logo imagery read
      allow read: if true;

      // Uploads restricted to authenticated active members of that restaurant
      // (Requires custom claims or Firestore cross-service check in Phase 2/3)
      allow write: if request.auth != null
        && request.auth.token.restaurantId == restaurantId
        && request.auth.token.role in ['restaurant_owner', 'restaurant_staff', 'platform_owner']
        && request.resource.size < 5 * 1024 * 1024
        && request.resource.contentType.matches('image/.*');
    }

    match /{allPaths=**} {
      allow read, write: if false;
    }
  }
}
```
