import { createContext, useCallback, useEffect, useState, type ReactNode } from "react";
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  where,
} from "firebase/firestore";
import type {
  MenuCategory,
  MenuItem,
  TenantLoadState,
} from "../types/tenant";
import { buildDemoTenantSnapshot } from "../lib/tenant/demoFallbackTenant";
import {
  DEFAULT_DEMO_SLUG,
  createTenantRepository,
  isValidRestaurantSlug,
  normalizeRestaurantSlug,
  type TenantRepository,
  type TenantResolutionResult,
} from "../lib/tenant/tenantRepository";
import {
  buildFirestoreStorefrontProjection,
  sortMenuCategories,
  sortMenuItems,
} from "../lib/tenant/storefrontAdapter";
import { db } from "../lib/firebase/client";

export type TenantContextValue = TenantLoadState & {
  slug: string;
  reload: () => void;
};

export const TenantContext = createContext<TenantContextValue | null>(null);

const fallbackRepository: TenantRepository = createTenantRepository({
  getDemoSnapshot: buildDemoTenantSnapshot,
});

function isPermissionDeniedError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const code = (err as { code?: unknown }).code;
  return code === "permission-denied";
}

async function resolveTenantFromFirestoreOrFallback(
  rawSlug: string
): Promise<TenantResolutionResult> {
  const slug = normalizeRestaurantSlug(rawSlug);
  if (!isValidRestaurantSlug(slug)) {
    return {
      status: "not_found",
      reason: "Invalid restaurant URL slug.",
    };
  }

  let pubSnap;
  try {
    pubSnap = await getDoc(doc(db, "publicStorefronts", slug));
  } catch (err) {
    // Unpublished/suspended publicStorefronts return permission-denied by design.
    if (isPermissionDeniedError(err)) {
      return {
        status: "not_found",
        reason: `Storefront "${slug}" is not currently published or active.`,
      };
    }
    return {
      status: "error",
      error: "Unable to connect to the restaurant catalog right now. Please try again.",
    };
  }

  if (!pubSnap.exists()) {
    return fallbackRepository.resolveBySlug(slug);
  }

  const raw = pubSnap.data() as Record<string, unknown>;
  const storefront = buildFirestoreStorefrontProjection(slug, raw);
  if (!storefront) {
    return {
      status: "not_found",
      reason: `Storefront "${slug}" is not currently published or active.`,
    };
  }

  const restaurantId = storefront.restaurantId;

  try {
    // Public catalog queries strictly filter active categories & available items
    const [catSnap, itemSnap] = await Promise.all([
      getDocs(
        query(
          collection(db, "restaurants", restaurantId, "menuCategories"),
          where("isActive", "==", true),
          limit(50)
        )
      ),
      getDocs(
        query(
          collection(db, "restaurants", restaurantId, "menuItems"),
          where("isAvailable", "==", true),
          limit(100)
        )
      ),
    ]);

    const categories: MenuCategory[] = sortMenuCategories(
      catSnap.docs.map((d) => {
        const data = d.data() as Partial<MenuCategory>;
        return {
          id: d.id,
          restaurantId,
          name: String(data.name ?? ""),
          navLabel: String(data.navLabel ?? data.name ?? ""),
          kicker: data.kicker,
          title: data.title,
          sortOrder: typeof data.sortOrder === "number" ? data.sortOrder : 0,
          isActive: true,
          createdAt: typeof data.createdAt === "string" ? data.createdAt : "",
          updatedAt: typeof data.updatedAt === "string" ? data.updatedAt : "",
        };
      })
    );

    const activeCategoryIds = new Set(categories.map((c) => c.id));
    const items: MenuItem[] = sortMenuItems(
      itemSnap.docs
        .map((d) => {
          const data = d.data() as Partial<MenuItem>;
          return {
            id: d.id,
            restaurantId,
            categoryId: String(data.categoryId ?? ""),
            name: String(data.name ?? ""),
            tagline: String(data.tagline ?? ""),
            description: String(data.description ?? ""),
            price: typeof data.price === "number" ? data.price : 0,
            imageUrl: String(data.imageUrl ?? ""),
            imageStoragePath:
              typeof data.imageStoragePath === "string" ? data.imageStoragePath : undefined,
            kcal: data.kcal,
            volume: data.volume,
            tag: data.tag,
            glow: data.glow,
            useCutout: data.useCutout,
            isAvailable: true,
            isFeaturedInHero: Boolean(data.isFeaturedInHero),
            isUpsell: Boolean(data.isUpsell),
            sortOrder: typeof data.sortOrder === "number" ? data.sortOrder : 0,
            createdAt: typeof data.createdAt === "string" ? data.createdAt : "",
            updatedAt: typeof data.updatedAt === "string" ? data.updatedAt : "",
          };
        })
        // Hide orphaned items whose category is inactive
        .filter((item) => activeCategoryIds.has(item.categoryId))
    );

    return {
      status: "ready",
      source: "firestore",
      data: {
        storefront,
        categories,
        items,
      },
    };
  } catch (err) {
    if (isPermissionDeniedError(err)) {
      return {
        status: "not_found",
        reason: `Storefront "${slug}" is not currently available.`,
      };
    }
    return {
      status: "error",
      error: "Failed to load restaurant menu items. Please retry.",
    };
  }
}

const defaultRepository: TenantRepository = {
  resolveBySlug: resolveTenantFromFirestoreOrFallback,
};

export function TenantProvider({
  slug = DEFAULT_DEMO_SLUG,
  repository = defaultRepository,
  children,
}: {
  slug?: string;
  repository?: TenantRepository;
  children: ReactNode;
}) {
  const [state, setState] = useState<TenantLoadState>({
    status: "loading",
    storefront: null,
    categories: [],
    items: [],
    source: null,
    error: null,
  });
  const [reloadTick, setReloadTick] = useState(0);

  const reload = useCallback(() => {
    setReloadTick((t) => t + 1);
  }, []);

  useEffect(() => {
    let alive = true;
    setState((prev) => ({ ...prev, status: "loading", error: null }));

    repository
      .resolveBySlug(slug)
      .then((result) => {
        if (!alive) return;
        if (result.status === "ready") {
          setState({
            status: "ready",
            storefront: result.data.storefront,
            categories: result.data.categories,
            items: result.data.items,
            source: result.source,
            error: null,
          });
        } else if (result.status === "not_found") {
          setState({
            status: "not_found",
            storefront: null,
            categories: [],
            items: [],
            source: null,
            error: result.reason,
          });
        } else {
          setState({
            status: "error",
            storefront: null,
            categories: [],
            items: [],
            source: null,
            error: result.error,
          });
        }
      })
      .catch(() => {
        if (!alive) return;
        setState({
          status: "error",
          storefront: null,
          categories: [],
          items: [],
          source: null,
          error: "Failed to load restaurant data.",
        });
      });

    return () => {
      alive = false;
    };
  }, [slug, repository, reloadTick]);

  return (
    <TenantContext.Provider value={{ ...state, slug, reload }}>
      {children}
    </TenantContext.Provider>
  );
}
