import type {
  MenuCategory,
  MenuItem,
  PublicStorefront,
  TenantDataSource,
} from "../../types/tenant.ts";

export function buildFirestoreStorefrontProjection(
  slug: string,
  raw: Record<string, unknown>
): PublicStorefront | null {
  if (
    raw.isPublished !== true ||
    raw.status !== "active" ||
    typeof raw.restaurantId !== "string" ||
    raw.restaurantId.trim().length === 0
  ) {
    return null;
  }

  const rawBranding =
    raw.branding && typeof raw.branding === "object"
      ? (raw.branding as Record<string, unknown>)
      : {};
  const rawOrdering =
    raw.ordering && typeof raw.ordering === "object"
      ? (raw.ordering as Record<string, unknown>)
      : {};
  const rawDelivery =
    raw.deliveryConfig && typeof raw.deliveryConfig === "object"
      ? (raw.deliveryConfig as Record<string, unknown>)
      : {};

  const name = typeof raw.name === "string" && raw.name.trim() ? raw.name.trim() : slug;

  return {
    restaurantId: raw.restaurantId,
    slug,
    name,
    heroTitle:
      typeof raw.heroTitle === "string" && raw.heroTitle.trim()
        ? raw.heroTitle.trim()
        : name.toUpperCase(),
    subtitle:
      typeof raw.subtitle === "string" ? raw.subtitle.trim() : "",
    isPublished: true,
    isDemo: Boolean(raw.isDemo),
    status: "active",
    branding: {
      logoUrl: typeof rawBranding.logoUrl === "string" ? rawBranding.logoUrl : "",
      primaryColor:
        typeof rawBranding.primaryColor === "string" ? rawBranding.primaryColor : "#FFB800",
      accentColor:
        typeof rawBranding.accentColor === "string" ? rawBranding.accentColor : "#e63946",
      ...(typeof rawBranding.logoStoragePath === "string"
        ? { logoStoragePath: rawBranding.logoStoragePath }
        : {}),
    },
    ordering: {
      whatsappNumber:
        typeof rawOrdering.whatsappNumber === "string" ? rawOrdering.whatsappNumber : "",
      whatsappEnabled: Boolean(rawOrdering.whatsappEnabled),
      currencyCode:
        typeof rawOrdering.currencyCode === "string" ? rawOrdering.currencyCode : "USD",
      currencySymbol:
        typeof rawOrdering.currencySymbol === "string" ? rawOrdering.currencySymbol : "$",
      orderRefPrefix:
        typeof rawOrdering.orderRefPrefix === "string" ? rawOrdering.orderRefPrefix : "MR",
    },
    deliveryConfig: {
      enabled:
        typeof rawDelivery.enabled === "boolean" ? rawDelivery.enabled : true,
      fee: typeof rawDelivery.fee === "number" && Number.isFinite(rawDelivery.fee) ? rawDelivery.fee : 0,
      freeThreshold:
        typeof rawDelivery.freeThreshold === "number" && Number.isFinite(rawDelivery.freeThreshold)
          ? rawDelivery.freeThreshold
          : 0,
    },
    ...(Array.isArray(raw.locations)
      ? { locations: raw.locations as PublicStorefront["locations"] }
      : {}),
    ...(raw.about && typeof raw.about === "object"
      ? { about: raw.about as PublicStorefront["about"] }
      : {}),
    updatedAt: typeof raw.updatedAt === "string" ? raw.updatedAt : "",
  };
}

export function sortMenuCategories(categories: ReadonlyArray<MenuCategory>): MenuCategory[] {
  return [...categories]
    .filter((c) => c.isActive)
    .sort((a, b) => a.sortOrder - b.sortOrder);
}

export function sortMenuItems(items: ReadonlyArray<MenuItem>): MenuItem[] {
  return [...items]
    .filter((item) => item.isAvailable)
    .sort((a, b) => a.sortOrder - b.sortOrder);
}

export function getHeroFeaturedItems(items: ReadonlyArray<MenuItem>): MenuItem[] {
  const available = sortMenuItems(items);
  const featured = available.filter((i) => i.isFeaturedInHero);
  return featured.length > 0 ? featured : available.slice(0, 5);
}

export function getUpsellItems(items: ReadonlyArray<MenuItem>): MenuItem[] {
  return sortMenuItems(items).filter((i) => i.isUpsell);
}

export function isLiveFirestoreTenant(
  storefront: PublicStorefront | null,
  source: TenantDataSource | null
): boolean {
  return source === "firestore" && Boolean(storefront) && storefront?.isDemo !== true;
}
