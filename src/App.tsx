import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Link, Route, Routes } from "react-router-dom";
import { friesImg } from "./data";
import { cutout, type Cutout } from "./lib/cutout";
import type { CartItem, User } from "./types";
import type { MenuItem, TenantDataSource } from "./types/tenant";
import type { TenantSnapshot } from "./lib/tenant/tenantRepository";
import { buildDemoTenantSnapshot } from "./lib/tenant/demoFallbackTenant";
import {
  getHeroFeaturedItems,
  getUpsellItems,
  isLiveFirestoreTenant,
} from "./lib/tenant/storefrontAdapter";
import Hero from "./components/Hero";
import { About, Contact, MapSection, Menu, Navbar, scrollToId } from "./components/Sections";
import { AuthModal } from "./components/AuthModal";
import { CartDrawer } from "./components/CartDrawer";
import { ErrorBoundary } from "./components/ErrorBoundary";
import {
  RequireAuth,
  RequirePlatformOwner,
} from "./components/auth/RouteGuards";
import { AuthProvider } from "./context/AuthContext";
import { useAuth } from "./hooks/useAuth";
import {
  DashboardMenuPage,
  DashboardOrdersPage,
  DashboardOverviewPage,
  DashboardSettingsPage,
  DashboardTenantGate,
} from "./pages/DashboardPages";
import { LoginPage } from "./pages/LoginPage";
import { PlatformPage } from "./pages/PlatformPage";
import { TenantStorefrontPage } from "./pages/TenantStorefrontPage";
import { clearLegacyAuthStorage } from "./lib/beta";
import { formatCurrency } from "./lib/order";
import logo from "./assets/images/logo.png";

const COMBO_ITEM_ID = "combo-999";

function getCartStorageKey(slug: string): string {
  return `maghraoui_cart_${slug}`;
}

function getStoredCart(slug: string, items: ReadonlyArray<MenuItem>): CartItem[] {
  try {
    const raw = localStorage.getItem(getCartStorageKey(slug));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is CartItem =>
          Boolean(item) &&
          (typeof item.id === "string" || typeof item.id === "number") &&
          typeof item.name === "string" &&
          typeof item.price === "number" &&
          Number.isFinite(item.price) &&
          item.price >= 0 &&
          typeof item.quantity === "number" &&
          Number.isFinite(item.quantity) &&
          item.quantity > 0
      )
      .map((item) => {
        const matched = items.find((m) => m.id === String(item.id));
        return {
          ...item,
          quantity: Math.floor(item.quantity),
          image: item.image || matched?.imageUrl,
        };
      });
  } catch {
    return [];
  }
}

function saveStoredCart(slug: string, items: CartItem[]) {
  try {
    const key = getCartStorageKey(slug);
    if (items.length === 0) {
      localStorage.removeItem(key);
      return;
    }
    const serializable = items.map(({ cutUrl: _cutUrl, ...rest }) => rest);
    localStorage.setItem(key, JSON.stringify(serializable));
  } catch {
    // ignore storage errors when disabled or full
  }
}

export function StorefrontView({
  snapshot: propSnapshot,
  source = "demo_fallback",
}: {
  snapshot?: TenantSnapshot;
  source?: TenantDataSource;
}) {
  const demoSnapshot = useMemo(() => buildDemoTenantSnapshot(), []);
  const storefront = propSnapshot?.storefront ?? demoSnapshot.storefront;
  const categories = propSnapshot?.categories ?? demoSnapshot.categories;
  const items = propSnapshot?.items ?? demoSnapshot.items;
  const isLiveTenant = isLiveFirestoreTenant(storefront, source);
  const heroItems = useMemo(() => getHeroFeaturedItems(items), [items]);
  const upsellItems = useMemo(() => getUpsellItems(items), [items]);

  const { session, signOut } = useAuth();
  const [cutsById, setCutsById] = useState<Record<string, Cutout>>({});
  const [stageReady, setStageReady] = useState<boolean>(() => isLiveTenant);
  const [cartItems, setCartItems] = useState<CartItem[]>(() =>
    getStoredCart(storefront.slug, items)
  );
  const [cartOpen, setCartOpen] = useState(false);
  const loadedSlugRef = useRef(storefront.slug);

  const user: User | null =
    session.status === "authenticated" && session.user
      ? {
          id: session.user.uid,
          name:
            session.user.displayName ||
            session.user.email?.split("@")[0] ||
            "Member",
          email: session.user.email || "",
        }
      : null;

  const hasDashboardAccess =
    session.status === "authenticated" &&
    (session.platformRole === "platform_owner" ||
      session.memberships[storefront.restaurantId]?.status === "active");

  const [auth, setAuth] = useState<"login" | "signup" | null>(null);
  const [toast, setToast] = useState<{ message: string; icon?: string } | null>(null);

  const showToast = (message: string, icon = "🍔") => {
    setToast({ message, icon });
  };

  useEffect(() => {
    clearLegacyAuthStorage();
  }, []);

  useEffect(() => {
    if (loadedSlugRef.current === storefront.slug) return;
    loadedSlugRef.current = storefront.slug;
    setCartItems(getStoredCart(storefront.slug, items));
  }, [storefront.slug, items]);

  useEffect(() => {
    saveStoredCart(storefront.slug, cartItems);
  }, [storefront.slug, cartItems]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3200);
    return () => clearTimeout(t);
  }, [toast]);

  const cutoutCandidates = useMemo(
    () => items.filter((item) => item.useCutout && item.imageUrl),
    [items]
  );
  const cutoutSignature = useMemo(
    () => cutoutCandidates.map((item) => `${item.id}:${item.imageUrl}`).join("|"),
    [cutoutCandidates]
  );

  // Process canvas cutouts only for items marked `useCutout` (demo hero/burger images)
  useEffect(() => {
    let alive = true;

    if (cutoutCandidates.length === 0) {
      setCutsById((prev) => (Object.keys(prev).length === 0 ? prev : {}));
      setStageReady(true);
      return () => {
        alive = false;
      };
    }

    const minWait = isLiveTenant
      ? Promise.resolve()
      : new Promise((r) => setTimeout(r, 1400));

    const safeCutouts = Promise.all(
      cutoutCandidates.map(async (item) => {
        const res = await cutout(item.imageUrl).catch(
          (): Cutout => ({ url: item.imageUrl, ratio: 0.78 })
        );
        return [item.id, res] as const;
      })
    );

    Promise.all([safeCutouts, minWait]).then(([pairs]) => {
      if (!alive) return;
      const map: Record<string, Cutout> = {};
      for (const [id, c] of pairs) {
        map[id] = c;
      }
      setCutsById(map);
      setStageReady(true);
      setCartItems((prev) => {
        let changed = false;
        const next = prev.map((ci) => {
          if (ci.cutUrl) return ci;
          const match = map[String(ci.id)];
          if (!match) return ci;
          changed = true;
          return { ...ci, cutUrl: match.url };
        });
        return changed ? next : prev;
      });
    });

    return () => {
      alive = false;
    };
  }, [cutoutCandidates, cutoutSignature, isLiveTenant]);

  const totalCartCount = cartItems.reduce((acc, item) => acc + item.quantity, 0);
  const currencySymbol = storefront.ordering.currencySymbol || "$";

  const handleAddMenuItem = (item: MenuItem, resolvedImage?: string) => {
    const cutUrl = cutsById[item.id]?.url;
    setCartItems((prev) => {
      const idx = prev.findIndex((i) => String(i.id) === item.id);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = { ...copy[idx], quantity: copy[idx].quantity + 1 };
        return copy;
      }
      return [
        ...prev,
        {
          id: item.id,
          name: item.name,
          price: item.price,
          ...(cutUrl ? { cutUrl } : {}),
          image: resolvedImage || item.imageUrl,
          quantity: 1,
          isDrink: item.categoryId.toLowerCase().includes("gazouz"),
          isSide: item.categoryId.toLowerCase().includes("side"),
          isCombo: item.isUpsell && item.id === COMBO_ITEM_ID,
        },
      ];
    });
    showToast(`Added ${item.name} to cart!`, "🛒");
  };

  const handleAddDemoDrink = (drink: {
    id: number;
    name: string;
    price: number;
    image: string;
  }) => {
    const itemId = `drink-${drink.id}`;
    const found = items.find((i) => i.id === itemId);
    if (found) {
      handleAddMenuItem(found);
      return;
    }
    setCartItems((prev) => {
      const idx = prev.findIndex((i) => String(i.id) === itemId);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = { ...copy[idx], quantity: copy[idx].quantity + 1 };
        return copy;
      }
      return [
        ...prev,
        {
          id: itemId,
          name: drink.name,
          price: drink.price,
          image: drink.image,
          quantity: 1,
          isDrink: true,
        },
      ];
    });
    showToast(`Added ${drink.name}!`, "🍾");
  };

  const handleAddDemoCombo = () => {
    const comboItem = items.find((i) => i.id === COMBO_ITEM_ID);
    if (comboItem) {
      handleAddMenuItem(comboItem, friesImg);
      return;
    }
    setCartItems((prev) => {
      const idx = prev.findIndex((i) => String(i.id) === COMBO_ITEM_ID);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = { ...copy[idx], quantity: copy[idx].quantity + 1 };
        return copy;
      }
      return [
        ...prev,
        {
          id: COMBO_ITEM_ID,
          name: "Fries & Shake Combo",
          price: 4.5,
          image: friesImg,
          quantity: 1,
          isCombo: true,
        },
      ];
    });
    showToast(`Added Combo (${formatCurrency(4.5, currencySymbol)})!`, "🍟");
  };

  const handleUpdateQty = (itemId: string | number, delta: number) => {
    setCartItems((prev) => {
      return prev
        .map((item) => {
          if (String(item.id) === String(itemId)) {
            const nextQty = item.quantity + delta;
            return nextQty > 0 ? { ...item, quantity: nextQty } : null;
          }
          return item;
        })
        .filter(Boolean) as CartItem[];
    });
  };

  const handleRemoveItem = (itemId: string | number) => {
    setCartItems((prev) =>
      prev.filter((item) => String(item.id) !== String(itemId))
    );
  };

  const handleClearCart = () => {
    setCartItems([]);
  };

  const aboutFeaturedCut =
    heroItems[2] ? cutsById[heroItems[2].id]?.url || heroItems[2].imageUrl : undefined;

  return (
    <div className="bg-black font-sans text-white antialiased">
      {/* Loading Screen (Demo Cutout Staging) */}
      <AnimatePresence>
        {!stageReady && (
          <motion.div
            key="loader"
            className="fixed inset-0 z-[200] flex flex-col items-center justify-center bg-black"
            exit={{ opacity: 0, scale: 1.1 }}
            transition={{ duration: 0.7 }}
          >
            <motion.img
              src={storefront.branding.logoUrl || logo}
              alt={storefront.name}
              className="h-24 w-24 rounded-full object-cover shadow-[0_0_40px_rgba(255,184,0,0.25)]"
              animate={{ rotateY: 360 }}
              transition={{ repeat: Infinity, duration: 2, ease: "linear" }}
            />
            <div className="mt-5 text-xl font-black uppercase tracking-[0.25em] text-[#FFB800]">
              {storefront.name}
            </div>
            <div className="mt-4 h-[3px] w-52 overflow-hidden rounded bg-white/10">
              <motion.div
                className="h-full bg-[#FFB800]"
                initial={{ width: "0%" }}
                animate={{ width: "100%" }}
                transition={{ duration: 1.4, ease: "easeInOut" }}
              />
            </div>
            <div className="mt-3 text-xs uppercase tracking-[0.4em] text-white/50">Grilling…</div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main App */}
      {stageReady && (
        <>
          <Navbar
            storefront={storefront}
            categories={categories}
            hasLocations={Boolean(storefront.locations && storefront.locations.length > 0)}
            hasAbout={Boolean(storefront.about)}
            hasDashboardAccess={hasDashboardAccess}
            cartCount={totalCartCount}
            onOpenCart={() => setCartOpen(true)}
            user={user}
            onAuth={setAuth}
            onLogout={() => {
              void signOut();
            }}
          />
          <Hero
            heroTitle={storefront.heroTitle}
            subtitle={storefront.subtitle}
            currencySymbol={currencySymbol}
            items={heroItems}
            cutsById={cutsById}
            onOrder={(item) => {
              handleAddMenuItem(item);
              setCartOpen(true);
            }}
            onMore={() => scrollToId("food")}
          />
          <Menu
            storefront={storefront}
            categories={categories}
            items={items}
            cutsById={cutsById}
            onAddMenuItem={handleAddMenuItem}
            onAddCombo={handleAddDemoCombo}
          />
          <MapSection locations={storefront.locations} />
          <About
            about={storefront.about}
            cutUrl={aboutFeaturedCut}
            restaurantName={storefront.name}
          />
          <Contact storefront={storefront} />

          {/* Beta Account Status Modal (Demo only) */}
          <AuthModal
            mode={auth}
            setMode={setAuth}
            onClose={() => setAuth(null)}
          />

          {/* Interactive Cart Drawer */}
          <CartDrawer
            open={cartOpen}
            onClose={() => setCartOpen(false)}
            items={cartItems}
            onUpdateQty={handleUpdateQty}
            onRemoveItem={handleRemoveItem}
            onAddCombo={handleAddDemoCombo}
            onAddDrink={handleAddDemoDrink}
            onAddMenuItem={(item) => handleAddMenuItem(item)}
            onClearCart={handleClearCart}
            user={user}
            storefront={storefront}
            isLiveTenant={isLiveTenant}
            upsellItems={upsellItems}
            onOrderPrepared={(orderId, live) => {
              showToast(
                live
                  ? `Order ${orderId} saved (Pending Restaurant Confirmation).`
                  : `Test order ${orderId} prepared — demo only, not a real order.`,
                "📲"
              );
            }}
          />

          {/* Toast Notification */}
          <AnimatePresence>
            {toast && (
              <motion.div
                initial={{ opacity: 0, y: 30, scale: 0.9 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 20, scale: 0.9 }}
                className="fixed bottom-8 left-1/2 z-[300] flex -translate-x-1/2 items-center gap-3 rounded-full border border-[#FFB800]/40 bg-zinc-950/95 px-6 py-3 text-sm font-semibold text-white shadow-2xl backdrop-blur-md"
              >
                <span className="text-xl">{toast.icon || "🍔"}</span>
                <span>{toast.message}</span>
              </motion.div>
            )}
          </AnimatePresence>

          {source === "demo_fallback" && storefront.slug !== "maghraoui-restau" && (
            <div className="border-t border-white/10 bg-zinc-950 px-6 py-3 text-center text-[11px] text-white/55">
              Tenant Demo Route:{" "}
              <span className="font-semibold text-[#FFB800]">/r/{storefront.slug}</span>
            </div>
          )}
        </>
      )}
    </div>
  );
}

function NotFoundPage() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-black px-6 text-center text-white antialiased">
      <div className="w-full max-w-md rounded-3xl border border-white/10 bg-zinc-950 p-8 shadow-2xl">
        <div className="text-xs font-bold uppercase tracking-[0.25em] text-[#FFB800]">
          404 — Route Not Found
        </div>
        <h1 className="mt-3 text-2xl font-black uppercase tracking-wide">
          Page Not Available
        </h1>
        <p className="mt-2 text-sm text-white/65">
          The requested path does not exist on this storefront.
        </p>
        <Link
          to="/"
          className="mt-6 inline-flex rounded-full bg-[#FFB800] px-6 py-2.5 text-xs font-black uppercase tracking-wider text-black transition hover:bg-white"
        >
          Back to Home
        </Link>
      </div>
    </div>
  );
}

export default function App() {
  useEffect(() => {
    clearLegacyAuthStorage();
  }, []);

  return (
    <ErrorBoundary>
      <AuthProvider>
        <Routes>
          <Route path="/" element={<StorefrontView />} />
          <Route path="/r/:restaurantSlug" element={<TenantStorefrontPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route
            path="/dashboard"
            element={
              <RequireAuth>
                <DashboardTenantGate>
                  <DashboardOverviewPage />
                </DashboardTenantGate>
              </RequireAuth>
            }
          />
          <Route
            path="/dashboard/orders"
            element={
              <RequireAuth>
                <DashboardTenantGate>
                  <DashboardOrdersPage />
                </DashboardTenantGate>
              </RequireAuth>
            }
          />
          <Route
            path="/dashboard/menu"
            element={
              <RequireAuth>
                <DashboardTenantGate>
                  <DashboardMenuPage />
                </DashboardTenantGate>
              </RequireAuth>
            }
          />
          <Route
            path="/dashboard/settings"
            element={
              <RequireAuth>
                <DashboardTenantGate>
                  <DashboardSettingsPage />
                </DashboardTenantGate>
              </RequireAuth>
            }
          />
          <Route
            path="/r/:restaurantSlug/dashboard"
            element={
              <RequireAuth>
                <DashboardTenantGate>
                  <DashboardOverviewPage />
                </DashboardTenantGate>
              </RequireAuth>
            }
          />
          <Route
            path="/r/:restaurantSlug/dashboard/orders"
            element={
              <RequireAuth>
                <DashboardTenantGate>
                  <DashboardOrdersPage />
                </DashboardTenantGate>
              </RequireAuth>
            }
          />
          <Route
            path="/r/:restaurantSlug/dashboard/menu"
            element={
              <RequireAuth>
                <DashboardTenantGate>
                  <DashboardMenuPage />
                </DashboardTenantGate>
              </RequireAuth>
            }
          />
          <Route
            path="/r/:restaurantSlug/dashboard/settings"
            element={
              <RequireAuth>
                <DashboardTenantGate>
                  <DashboardSettingsPage />
                </DashboardTenantGate>
              </RequireAuth>
            }
          />
          <Route
            path="/platform"
            element={
              <RequireAuth>
                <RequirePlatformOwner>
                  <PlatformPage />
                </RequirePlatformOwner>
              </RequireAuth>
            }
          />
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </AuthProvider>
    </ErrorBoundary>
  );
}
