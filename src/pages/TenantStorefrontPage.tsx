import { useMemo } from "react";
import { Link, useParams } from "react-router-dom";
import { TenantProvider } from "../context/TenantContext";
import { useTenant } from "../hooks/useTenant";
import { StorefrontView } from "../App";

function TenantStorefrontContent() {
  const { status, storefront, categories, items, source, error, slug, reload } =
    useTenant();

  const snapshot = useMemo(
    () => (storefront ? { storefront, categories, items } : undefined),
    [storefront, categories, items]
  );

  if (status === "idle" || status === "loading") {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-black px-6 text-white antialiased">
        <div className="h-10 w-10 animate-spin rounded-full border-2 border-[#FFB800]/30 border-t-[#FFB800]" />
        <p className="mt-4 text-xs font-bold uppercase tracking-[0.25em] text-[#FFB800]">
          Loading Restaurant…
        </p>
      </div>
    );
  }

  if (status === "not_found" || status === "error" || !storefront || !source || !snapshot) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-black px-6 py-16 text-white antialiased">
        <div className="w-full max-w-lg rounded-3xl border border-[#FFB800]/30 bg-zinc-950 p-8 text-center shadow-2xl">
          <div className="inline-flex rounded-full border border-[#FFB800]/40 bg-[#FFB800]/10 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.2em] text-[#FFB800]">
            {status === "error" ? "Tenant Load Error" : "Restaurant Not Found"}
          </div>
          <h1 className="mt-4 text-2xl font-black uppercase tracking-wide text-white">
            {status === "error" ? "Unable to Load Storefront" : "Storefront Not Found"}
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-white/70">
            {error || `No restaurant storefront matches "${slug}".`}
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <Link
              to="/"
              className="rounded-full bg-[#FFB800] px-5 py-2.5 text-xs font-black uppercase tracking-wider text-black transition hover:bg-white"
            >
              Open Default Demo Storefront
            </Link>
            {status === "error" && (
              <button
                type="button"
                onClick={reload}
                className="rounded-full border border-white/15 bg-white/5 px-5 py-2.5 text-xs font-bold uppercase tracking-wider text-white/80 hover:border-white/30 hover:text-white"
              >
                Retry
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  return <StorefrontView snapshot={snapshot} source={source} />;
}

export function TenantStorefrontPage() {
  const { restaurantSlug } = useParams<{ restaurantSlug: string }>();

  return (
    <TenantProvider slug={restaurantSlug}>
      <TenantStorefrontContent />
    </TenantProvider>
  );
}
