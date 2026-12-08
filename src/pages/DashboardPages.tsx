import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import {
  Link,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router-dom";
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
} from "firebase/firestore";
import { getDownloadURL, ref as storageRef, uploadBytes } from "firebase/storage";
import { useAuth } from "../hooks/useAuth";
import { RequireTenantRole } from "../components/auth/RouteGuards";
import {
  callInviteTenantMember,
  callRemoveTenantMember,
  callUpdateOrderStatus,
  callUpdateTenantMemberRoleOrStatus,
  db,
  getAppCheckStatus,
  getSafeFirebaseErrorMessage,
  storage,
} from "../lib/firebase/client";
import { formatCurrency } from "../lib/order";
import { ALLOWED_ORDER_STATUS_TRANSITIONS, type Order, type OrderStatus } from "../types/order";
import type { TenantInvitation, TenantMember, TenantRole } from "../types/auth";
import type { MenuCategory, MenuItem, Restaurant } from "../types/tenant";

type DashboardRole = "platform_owner" | TenantRole;

type DashboardTenantContextValue = {
  restaurantId: string;
  role: DashboardRole;
  memberships: TenantMember[];
};

const DashboardTenantContext =
  createContext<DashboardTenantContextValue | null>(null);

function useDashboardTenant() {
  const ctx = useContext(DashboardTenantContext);
  if (!ctx) {
    throw new Error("useDashboardTenant must be used inside DashboardTenantGate");
  }
  return ctx;
}

const ALLOWED_IMAGE_MIME = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/avif",
]);
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

export function DashboardTenantGate({ children }: { children: ReactNode }) {
  const { authReady, session } = useAuth();
  const { restaurantSlug } = useParams<{ restaurantSlug?: string }>();
  const [searchParams] = useSearchParams();

  const membershipsList = Object.values(session.memberships);
  const queryTenantId = searchParams.get("tenant")?.trim() || null;

  let resolvedRestaurantId: string | null = null;
  if (restaurantSlug) {
    resolvedRestaurantId = restaurantSlug;
  } else if (queryTenantId) {
    resolvedRestaurantId = queryTenantId;
  } else if (membershipsList.length > 0) {
    resolvedRestaurantId = membershipsList[0].restaurantId;
  }

  if (!authReady || session.status === "loading") {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-black px-6 text-white antialiased">
        <div className="h-10 w-10 animate-spin rounded-full border-2 border-[#FFB800]/30 border-t-[#FFB800]" />
        <p className="mt-4 text-xs font-bold uppercase tracking-[0.25em] text-[#FFB800]">
          Resolving Restaurant Access…
        </p>
      </div>
    );
  }

  // If platform_owner enters /dashboard with no ?tenant= and no tenant memberships,
  // direct them cleanly to select a tenant in Platform Console.
  if (
    !resolvedRestaurantId &&
    session.platformRole === "platform_owner" &&
    session.user?.emailVerified
  ) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-black px-6 py-16 text-white antialiased">
        <div className="w-full max-w-lg rounded-3xl border border-[#FFB800]/30 bg-zinc-950 p-8 text-center shadow-2xl">
          <div className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#FFB800]">
            Select Restaurant Tenant
          </div>
          <h1 className="mt-3 text-2xl font-black uppercase tracking-wide">
            No Restaurant Selected
          </h1>
          <p className="mt-2 text-sm text-white/65">
            Choose a restaurant from the Platform Console or pass <code>?tenant=slug</code> to manage its dashboard.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link
              to="/platform"
              className="rounded-full bg-[#FFB800] px-5 py-2.5 text-xs font-black uppercase tracking-wider text-black hover:bg-white"
            >
              Open Platform Console
            </Link>
            <Link
              to="/"
              className="rounded-full border border-white/15 bg-white/5 px-5 py-2.5 text-xs font-bold uppercase tracking-wider text-white/80"
            >
              Storefront
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const membership = resolvedRestaurantId
    ? session.memberships[resolvedRestaurantId]
    : undefined;
  const resolvedRole: DashboardRole = membership
    ? membership.role
    : session.platformRole === "platform_owner"
    ? "platform_owner"
    : "restaurant_staff";

  return (
    <RequireTenantRole
      restaurantId={resolvedRestaurantId}
      allowedRoles={
        resolvedRestaurantId
          ? ["restaurant_owner", "restaurant_staff", "platform_owner"]
          : ["restaurant_owner", "restaurant_staff"]
      }
    >
      <DashboardTenantContext.Provider
        value={{
          restaurantId: resolvedRestaurantId!,
          role: resolvedRole,
          memberships: membershipsList,
        }}
      >
        {children}
      </DashboardTenantContext.Provider>
    </RequireTenantRole>
  );
}

function DashboardShell({
  title,
  description,
  activeSection,
  children,
}: {
  title: string;
  description: string;
  activeSection: "overview" | "orders" | "menu" | "settings";
  children?: ReactNode;
}) {
  const { restaurantId, role, memberships } = useDashboardTenant();
  const { restaurantSlug } = useParams<{ restaurantSlug?: string }>();
  const navigate = useNavigate();

  const buildPath = (section: "overview" | "orders" | "menu" | "settings") => {
    const suffix = section === "overview" ? "" : `/${section}`;
    if (restaurantSlug) {
      return `/r/${encodeURIComponent(restaurantSlug)}/dashboard${suffix}`;
    }
    return `/dashboard${suffix}?tenant=${encodeURIComponent(restaurantId)}`;
  };

  const navLinks: Array<{
    key: "overview" | "orders" | "menu" | "settings";
    label: string;
  }> = [
    { key: "overview", label: "Overview" },
    { key: "orders", label: "Orders" },
    { key: "menu", label: "Menu" },
    { key: "settings", label: "Settings & Team" },
  ];

  return (
    <div className="min-h-screen bg-black px-6 py-10 text-white antialiased">
      <div className="mx-auto max-w-5xl">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-6">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold uppercase tracking-[0.2em] text-[#FFB800]">
              <span>Tenant: {restaurantId}</span>
              <span className="rounded border border-white/15 bg-white/5 px-2 py-0.5 text-[10px] text-white/80">
                {role}
              </span>
            </div>
            <h1 className="mt-1 text-2xl font-black uppercase tracking-wide">{title}</h1>
            <p className="mt-1 text-sm text-white/65">{description}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {memberships.length > 1 && (
              <select
                aria-label="Switch restaurant"
                value={restaurantId}
                onChange={(e) => {
                  const nextId = e.target.value;
                  const suffix =
                    activeSection === "overview" ? "" : `/${activeSection}`;
                  navigate(`/dashboard${suffix}?tenant=${encodeURIComponent(nextId)}`);
                }}
                className="rounded-full border border-white/15 bg-zinc-950 px-3 py-2 text-xs font-semibold text-white outline-none focus:border-[#FFB800]"
              >
                {memberships.map((m) => (
                  <option key={m.restaurantId} value={m.restaurantId}>
                    {m.restaurantId} ({m.role})
                  </option>
                ))}
              </select>
            )}
            <Link
              to={`/r/${encodeURIComponent(restaurantId)}`}
              className="rounded-full border border-[#FFB800]/40 bg-[#FFB800]/10 px-4 py-2 text-xs font-bold uppercase tracking-wider text-[#FFB800] hover:bg-[#FFB800] hover:text-black"
            >
              View Storefront
            </Link>
            <Link
              to="/"
              className="rounded-full border border-white/15 bg-white/5 px-4 py-2 text-xs font-bold uppercase tracking-wider text-white/80 hover:border-[#FFB800]/50 hover:text-white"
            >
              Demo Home
            </Link>
          </div>
        </div>

        <nav className="mt-6 flex flex-wrap gap-2">
          {navLinks.map((item) => {
            const isActive = item.key === activeSection;
            return (
              <Link
                key={item.key}
                to={buildPath(item.key)}
                className={`rounded-full px-4 py-2 text-xs font-bold uppercase tracking-wider transition ${
                  isActive
                    ? "bg-[#FFB800] text-black"
                    : "border border-white/10 bg-zinc-950 text-white/70 hover:text-white"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="mt-8 rounded-3xl border border-white/10 bg-zinc-950 p-6">
          {children}
        </div>
      </div>
    </div>
  );
}

export function DashboardOverviewPage() {
  const { restaurantId } = useDashboardTenant();
  const [restaurant, setRestaurant] = useState<Restaurant | null>(null);
  const [counts, setCounts] = useState({ items: 0, categories: 0, orders: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setError(null);

    Promise.all([
      getDoc(doc(db, "restaurants", restaurantId)),
      getDocs(query(collection(db, "restaurants", restaurantId, "menuCategories"), limit(50))),
      getDocs(query(collection(db, "restaurants", restaurantId, "menuItems"), limit(100))),
      getDocs(query(collection(db, "restaurants", restaurantId, "orders"), limit(50))),
    ])
      .then(([restSnap, catSnap, itemSnap, orderSnap]) => {
        if (!alive) return;
        if (restSnap.exists()) {
          setRestaurant(restSnap.data() as Restaurant);
        }
        setCounts({
          categories: catSnap.size,
          items: itemSnap.size,
          orders: orderSnap.size,
        });
      })
      .catch((err) => {
        if (!alive) return;
        setError(getSafeFirebaseErrorMessage(err, "Failed to load restaurant overview."));
      })
      .finally(() => {
        if (alive) setLoading(false);
      });

    return () => {
      alive = false;
    };
  }, [restaurantId]);

  return (
    <DashboardShell
      title={restaurant?.name || "Restaurant Overview"}
      description="Live Firestore overview scoped strictly to your authorized restaurant tenant."
      activeSection="overview"
    >
      {loading ? (
        <p className="text-sm text-white/60">Loading overview…</p>
      ) : error ? (
        <div className="rounded-xl border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-200">
          {error}
        </div>
      ) : (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="rounded-2xl border border-white/10 bg-black/50 p-4">
              <div className="text-[11px] uppercase tracking-wider text-white/50">
                Menu Categories
              </div>
              <div className="mt-1 text-3xl font-black text-[#FFB800]">
                {counts.categories}
              </div>
            </div>
            <div className="rounded-2xl border border-white/10 bg-black/50 p-4">
              <div className="text-[11px] uppercase tracking-wider text-white/50">
                Menu Items
              </div>
              <div className="mt-1 text-3xl font-black text-[#FFB800]">
                {counts.items}
              </div>
            </div>
            <div className="rounded-2xl border border-white/10 bg-black/50 p-4">
              <div className="text-[11px] uppercase tracking-wider text-white/50">
                Recent Orders Loaded
              </div>
              <div className="mt-1 text-3xl font-black text-[#FFB800]">
                {counts.orders}
              </div>
            </div>
          </div>

          {restaurant && (
            <div className="rounded-2xl border border-white/10 bg-black/40 p-4 text-xs text-white/75">
              <div>
                <span className="font-bold text-white">Storefront Status:</span>{" "}
                {restaurant.status} · {restaurant.isPublished ? "Published" : "Unpublished"}
              </div>
              <div className="mt-1">
                <span className="font-bold text-white">Currency:</span>{" "}
                {restaurant.ordering?.currencyCode} ({restaurant.ordering?.currencySymbol})
              </div>
            </div>
          )}
        </div>
      )}
    </DashboardShell>
  );
}

export function DashboardOrdersPage() {
  const { restaurantId } = useDashboardTenant();
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyOrderId, setBusyOrderId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadOrders = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const snap = await getDocs(
        query(
          collection(db, "restaurants", restaurantId, "orders"),
          orderBy("createdAt", "desc"),
          limit(50)
        )
      );
      setOrders(snap.docs.map((d) => ({ ...(d.data() as Order), id: d.id })));
    } catch (err) {
      setError(getSafeFirebaseErrorMessage(err, "Failed to load orders."));
    } finally {
      setLoading(false);
    }
  }, [restaurantId]);

  useEffect(() => {
    void loadOrders();
  }, [loadOrders]);

  const handleTransition = async (orderId: string, nextStatus: OrderStatus) => {
    setBusyOrderId(orderId);
    setError(null);
    try {
      await callUpdateOrderStatus({ restaurantId, orderId, status: nextStatus });
      await loadOrders();
    } catch (err) {
      setError(getSafeFirebaseErrorMessage(err, "Failed to update order status."));
    } finally {
      setBusyOrderId(null);
    }
  };

  return (
    <DashboardShell
      title="Restaurant Orders"
      description="Live tenant orders validated by Cloud Functions. Status transitions enforce the server transition matrix."
      activeSection="orders"
    >
      <div className="mb-4 flex items-center justify-between">
        <span className="text-xs font-semibold text-white/60">
          Showing up to 50 most recent orders
        </span>
        <button
          type="button"
          onClick={() => void loadOrders()}
          className="rounded-full border border-white/15 px-3 py-1.5 text-xs font-bold text-white/80 hover:border-[#FFB800] hover:text-[#FFB800]"
        >
          Refresh
        </button>
      </div>

      {!getAppCheckStatus().configured && (
        <div
          role="alert"
          className="mb-4 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-200"
        >
          {getAppCheckStatus().error}
        </div>
      )}

      {error && (
        <div className="mb-4 rounded-xl border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-200">
          {error}
        </div>
      )}

      {loading ? (
        <p className="text-sm text-white/60">Loading orders…</p>
      ) : orders.length === 0 ? (
        <p className="text-sm text-white/60">No orders have been placed for this restaurant yet.</p>
      ) : (
        <div className="space-y-4">
          {orders.map((order) => {
            const transitions = ALLOWED_ORDER_STATUS_TRANSITIONS[order.status] ?? [];
            return (
              <div
                key={order.id}
                className="rounded-2xl border border-white/10 bg-black/50 p-4 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="font-mono text-sm font-black text-[#FFB800]">
                      {order.orderRef}
                    </span>
                    <span className="ml-2 rounded-full border border-white/15 bg-white/5 px-2.5 py-0.5 text-[10px] font-bold uppercase">
                      {order.status}
                    </span>
                  </div>
                  <div className="font-mono text-sm font-black text-white">
                    {formatCurrency(order.total)}
                  </div>
                </div>

                <div className="mt-2 text-white/75">
                  <span className="font-semibold text-white">{order.customer.name}</span> ·{" "}
                  {order.customer.phone} · {order.customer.address}
                </div>

                <ul className="mt-2 space-y-1 border-t border-white/10 pt-2 text-white/65">
                  {order.items.map((it) => (
                    <li key={it.itemId}>
                      {it.quantity}x {it.name} ({formatCurrency(it.lineTotal)})
                    </li>
                  ))}
                </ul>

                {transitions.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-2 border-t border-white/10 pt-3">
                    {transitions.map((nextStatus) => (
                      <button
                        key={nextStatus}
                        type="button"
                        disabled={busyOrderId === order.id}
                        onClick={() => void handleTransition(order.id, nextStatus)}
                        className="rounded-full border border-[#FFB800]/50 bg-[#FFB800]/10 px-3 py-1 text-[11px] font-bold uppercase text-[#FFB800] hover:bg-[#FFB800] hover:text-black disabled:opacity-50"
                      >
                        Mark {nextStatus.replace(/_/g, " ")}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </DashboardShell>
  );
}

export function DashboardMenuPage() {
  const { restaurantId, role } = useDashboardTenant();
  const isOwner = role === "restaurant_owner" || role === "platform_owner";

  const [categories, setCategories] = useState<MenuCategory[]>([]);
  const [items, setItems] = useState<MenuItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Owner category create form
  const [catName, setCatName] = useState("");
  // Owner item create form
  const [itemName, setItemName] = useState("");
  const [itemCategoryId, setItemCategoryId] = useState("");
  const [itemPrice, setItemPrice] = useState("10.00");
  const [itemDesc, setItemDesc] = useState("");
  const [itemFile, setItemFile] = useState<File | null>(null);
  const [creating, setCreating] = useState(false);

  const loadCatalog = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [catSnap, itemSnap] = await Promise.all([
        getDocs(query(collection(db, "restaurants", restaurantId, "menuCategories"), limit(50))),
        getDocs(query(collection(db, "restaurants", restaurantId, "menuItems"), limit(100))),
      ]);
      const loadedCats = catSnap.docs
        .map((d) => ({ ...(d.data() as MenuCategory), id: d.id }))
        .sort((a, b) => a.sortOrder - b.sortOrder);
      const loadedItems = itemSnap.docs
        .map((d) => ({ ...(d.data() as MenuItem), id: d.id }))
        .sort((a, b) => a.sortOrder - b.sortOrder);
      setCategories(loadedCats);
      setItems(loadedItems);
      if (loadedCats.length > 0) {
        setItemCategoryId((prev) => prev || loadedCats[0].id);
      }
    } catch (err) {
      setError(getSafeFirebaseErrorMessage(err, "Failed to load menu catalog."));
    } finally {
      setLoading(false);
    }
  }, [restaurantId]);

  useEffect(() => {
    void loadCatalog();
  }, [loadCatalog]);

  const handleToggleAvailability = async (item: MenuItem) => {
    setBusyId(item.id);
    setError(null);
    setNotice(null);
    try {
      // Strictly affects ['isAvailable', 'updatedAt'] so both staff and owner succeed under rules
      await updateDoc(doc(db, "restaurants", restaurantId, "menuItems", item.id), {
        isAvailable: !item.isAvailable,
        updatedAt: serverTimestamp(),
      });
      await loadCatalog();
    } catch (err) {
      setError(getSafeFirebaseErrorMessage(err, "Failed to update availability."));
    } finally {
      setBusyId(null);
    }
  };

  const handleCreateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isOwner) return;
    const trimmed = catName.trim();
    if (!trimmed) return;
    const id = trimmed
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)/g, "")
      .slice(0, 48);
    if (id.length < 2) {
      setError("Category name must produce a valid ID (at least 2 alphanumeric chars).");
      return;
    }

    setCreating(true);
    setError(null);
    setNotice(null);
    try {
      await setDoc(doc(db, "restaurants", restaurantId, "menuCategories", id), {
        id,
        restaurantId,
        name: trimmed,
        navLabel: trimmed.slice(0, 40),
        kicker: "Menu",
        title: trimmed,
        sortOrder: categories.length + 1,
        isActive: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setCatName("");
      setItemCategoryId(id);
      setNotice(`Category "${trimmed}" created.`);
      await loadCatalog();
    } catch (err) {
      setError(getSafeFirebaseErrorMessage(err, "Failed to create category."));
    } finally {
      setCreating(false);
    }
  };

  const handleCreateItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isOwner) return;
    setError(null);
    setNotice(null);

    const trimmedName = itemName.trim();
    const numericPrice = Number(itemPrice);
    if (trimmedName.length < 2 || !itemCategoryId) {
      setError("Item name and category are required.");
      return;
    }
    if (!Number.isFinite(numericPrice) || numericPrice < 0 || numericPrice > 10000) {
      setError("Enter a valid price between 0 and 10000.");
      return;
    }

    if (itemFile) {
      if (!ALLOWED_IMAGE_MIME.has(itemFile.type)) {
        setError("Only JPEG, PNG, WebP, or AVIF images are allowed.");
        return;
      }
      if (itemFile.size > MAX_IMAGE_BYTES) {
        setError("Menu image must be 5 MB or smaller.");
        return;
      }
    }

    setCreating(true);
    try {
      const itemRef = doc(collection(db, "restaurants", restaurantId, "menuItems"));
      let imageUrl = "";
      let imageStoragePath: string | undefined;

      if (itemFile) {
        const ext = itemFile.type.split("/")[1] === "jpeg" ? "jpg" : itemFile.type.split("/")[1];
        const fileName = `${itemRef.id}.${ext}`;
        imageStoragePath = `restaurants/${restaurantId}/menu/${fileName}`;
        const sRef = storageRef(storage, imageStoragePath);
        await uploadBytes(sRef, itemFile, { contentType: itemFile.type });
        imageUrl = await getDownloadURL(sRef);
      }

      await setDoc(itemRef, {
        id: itemRef.id,
        restaurantId,
        categoryId: itemCategoryId,
        name: trimmedName,
        tagline: "",
        description: itemDesc.trim().slice(0, 500),
        price: Math.round(numericPrice * 100) / 100,
        imageUrl,
        ...(imageStoragePath ? { imageStoragePath } : {}),
        isAvailable: true,
        isFeaturedInHero: false,
        isUpsell: false,
        sortOrder: items.length + 1,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      setItemName("");
      setItemDesc("");
      setItemFile(null);
      setNotice(`Menu item "${trimmedName}" created.`);
      await loadCatalog();
    } catch (err) {
      setError(getSafeFirebaseErrorMessage(err, "Failed to create menu item."));
    } finally {
      setCreating(false);
    }
  };

  const handleDeleteItem = async (itemId: string) => {
    if (!isOwner) return;
    setBusyId(itemId);
    setError(null);
    try {
      await deleteDoc(doc(db, "restaurants", restaurantId, "menuItems", itemId));
      await loadCatalog();
    } catch (err) {
      setError(getSafeFirebaseErrorMessage(err, "Failed to delete item."));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <DashboardShell
      title="Menu & Categories"
      description={
        isOwner
          ? "Owners can create categories, add items with Firebase Storage images, and toggle availability."
          : "Staff can toggle item availability in real time. Price, name, and catalog edits require Owner role."
      }
      activeSection="menu"
    >
      {error && (
        <div className="mb-4 rounded-xl border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-200">
          {error}
        </div>
      )}
      {notice && (
        <div className="mb-4 rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3 text-xs text-emerald-200">
          {notice}
        </div>
      )}

      {isOwner && (
        <div className="mb-6 grid gap-4 md:grid-cols-2">
          <form
            onSubmit={handleCreateCategory}
            className="space-y-3 rounded-2xl border border-white/10 bg-black/50 p-4"
          >
            <div className="text-xs font-black uppercase tracking-wider text-[#FFB800]">
              Add Category
            </div>
            <input
              type="text"
              required
              maxLength={80}
              value={catName}
              onChange={(e) => setCatName(e.target.value)}
              placeholder="e.g. Signature Burgers"
              className="w-full rounded-xl border border-white/10 bg-black/70 px-3 py-2 text-xs text-white outline-none focus:border-[#FFB800]"
            />
            <button
              type="submit"
              disabled={creating}
              className="rounded-full bg-[#FFB800] px-4 py-2 text-xs font-black uppercase text-black hover:bg-white disabled:opacity-50"
            >
              Create Category
            </button>
          </form>

          <form
            onSubmit={handleCreateItem}
            className="space-y-3 rounded-2xl border border-white/10 bg-black/50 p-4"
          >
            <div className="text-xs font-black uppercase tracking-wider text-[#FFB800]">
              Add Menu Item
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                required
                maxLength={100}
                value={itemName}
                onChange={(e) => setItemName(e.target.value)}
                placeholder="Item Name"
                className="rounded-xl border border-white/10 bg-black/70 px-3 py-2 text-xs text-white outline-none focus:border-[#FFB800]"
              />
              <input
                type="number"
                step="0.01"
                min="0"
                max="10000"
                required
                value={itemPrice}
                onChange={(e) => setItemPrice(e.target.value)}
                placeholder="Price"
                className="rounded-xl border border-white/10 bg-black/70 px-3 py-2 text-xs text-white outline-none focus:border-[#FFB800]"
              />
            </div>
            <select
              value={itemCategoryId}
              onChange={(e) => setItemCategoryId(e.target.value)}
              className="w-full rounded-xl border border-white/10 bg-black/70 px-3 py-2 text-xs text-white outline-none focus:border-[#FFB800]"
            >
              <option value="">Select Category</option>
              {categories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ))}
            </select>
            <input
              type="text"
              maxLength={500}
              value={itemDesc}
              onChange={(e) => setItemDesc(e.target.value)}
              placeholder="Description"
              className="w-full rounded-xl border border-white/10 bg-black/70 px-3 py-2 text-xs text-white outline-none focus:border-[#FFB800]"
            />
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp,image/avif"
              onChange={(e) => setItemFile(e.target.files?.[0] ?? null)}
              className="block w-full text-[11px] text-white/60 file:mr-3 file:rounded-full file:border-0 file:bg-white/10 file:px-3 file:py-1 file:text-xs file:font-semibold file:text-white"
            />
            <button
              type="submit"
              disabled={creating || categories.length === 0}
              className="rounded-full bg-[#FFB800] px-4 py-2 text-xs font-black uppercase text-black hover:bg-white disabled:opacity-50"
            >
              {creating ? "Saving…" : "Create Item"}
            </button>
          </form>
        </div>
      )}

      {loading ? (
        <p className="text-sm text-white/60">Loading menu items…</p>
      ) : items.length === 0 ? (
        <p className="text-sm text-white/60">No menu items yet for this restaurant.</p>
      ) : (
        <div className="space-y-2.5">
          {items.map((item) => (
            <div
              key={item.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-black/50 p-3.5 text-xs"
            >
              <div>
                <div className="font-bold text-white">
                  {item.name}{" "}
                  <span className="ml-2 font-mono text-[#FFB800]">
                    {formatCurrency(item.price)}
                  </span>
                </div>
                <div className="text-[11px] text-white/50">
                  Category: {item.categoryId} ·{" "}
                  {item.isAvailable ? "Available" : "Out of stock"}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={busyId === item.id}
                  onClick={() => void handleToggleAvailability(item)}
                  className={`rounded-full px-3 py-1.5 text-[11px] font-bold uppercase ${
                    item.isAvailable
                      ? "border border-emerald-500/40 bg-emerald-500/10 text-emerald-300"
                      : "border border-amber-500/40 bg-amber-500/10 text-amber-300"
                  } disabled:opacity-50`}
                >
                  {item.isAvailable ? "Set Unavailable" : "Set Available"}
                </button>
                {isOwner && (
                  <button
                    type="button"
                    disabled={busyId === item.id}
                    onClick={() => void handleDeleteItem(item.id)}
                    className="rounded-full border border-red-500/40 bg-red-500/10 px-3 py-1.5 text-[11px] font-bold uppercase text-red-300 hover:bg-red-500/20 disabled:opacity-50"
                  >
                    Delete
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </DashboardShell>
  );
}

export function DashboardSettingsPage() {
  const { restaurantId, role } = useDashboardTenant();
  const isOwner = role === "restaurant_owner" || role === "platform_owner";

  const [restaurant, setRestaurant] = useState<Restaurant | null>(null);
  const [members, setMembers] = useState<TenantMember[]>([]);
  const [invitations, setInvitations] = useState<TenantInvitation[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<TenantRole>("restaurant_staff");
  const [busy, setBusy] = useState(false);

  const loadSettingsAndTeam = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const restSnap = await getDoc(doc(db, "restaurants", restaurantId));
      if (restSnap.exists()) {
        setRestaurant(restSnap.data() as Restaurant);
      }
      if (isOwner) {
        const [mSnap, iSnap] = await Promise.all([
          getDocs(query(collection(db, "restaurants", restaurantId, "members"), limit(50))),
          getDocs(query(collection(db, "restaurants", restaurantId, "invitations"), limit(50))),
        ]);
        setMembers(mSnap.docs.map((d) => d.data() as TenantMember));
        setInvitations(
          iSnap.docs.map((d) => ({ ...(d.data() as TenantInvitation), id: d.id }))
        );
      }
    } catch (err) {
      setError(getSafeFirebaseErrorMessage(err, "Failed to load settings."));
    } finally {
      setLoading(false);
    }
  }, [restaurantId, isOwner]);

  useEffect(() => {
    void loadSettingsAndTeam();
  }, [loadSettingsAndTeam]);

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isOwner) return;
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      const res = await callInviteTenantMember({
        restaurantId,
        email: inviteEmail.trim().toLowerCase(),
        role: inviteRole,
      });
      setInviteEmail("");
      setNotice(
        `Invitation created (ID: ${res.data.inviteId}). Share Restaurant ID "${restaurantId}" and Invite ID "${res.data.inviteId}" with ${res.data.email}.`
      );
      await loadSettingsAndTeam();
    } catch (err) {
      setError(getSafeFirebaseErrorMessage(err, "Failed to send invitation."));
    } finally {
      setBusy(false);
    }
  };

  const handleToggleMemberRole = async (m: TenantMember) => {
    if (!isOwner) return;
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      const nextRole: TenantRole =
        m.role === "restaurant_owner" ? "restaurant_staff" : "restaurant_owner";
      await callUpdateTenantMemberRoleOrStatus({
        restaurantId,
        memberUid: m.uid,
        role: nextRole,
        status: m.status,
      });
      setNotice(`Updated ${m.email} role to ${nextRole}.`);
      await loadSettingsAndTeam();
    } catch (err) {
      setError(getSafeFirebaseErrorMessage(err, "Failed to update member."));
    } finally {
      setBusy(false);
    }
  };

  const handleRemoveMember = async (m: TenantMember) => {
    if (!isOwner) return;
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      await callRemoveTenantMember({ restaurantId, memberUid: m.uid });
      setNotice(`Removed ${m.email} from team.`);
      await loadSettingsAndTeam();
    } catch (err) {
      setError(getSafeFirebaseErrorMessage(err, "Failed to remove member."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <DashboardShell
      title="Settings & Team"
      description="Restaurant configuration and server-enforced team access with transactional last-owner protection."
      activeSection="settings"
    >
      {!getAppCheckStatus().configured && (
        <div
          role="alert"
          className="mb-4 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-200"
        >
          {getAppCheckStatus().error}
        </div>
      )}
      {error && (
        <div className="mb-4 rounded-xl border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-200">
          {error}
        </div>
      )}
      {notice && (
        <div className="mb-4 rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3 text-xs text-emerald-200">
          {notice}
        </div>
      )}

      {loading ? (
        <p className="text-sm text-white/60">Loading configuration…</p>
      ) : (
        <div className="space-y-6">
          {restaurant && (
            <div className="rounded-2xl border border-white/10 bg-black/50 p-4 text-xs text-white/75">
              <div className="mb-2 font-black uppercase tracking-wider text-[#FFB800]">
                Storefront Configuration
              </div>
              <div>Name: {restaurant.name}</div>
              <div>Slug: /r/{restaurant.slug}</div>
              <div>
                WhatsApp Ordering:{" "}
                {restaurant.ordering?.whatsappEnabled
                  ? `Enabled (${restaurant.ordering.whatsappNumber})`
                  : "Disabled"}
              </div>
              <div>
                Delivery Fee: {formatCurrency(restaurant.deliveryConfig?.fee ?? 0)} (Free over{" "}
                {formatCurrency(restaurant.deliveryConfig?.freeThreshold ?? 0)})
              </div>
            </div>
          )}

          {isOwner ? (
            <div className="grid gap-6 md:grid-cols-2">
              <form
                onSubmit={handleInvite}
                className="space-y-3 rounded-2xl border border-white/10 bg-black/50 p-4"
              >
                <div className="text-xs font-black uppercase tracking-wider text-[#FFB800]">
                  Invite Team Member
                </div>
                <input
                  type="email"
                  required
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  placeholder="teammate@example.com"
                  className="w-full rounded-xl border border-white/10 bg-black/70 px-3 py-2 text-xs text-white outline-none focus:border-[#FFB800]"
                />
                <select
                  value={inviteRole}
                  onChange={(e) => setInviteRole(e.target.value as TenantRole)}
                  className="w-full rounded-xl border border-white/10 bg-black/70 px-3 py-2 text-xs text-white outline-none focus:border-[#FFB800]"
                >
                  <option value="restaurant_staff">restaurant_staff</option>
                  <option value="restaurant_owner">restaurant_owner</option>
                </select>
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded-full bg-[#FFB800] px-4 py-2 text-xs font-black uppercase text-black hover:bg-white disabled:opacity-50"
                >
                  {busy ? "Sending…" : "Send Invitation"}
                </button>

                {invitations.length > 0 && (
                  <div className="mt-4 border-t border-white/10 pt-3">
                    <div className="text-[11px] font-bold uppercase text-white/60">
                      Recent Invitations
                    </div>
                    <ul className="mt-2 space-y-1.5 text-[11px] text-white/70">
                      {invitations.map((inv) => (
                        <li key={inv.id} className="truncate">
                          {inv.email} · {inv.role} · {inv.status} (ID: {inv.id})
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </form>

              <div className="rounded-2xl border border-white/10 bg-black/50 p-4">
                <div className="text-xs font-black uppercase tracking-wider text-[#FFB800]">
                  Active &amp; Disabled Members ({members.length})
                </div>
                <ul className="mt-3 space-y-2.5">
                  {members.map((m) => (
                    <li
                      key={m.uid}
                      className="rounded-xl border border-white/10 bg-zinc-950 p-3 text-xs"
                    >
                      <div className="font-bold text-white">{m.email}</div>
                      <div className="text-[11px] text-white/50">
                        Role: {m.role} · Status: {m.status}
                      </div>
                      <div className="mt-2 flex flex-wrap gap-2">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleToggleMemberRole(m)}
                          className="rounded-full border border-white/15 px-2.5 py-1 text-[10px] font-bold uppercase text-white/80 hover:border-[#FFB800]"
                        >
                          Switch Role
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleRemoveMember(m)}
                          className="rounded-full border border-red-500/40 bg-red-500/10 px-2.5 py-1 text-[10px] font-bold uppercase text-red-300"
                        >
                          Remove
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          ) : (
            <p className="text-xs text-white/60">
              Team membership and invitation management is restricted to <code>restaurant_owner</code>.
            </p>
          )}
        </div>
      )}
    </DashboardShell>
  );
}
