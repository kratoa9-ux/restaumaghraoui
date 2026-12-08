/**
 * Pure validation, transformation, and conflict-detection logic for migrating
 * legacy Phase 1 Firestore documents to the canonical Phase 2.1+ schema.
 *
 * Designed to run safely in dry-run tests without any network or Firebase Admin calls.
 */

const VALID_ID_RE = /^[a-zA-Z0-9_-]{2,128}$/;
const VALID_SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const VALID_WA_RE = /^[1-9][0-9]{7,14}$/;

export function isValidId(value) {
  return typeof value === "string" && VALID_ID_RE.test(value);
}

export function isValidSlug(value) {
  return (
    typeof value === "string" &&
    value.length >= 2 &&
    value.length <= 64 &&
    VALID_SLUG_RE.test(value)
  );
}

export function buildCanonicalRestaurantAndPublic(rawDoc, docId, activeOwnerCount, nowValue) {
  const slug = String(rawDoc.slug ?? docId).trim().toLowerCase();
  if (!isValidId(docId)) {
    return { error: `Invalid restaurant document ID "${docId}".` };
  }
  if (!isValidSlug(slug)) {
    return { error: `Invalid restaurant slug "${slug}" on restaurant "${docId}".` };
  }

  const name = String(rawDoc.name ?? "").trim();
  if (name.length < 2 || name.length > 120) {
    return { error: `Invalid restaurant name on "${docId}".` };
  }

  const legacyOrdering =
    rawDoc.ordering && typeof rawDoc.ordering === "object" ? rawDoc.ordering : {};
  const rawWa = String(
    legacyOrdering.whatsappNumber ?? rawDoc.whatsappNumber ?? ""
  ).trim();
  const safeWa = VALID_WA_RE.test(rawWa) ? rawWa : "";

  const legacyDelivery =
    rawDoc.deliveryConfig && typeof rawDoc.deliveryConfig === "object"
      ? rawDoc.deliveryConfig
      : {};
  const fee = Number(legacyDelivery.fee ?? rawDoc.deliveryFee ?? 2.5);
  const freeThreshold = Number(
    legacyDelivery.freeThreshold ?? rawDoc.freeDeliveryThreshold ?? 30
  );

  if (!Number.isFinite(fee) || fee < 0 || !Number.isFinite(freeThreshold) || freeThreshold < 0) {
    return { error: `Invalid numeric delivery configuration on restaurant "${docId}".` };
  }

  const brandingObj =
    rawDoc.branding && typeof rawDoc.branding === "object" ? rawDoc.branding : {};
  const branding = {
    logoUrl: typeof brandingObj.logoUrl === "string" ? brandingObj.logoUrl.slice(0, 512) : "",
    primaryColor:
      typeof brandingObj.primaryColor === "string" ? brandingObj.primaryColor : "#FFB800",
    accentColor:
      typeof brandingObj.accentColor === "string" ? brandingObj.accentColor : "#e63946",
  };

  const ordering = {
    whatsappNumber: safeWa,
    whatsappEnabled:
      typeof legacyOrdering.whatsappEnabled === "boolean"
        ? legacyOrdering.whatsappEnabled && safeWa.length > 0
        : safeWa.length > 0,
    currencyCode:
      typeof legacyOrdering.currencyCode === "string" ? legacyOrdering.currencyCode : "USD",
    currencySymbol:
      typeof legacyOrdering.currencySymbol === "string" ? legacyOrdering.currencySymbol : "$",
    orderRefPrefix:
      typeof legacyOrdering.orderRefPrefix === "string" ? legacyOrdering.orderRefPrefix : "MR",
  };

  const deliveryConfig = {
    enabled:
      typeof legacyDelivery.enabled === "boolean" ? legacyDelivery.enabled : true,
    fee,
    freeThreshold,
  };

  const status = rawDoc.status === "suspended" ? "suspended" : "active";
  const isPublished = Boolean(rawDoc.isPublished ?? true);
  const isDemo = Boolean(rawDoc.isDemo ?? false);
  const heroTitle = String(rawDoc.heroTitle ?? name.toUpperCase()).slice(0, 80);
  const subtitle = String(rawDoc.subtitle ?? "Freshly Prepared Online Menu").slice(0, 240);

  const restaurant = {
    id: docId,
    slug,
    name,
    heroTitle,
    subtitle,
    isPublished,
    isDemo,
    status,
    ownerCount: Math.max(0, Math.floor(activeOwnerCount)),
    branding,
    ordering,
    deliveryConfig,
    ...(Array.isArray(rawDoc.locations) ? { locations: rawDoc.locations } : {}),
    ...(rawDoc.about && typeof rawDoc.about === "object" ? { about: rawDoc.about } : {}),
    createdAt: rawDoc.createdAt ?? nowValue,
    updatedAt: nowValue,
  };

  const publicStorefront = {
    restaurantId: docId,
    slug,
    name,
    heroTitle,
    subtitle,
    isPublished,
    isDemo,
    status,
    branding,
    ordering,
    deliveryConfig,
    ...(Array.isArray(rawDoc.locations) ? { locations: rawDoc.locations } : {}),
    ...(rawDoc.about && typeof rawDoc.about === "object" ? { about: rawDoc.about } : {}),
    updatedAt: nowValue,
  };

  return { restaurant, publicStorefront };
}

export function buildCanonicalCategory(rawCat, restaurantId, categoryId, nowValue) {
  if (!isValidId(categoryId)) {
    return { error: `Invalid category ID "${categoryId}" in restaurant "${restaurantId}".` };
  }
  const name = String(rawCat.name ?? "").trim();
  if (!name || name.length > 80) {
    return { error: `Invalid category name for "${categoryId}" in "${restaurantId}".` };
  }

  return {
    category: {
      id: categoryId,
      restaurantId,
      name,
      navLabel: String(rawCat.navLabel ?? name).trim().slice(0, 40) || name.slice(0, 40),
      ...(typeof rawCat.kicker === "string" ? { kicker: rawCat.kicker.slice(0, 80) } : {}),
      ...(typeof rawCat.title === "string" ? { title: rawCat.title.slice(0, 80) } : {}),
      sortOrder:
        typeof rawCat.sortOrder === "number" && Number.isInteger(rawCat.sortOrder)
          ? Math.max(0, rawCat.sortOrder)
          : 0,
      isActive: typeof rawCat.isActive === "boolean" ? rawCat.isActive : true,
      createdAt: rawCat.createdAt ?? nowValue,
      updatedAt: nowValue,
    },
  };
}

export function buildCanonicalMenuItem(rawItem, restaurantId, itemId, nowValue) {
  if (!isValidId(itemId)) {
    return { error: `Invalid item ID "${itemId}" in restaurant "${restaurantId}".` };
  }
  const categoryId = String(rawItem.categoryId ?? "").trim();
  if (!isValidId(categoryId)) {
    return { error: `Invalid categoryId "${categoryId}" on item "${itemId}".` };
  }
  const name = String(rawItem.name ?? "").trim();
  const price = Number(rawItem.price);
  if (!name || name.length > 100 || !Number.isFinite(price) || price < 0 || price > 10000) {
    return { error: `Invalid name or price on item "${itemId}".` };
  }

  return {
    item: {
      id: itemId,
      restaurantId,
      categoryId,
      name,
      tagline: String(rawItem.tagline ?? "").slice(0, 120),
      description: String(rawItem.description ?? "").slice(0, 500),
      price,
      imageUrl: String(rawItem.imageUrl ?? "").slice(0, 512),
      ...(typeof rawItem.imageStoragePath === "string" &&
      rawItem.imageStoragePath.startsWith(`restaurants/${restaurantId}/menu/`)
        ? { imageStoragePath: rawItem.imageStoragePath.slice(0, 300) }
        : {}),
      ...(typeof rawItem.kcal === "number" && rawItem.kcal >= 0 ? { kcal: rawItem.kcal } : {}),
      ...(typeof rawItem.volume === "string" ? { volume: rawItem.volume.slice(0, 32) } : {}),
      ...(typeof rawItem.tag === "string" ? { tag: rawItem.tag.slice(0, 40) } : {}),
      ...(typeof rawItem.glow === "string" ? { glow: rawItem.glow.slice(0, 64) } : {}),
      ...(typeof rawItem.useCutout === "boolean" ? { useCutout: rawItem.useCutout } : {}),
      isAvailable: typeof rawItem.isAvailable === "boolean" ? rawItem.isAvailable : true,
      isFeaturedInHero: Boolean(rawItem.isFeaturedInHero),
      isUpsell: Boolean(rawItem.isUpsell),
      sortOrder:
        typeof rawItem.sortOrder === "number" && Number.isInteger(rawItem.sortOrder)
          ? Math.max(0, rawItem.sortOrder)
          : 0,
      createdAt: rawItem.createdAt ?? nowValue,
      updatedAt: nowValue,
    },
  };
}

export function buildNormalizedOrder(rawOrder, restaurantId, orderId, nowValue) {
  if (!isValidId(orderId)) {
    return { error: `Invalid order ID "${orderId}" in "${restaurantId}".` };
  }
  const rawCust =
    rawOrder.customer && typeof rawOrder.customer === "object" ? rawOrder.customer : {};
  const customer = {
    name: String(rawCust.name ?? rawOrder.customerName ?? "Guest").trim().slice(0, 80),
    phone: String(rawCust.phone ?? rawOrder.customerPhone ?? "").trim().slice(0, 30),
    address: String(rawCust.address ?? rawOrder.customerAddress ?? "").trim().slice(0, 220),
  };

  const items = Array.isArray(rawOrder.items) ? rawOrder.items : [];
  const subtotal = Number(rawOrder.subtotal ?? 0);
  const deliveryFee = Number(rawOrder.deliveryFee ?? 0);
  const total = Number(rawOrder.total ?? subtotal + deliveryFee);

  if (!Number.isFinite(subtotal) || !Number.isFinite(deliveryFee) || !Number.isFinite(total)) {
    return { error: `Invalid numeric totals on order "${orderId}".` };
  }

  return {
    order: {
      id: orderId,
      restaurantId,
      orderRef: String(rawOrder.orderRef ?? orderId).slice(0, 40),
      items,
      subtotal,
      deliveryFee,
      total,
      customer,
      status: typeof rawOrder.status === "string" ? rawOrder.status : "pending_whatsapp",
      createdAt: rawOrder.createdAt ?? nowValue,
      updatedAt: nowValue,
    },
  };
}

/**
 * Computes an idempotent migration plan over an in-memory snapshot of collections
 * and detects conflicts without deleting any source documents.
 */
export function planCanonicalMigration(snapshot, nowValue = "SERVER_TIMESTAMP") {
  const report = {
    dryRun: true,
    inspected: {
      restaurants: snapshot.restaurants?.length ?? 0,
      users: snapshot.users?.length ?? 0,
      categories: 0,
      items: 0,
      orders: 0,
    },
    planned: {
      restaurantsUpdated: 0,
      publicStorefrontsUpserted: 0,
      membersCreated: 0,
      menuCategoriesUpserted: 0,
      menuItemsUpserted: 0,
      ordersNormalized: 0,
      usersRoleStripped: 0,
    },
    skippedIdempotent: 0,
    conflicts: [],
    operations: [],
  };

  const existingPublicBySlug = new Map(
    (snapshot.publicStorefronts ?? []).map((p) => [p.slug, p])
  );

  for (const r of snapshot.restaurants ?? []) {
    const restId = r.id;
    const existingMembers = r.members ?? [];
    const activeOwners = existingMembers.filter(
      (m) => m.role === "restaurant_owner" && m.status === "active"
    );

    let ownerCount = activeOwners.length;
    if (
      ownerCount === 0 &&
      typeof r.data.ownerUid === "string" &&
      isValidId(r.data.ownerUid)
    ) {
      ownerCount = 1;
      report.planned.membersCreated += 1;
      report.operations.push({
        type: "create_member",
        path: `restaurants/${restId}/members/${r.data.ownerUid}`,
        data: {
          uid: r.data.ownerUid,
          restaurantId: restId,
          role: "restaurant_owner",
          status: "active",
          email: String(r.data.ownerEmail ?? "migrated-owner@unknown.local").toLowerCase(),
          createdAt: nowValue,
          updatedAt: nowValue,
        },
      });
    }

    const built = buildCanonicalRestaurantAndPublic(r.data, restId, ownerCount, nowValue);
    if (built.error) {
      report.conflicts.push(built.error);
      continue;
    }

    const existingPub = existingPublicBySlug.get(built.publicStorefront.slug);
    if (existingPub && existingPub.restaurantId && existingPub.restaurantId !== restId) {
      report.conflicts.push(
        `Slug conflict: /publicStorefronts/${built.publicStorefront.slug} belongs to "${existingPub.restaurantId}", not "${restId}".`
      );
      continue;
    }

    report.planned.restaurantsUpdated += 1;
    report.planned.publicStorefrontsUpserted += 1;
    report.operations.push({
      type: "upsert_restaurant",
      path: `restaurants/${restId}`,
      data: built.restaurant,
    });
    report.operations.push({
      type: "upsert_public_storefront",
      path: `publicStorefronts/${built.publicStorefront.slug}`,
      data: built.publicStorefront,
    });

    const existingMenuCatIds = new Set((r.menuCategories ?? []).map((c) => c.id));
    for (const cat of r.categories ?? []) {
      report.inspected.categories += 1;
      const existingDest = (r.menuCategories ?? []).find((c) => c.id === cat.id);
      if (existingDest && existingDest.restaurantId && existingDest.restaurantId !== restId) {
        report.conflicts.push(
          `Category conflict: restaurants/${restId}/menuCategories/${cat.id} belongs to "${existingDest.restaurantId}".`
        );
        continue;
      }
      const catResult = buildCanonicalCategory(cat.data, restId, cat.id, nowValue);
      if (catResult.error) {
        report.conflicts.push(catResult.error);
        continue;
      }
      if (existingMenuCatIds.has(cat.id)) {
        report.skippedIdempotent += 1;
      } else {
        report.planned.menuCategoriesUpserted += 1;
        report.operations.push({
          type: "upsert_menu_category",
          path: `restaurants/${restId}/menuCategories/${cat.id}`,
          data: catResult.category,
        });
      }
    }

    const existingMenuItemIds = new Set((r.menuItems ?? []).map((i) => i.id));
    for (const item of r.items ?? []) {
      report.inspected.items += 1;
      const existingDest = (r.menuItems ?? []).find((i) => i.id === item.id);
      if (existingDest && existingDest.restaurantId && existingDest.restaurantId !== restId) {
        report.conflicts.push(
          `Item conflict: restaurants/${restId}/menuItems/${item.id} belongs to "${existingDest.restaurantId}".`
        );
        continue;
      }
      const itemResult = buildCanonicalMenuItem(item.data, restId, item.id, nowValue);
      if (itemResult.error) {
        report.conflicts.push(itemResult.error);
        continue;
      }
      if (existingMenuItemIds.has(item.id)) {
        report.skippedIdempotent += 1;
      } else {
        report.planned.menuItemsUpserted += 1;
        report.operations.push({
          type: "upsert_menu_item",
          path: `restaurants/${restId}/menuItems/${item.id}`,
          data: itemResult.item,
        });
      }
    }

    for (const ord of r.orders ?? []) {
      report.inspected.orders += 1;
      const needsNormalization =
        !ord.data.customer ||
        "customerName" in ord.data ||
        "customerPhone" in ord.data ||
        "customerAddress" in ord.data ||
        !Array.isArray(ord.data.items);
      if (!needsNormalization) {
        report.skippedIdempotent += 1;
        continue;
      }
      const norm = buildNormalizedOrder(ord.data, restId, ord.id, nowValue);
      if (norm.error) {
        report.conflicts.push(norm.error);
        continue;
      }
      report.planned.ordersNormalized += 1;
      report.operations.push({
        type: "normalize_order",
        path: `restaurants/${restId}/orders/${ord.id}`,
        data: norm.order,
      });
    }
  }

  for (const u of snapshot.users ?? []) {
    if (!isValidId(u.id)) {
      report.conflicts.push(`Invalid user doc ID "${u.id}".`);
      continue;
    }
    if ("role" in u.data) {
      report.planned.usersRoleStripped += 1;
      report.operations.push({
        type: "strip_user_role",
        path: `users/${u.id}`,
      });
    } else {
      report.skippedIdempotent += 1;
    }
  }

  return report;
}
