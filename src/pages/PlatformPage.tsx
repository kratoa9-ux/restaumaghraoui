import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  collection,
  getDocs,
  limit,
  orderBy,
  query,
} from "firebase/firestore";
import { useAuth } from "../hooks/useAuth";
import {
  OperationType,
  callCreateRestaurantTenant,
  callSetRestaurantStatus,
  db,
  getAppCheckStatus,
  getSafeFirebaseErrorMessage,
  handleFirestoreError,
} from "../lib/firebase/client";
import {
  isValidRestaurantSlug,
  normalizeRestaurantSlug,
} from "../lib/tenant/tenantRepository";

type PlatformRestaurantRow = {
  id: string;
  slug: string;
  name: string;
  isPublished: boolean;
  status: "active" | "suspended";
};

export function PlatformPage() {
  const { session } = useAuth();
  const [restaurants, setRestaurants] = useState<PlatformRestaurantRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusBusyId, setStatusBusyId] = useState<string | null>(null);

  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [ownerEmail, setOwnerEmail] = useState(session.user?.email ?? "");
  const [whatsappNumber, setWhatsappNumber] = useState("");
  const [saving, setSaving] = useState(false);
  const [formNotice, setFormNotice] = useState<string | null>(null);

  const loadRestaurants = useCallback(async () => {
    setLoading(true);
    setError(null);
    const path = "restaurants";
    try {
      const q = query(
        collection(db, path),
        orderBy("createdAt", "desc"),
        limit(25)
      );
      const snap = await getDocs(q);
      const rows: PlatformRestaurantRow[] = snap.docs.map((d) => {
        const data = d.data() as Partial<PlatformRestaurantRow>;
        return {
          id: d.id,
          slug: data.slug ?? d.id,
          name: data.name ?? "Unnamed Restaurant",
          isPublished: Boolean(data.isPublished),
          status: data.status === "suspended" ? "suspended" : "active",
        };
      });
      setRestaurants(rows);
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.LIST, path);
      } catch (wrapped) {
        setError(getSafeFirebaseErrorMessage(wrapped, "Failed to load restaurants."));
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadRestaurants();
  }, [loadRestaurants]);

  const handleCreateRestaurant = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormNotice(null);
    setError(null);

    const normalizedSlug = normalizeRestaurantSlug(slug);
    const trimmedName = name.trim();
    const trimmedOwnerEmail = ownerEmail.trim().toLowerCase();
    const trimmedWa = whatsappNumber.trim();

    if (trimmedName.length < 2 || trimmedName.length > 120) {
      setError("Restaurant name must be between 2 and 120 characters.");
      return;
    }
    if (!isValidRestaurantSlug(normalizedSlug)) {
      setError("Slug must be 2–64 lowercase alphanumeric characters or hyphens.");
      return;
    }
    if (!trimmedOwnerEmail || !trimmedOwnerEmail.includes("@")) {
      setError("A valid verified owner email is required.");
      return;
    }
    if (trimmedWa.length > 0 && !/^[1-9][0-9]{7,14}$/.test(trimmedWa)) {
      setError("WhatsApp number must be digits only in international format (or blank).");
      return;
    }

    setSaving(true);
    try {
      const response = await callCreateRestaurantTenant({
        slug: normalizedSlug,
        name: trimmedName,
        ownerEmail: trimmedOwnerEmail,
        whatsappNumber: trimmedWa,
      });

      setName("");
      setSlug("");
      setWhatsappNumber("");
      setFormNotice(
        `Created published storefront /r/${response.data.slug} via trusted Cloud Function.`
      );
      await loadRestaurants();
    } catch (err) {
      setError(
        getSafeFirebaseErrorMessage(err, "Failed to create restaurant via Cloud Function.")
      );
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStatus = async (row: PlatformRestaurantRow) => {
    setError(null);
    setFormNotice(null);
    setStatusBusyId(row.id);
    const nextStatus = row.status === "active" ? "suspended" : "active";
    try {
      await callSetRestaurantStatus({
        restaurantId: row.id,
        status: nextStatus,
      });
      setFormNotice(`Updated ${row.name} status to "${nextStatus}".`);
      await loadRestaurants();
    } catch (err) {
      setError(
        getSafeFirebaseErrorMessage(err, "Failed to update restaurant status.")
      );
    } finally {
      setStatusBusyId(null);
    }
  };

  const handleTogglePublish = async (row: PlatformRestaurantRow) => {
    setError(null);
    setFormNotice(null);
    setStatusBusyId(row.id);
    try {
      await callSetRestaurantStatus({
        restaurantId: row.id,
        isPublished: !row.isPublished,
      });
      setFormNotice(
        `${row.name} is now ${!row.isPublished ? "published" : "unpublished"}.`
      );
      await loadRestaurants();
    } catch (err) {
      setError(
        getSafeFirebaseErrorMessage(err, "Failed to update publishing visibility.")
      );
    } finally {
      setStatusBusyId(null);
    }
  };

  return (
    <div className="min-h-screen bg-black px-6 py-10 text-white antialiased">
      <div className="mx-auto max-w-5xl space-y-6">
        <div className="rounded-3xl border border-[#FFB800]/30 bg-zinc-950 p-8">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#FFB800]">
                Platform Administration
              </div>
              <h1 className="mt-2 text-2xl font-black uppercase tracking-wide">
                Platform Owner Console
              </h1>
            </div>
            <Link
              to="/"
              className="rounded-full bg-[#FFB800] px-5 py-2.5 text-xs font-black uppercase tracking-wider text-black hover:bg-white"
            >
              Return to Storefront
            </Link>
          </div>
        </div>

        <div className="grid gap-6 md:grid-cols-2">
          <form
            onSubmit={handleCreateRestaurant}
            className="space-y-4 rounded-3xl border border-white/10 bg-zinc-950 p-6"
          >
            <h2 className="text-sm font-black uppercase tracking-wider text-[#FFB800]">
              Register Restaurant Tenant
            </h2>
            {!getAppCheckStatus().configured && (
              <div
                role="alert"
                className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-200"
              >
                {getAppCheckStatus().error}
              </div>
            )}
            {error && (
              <div className="rounded-xl border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-200">
                {error}
              </div>
            )}
            {formNotice && (
              <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3 text-xs text-emerald-200">
                {formNotice}
              </div>
            )}
            <div>
              <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-white/60">
                Restaurant Name
              </label>
              <input
                type="text"
                required
                maxLength={120}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Maghraoui Tunis"
                className="w-full rounded-xl border border-white/10 bg-black/60 px-4 py-2.5 text-xs text-white outline-none focus:border-[#FFB800]"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-white/60">
                URL Slug
              </label>
              <input
                type="text"
                required
                maxLength={64}
                value={slug}
                onChange={(e) => setSlug(e.target.value)}
                placeholder="maghraoui-tunis"
                className="w-full rounded-xl border border-white/10 bg-black/60 px-4 py-2.5 text-xs text-white outline-none focus:border-[#FFB800]"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-white/60">
                Initial Verified Owner Email
              </label>
              <input
                type="email"
                required
                maxLength={254}
                value={ownerEmail}
                onChange={(e) => setOwnerEmail(e.target.value)}
                placeholder="owner@restaurant.com"
                className="w-full rounded-xl border border-white/10 bg-black/60 px-4 py-2.5 text-xs text-white outline-none focus:border-[#FFB800]"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-white/60">
                WhatsApp Number (Optional, digits only)
              </label>
              <input
                type="text"
                maxLength={20}
                value={whatsappNumber}
                onChange={(e) => setWhatsappNumber(e.target.value)}
                placeholder="21622123456"
                className="w-full rounded-xl border border-white/10 bg-black/60 px-4 py-2.5 text-xs text-white outline-none focus:border-[#FFB800]"
              />
            </div>
            <button
              type="submit"
              disabled={saving}
              className="w-full rounded-full bg-[#FFB800] py-3 text-xs font-black uppercase tracking-wider text-black transition hover:bg-white disabled:opacity-60"
            >
              {saving ? "Provisioning Tenant…" : "Create Restaurant"}
            </button>
          </form>

          <div className="rounded-3xl border border-white/10 bg-zinc-950 p-6">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-black uppercase tracking-wider text-[#FFB800]">
                Firestore Restaurants
              </h2>
              <button
                type="button"
                onClick={() => void loadRestaurants()}
                className="text-xs font-semibold text-white/60 hover:text-white"
              >
                Refresh
              </button>
            </div>
            {loading ? (
              <p className="mt-4 text-xs text-white/50">Loading…</p>
            ) : restaurants.length === 0 ? (
              <p className="mt-4 text-xs leading-relaxed text-white/55">
                No restaurants saved in Firestore yet. Create one on the left via Cloud Functions to publish a live `/r/:slug` storefront.
              </p>
            ) : (
              <ul className="mt-4 space-y-2.5">
                {restaurants.map((r) => (
                  <li
                    key={r.id}
                    className="space-y-2 rounded-2xl border border-white/10 bg-black/50 p-3 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <div className="font-bold text-white">{r.name}</div>
                        <div className="text-[11px] text-white/50">
                          /r/{r.slug} · {r.status} · {r.isPublished ? "published" : "hidden"}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <Link
                          to={`/dashboard?tenant=${encodeURIComponent(r.id)}`}
                          className="rounded-full border border-white/20 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-white/80 hover:border-[#FFB800] hover:text-[#FFB800]"
                        >
                          Manage
                        </Link>
                        <Link
                          to={`/r/${r.slug}`}
                          className="rounded-full border border-[#FFB800]/40 bg-[#FFB800]/10 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-[#FFB800] hover:bg-[#FFB800] hover:text-black"
                        >
                          Open
                        </Link>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2 border-t border-white/10 pt-2">
                      <button
                        type="button"
                        disabled={statusBusyId === r.id}
                        onClick={() => void handleToggleStatus(r)}
                        className={`rounded-full px-2.5 py-1 text-[10px] font-bold uppercase ${
                          r.status === "active"
                            ? "border border-red-500/40 bg-red-500/10 text-red-300 hover:bg-red-500/20"
                            : "border border-emerald-500/40 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20"
                        } disabled:opacity-50`}
                      >
                        {r.status === "active" ? "Suspend" : "Reactivate"}
                      </button>
                      <button
                        type="button"
                        disabled={statusBusyId === r.id}
                        onClick={() => void handleTogglePublish(r)}
                        className="rounded-full border border-white/15 bg-white/5 px-2.5 py-1 text-[10px] font-bold uppercase text-white/75 hover:border-white/30 disabled:opacity-50"
                      >
                        {r.isPublished ? "Unpublish" : "Publish"}
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
