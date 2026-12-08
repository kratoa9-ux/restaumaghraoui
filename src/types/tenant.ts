export type RestaurantStatus = "active" | "suspended";

export type RestaurantBranding = {
  logoUrl: string;
  primaryColor: string;
  accentColor: string;
  logoStoragePath?: string;
};

export type RestaurantOrderingConfig = {
  whatsappNumber: string;
  whatsappEnabled: boolean;
  currencyCode: string;
  currencySymbol: string;
  orderRefPrefix: string;
};

export type RestaurantDeliveryConfig = {
  enabled: boolean;
  fee: number;
  freeThreshold: number;
};

export type RestaurantLocation = {
  id: string;
  name: string;
  addr: string;
  hours: string;
  x: number;
  y: number;
};

export type RestaurantAboutStat = {
  value: number;
  suffix: string;
  label: string;
};

export type RestaurantAboutConfig = {
  kicker: string;
  headline: string;
  highlight: string;
  body: string;
  stats: RestaurantAboutStat[];
};

/**
 * Public storefront projection stored at /publicStorefronts/{slug}.
 * Never includes private owner/account/billing identifiers.
 */
export type PublicStorefront = {
  restaurantId: string;
  slug: string;
  name: string;
  heroTitle: string;
  subtitle: string;
  isPublished: boolean;
  isDemo: boolean;
  status: RestaurantStatus;
  branding: RestaurantBranding;
  ordering: RestaurantOrderingConfig;
  deliveryConfig: RestaurantDeliveryConfig;
  locations?: RestaurantLocation[];
  about?: RestaurantAboutConfig;
  updatedAt: string;
};

/**
 * Private tenant record stored at /restaurants/{restaurantId}.
 * Restricted to active tenant members and verified platform_owner admins.
 */
export type Restaurant = {
  id: string;
  slug: string;
  name: string;
  heroTitle: string;
  subtitle: string;
  isPublished: boolean;
  isDemo: boolean;
  status: RestaurantStatus;
  ownerCount: number;
  branding: RestaurantBranding;
  ordering: RestaurantOrderingConfig;
  deliveryConfig: RestaurantDeliveryConfig;
  locations?: RestaurantLocation[];
  about?: RestaurantAboutConfig;
  createdAt: string;
  updatedAt: string;
};

export type MenuCategory = {
  id: string;
  restaurantId: string;
  name: string;
  navLabel: string;
  kicker?: string;
  title?: string;
  sortOrder: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
};

export type MenuItem = {
  id: string;
  restaurantId: string;
  categoryId: string;
  name: string;
  tagline: string;
  description: string;
  price: number;
  imageUrl: string;
  imageStoragePath?: string;
  kcal?: number;
  volume?: string;
  tag?: string;
  glow?: string;
  useCutout?: boolean;
  isAvailable: boolean;
  isFeaturedInHero: boolean;
  isUpsell: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
};

export type TenantDataSource = "demo_fallback" | "firestore";

export type TenantLoadStatus = "idle" | "loading" | "ready" | "not_found" | "error";

export type TenantLoadState = {
  status: TenantLoadStatus;
  storefront: PublicStorefront | null;
  categories: MenuCategory[];
  items: MenuItem[];
  source: TenantDataSource | null;
  error: string | null;
};
