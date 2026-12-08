import type {
  MenuCategory,
  MenuItem,
  PublicStorefront,
  TenantDataSource,
} from "../../types/tenant.ts";

export const DEFAULT_DEMO_SLUG = "maghraoui-restau";

export const DEMO_FALLBACK_SLUGS: ReadonlySet<string> = new Set([
  "maghraoui-restau",
  "big-burger",
  "demo",
]);

const SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function normalizeRestaurantSlug(rawSlug: string | undefined | null): string {
  if (!rawSlug) return "";
  return rawSlug.trim().toLowerCase();
}

export function isValidRestaurantSlug(rawSlug: string | undefined | null): boolean {
  const normalized = normalizeRestaurantSlug(rawSlug);
  return normalized.length >= 2 && normalized.length <= 64 && SLUG_REGEX.test(normalized);
}

export type TenantSnapshot = {
  storefront: PublicStorefront;
  categories: MenuCategory[];
  items: MenuItem[];
};

export type TenantResolutionResult =
  | {
      status: "ready";
      source: TenantDataSource;
      data: TenantSnapshot;
    }
  | {
      status: "not_found";
      reason: string;
    }
  | {
      status: "error";
      error: string;
    };

export interface TenantRepository {
  resolveBySlug(slug: string): Promise<TenantResolutionResult>;
}

export function createTenantRepository(options?: {
  getDemoSnapshot?: (slug: string) => TenantSnapshot;
}): TenantRepository {
  return {
    async resolveBySlug(rawSlug: string): Promise<TenantResolutionResult> {
      const slug = normalizeRestaurantSlug(rawSlug);

      if (!isValidRestaurantSlug(slug)) {
        return {
          status: "not_found",
          reason: "Invalid restaurant URL slug.",
        };
      }

      if (DEMO_FALLBACK_SLUGS.has(slug) && options?.getDemoSnapshot) {
        return {
          status: "ready",
          source: "demo_fallback",
          data: options.getDemoSnapshot(slug),
        };
      }

      return {
        status: "not_found",
        reason: `No published restaurant storefront was found for "${slug}".`,
      };
    },
  };
}
