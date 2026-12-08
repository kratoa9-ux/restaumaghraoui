import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  AnimatePresence,
  animate,
  motion,
  useInView,
  useMotionValue,
  useSpring,
  useTransform,
} from "framer-motion";
import { friesImg } from "../data";
import type { Cutout } from "../lib/cutout";
import { BETA_AUTH_STATUS, BETA_CONTACT_STATUS, DEMO_SITE_STATUS } from "../lib/beta";
import { formatCurrency } from "../lib/order";
import type { User } from "../types";
import type {
  MenuCategory,
  MenuItem,
  PublicStorefront,
  RestaurantAboutConfig,
  RestaurantLocation,
} from "../types/tenant";
import logo from "../assets/images/logo.png";

const AMBER = "#FFB800";

export function scrollToId(id: string) {
  document.getElementById(id)?.scrollIntoView({ behavior: "smooth" });
}

/* ------------------------------ NAVBAR ------------------------------ */
export function Navbar({
  storefront,
  categories,
  hasLocations,
  hasAbout,
  hasDashboardAccess,
  cartCount,
  onOpenCart,
  user,
  onAuth,
  onLogout,
}: {
  storefront: PublicStorefront;
  categories: MenuCategory[];
  hasLocations: boolean;
  hasAbout: boolean;
  hasDashboardAccess?: boolean;
  cartCount: number;
  onOpenCart: () => void;
  user: User | null;
  onAuth: (m: "login" | "signup") => void;
  onLogout: () => void;
}) {
  const [solid, setSolid] = useState(false);
  const [open, setOpen] = useState(false);
  const [current, setCurrent] = useState("home");

  const navLinks = useMemo(() => {
    const result: [string, string][] = [["Home", "home"]];
    if (categories.length > 0) {
      for (const cat of categories.slice(0, 3)) {
        result.push([cat.navLabel || cat.name, `cat-${cat.id}`]);
      }
    } else {
      result.push(["Menu", "food"]);
    }
    if (hasLocations) result.push(["Locations", "map"]);
    if (hasAbout) result.push(["About", "about"]);
    result.push(["Contact", "contact"]);
    return result;
  }, [categories, hasLocations, hasAbout]);

  useEffect(() => {
    const on = () => {
      setSolid(window.scrollY > 40);
      let c = "home";
      for (const [, id] of navLinks) {
        const el = document.getElementById(id);
        if (el && el.getBoundingClientRect().top < window.innerHeight * 0.4) c = id;
      }
      setCurrent(c);
    };
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, [navLinks]);

  const brandParts = storefront.name.trim().split(/\s+/);
  const brandPrimary = brandParts[0] || storefront.name;
  const brandSecondary = brandParts.slice(1).join(" ");
  const logoSrc = storefront.branding.logoUrl || logo;

  return (
    <motion.header
      initial={{ y: -80, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={{ delay: 0.6, duration: 0.8, ease: [0.16, 1, 0.3, 1] }}
      className={`fixed inset-x-0 top-0 z-50 transition-colors duration-500 ${
        solid || open ? "bg-black/85 backdrop-blur-md" : "bg-transparent"
      }`}
    >
      {/* Public Demo Notice Bar (strictly shown for Demo storefronts only) */}
      {storefront.isDemo && (
        <div
          role="note"
          aria-label="Demo site notice"
          className="border-b border-[#FFB800]/30 bg-zinc-950/95 px-3 py-1.5 text-center backdrop-blur-md"
        >
          <div className="mx-auto flex max-w-[1500px] flex-wrap items-center justify-center gap-x-2 gap-y-0.5 text-[10px] leading-snug text-white/85 sm:text-xs">
            <span className="rounded border border-[#FFB800]/50 bg-[#FFB800]/15 px-1.5 py-0.5 text-[9px] font-black uppercase tracking-widest text-[#FFB800]">
              {DEMO_SITE_STATUS.badge}
            </span>
            <span>{DEMO_SITE_STATUS.bannerMessage}</span>
          </div>
        </div>
      )}

      <div className="mx-auto flex max-w-[1500px] items-center justify-between px-5 py-3 md:px-8">
        <button onClick={() => scrollToId("home")} className="group flex items-center gap-2.5">
          {storefront.branding.logoUrl || storefront.isDemo ? (
            <motion.img
              src={logoSrc}
              alt={storefront.name}
              className="h-11 w-11 rounded-full object-cover shadow-[0_0_15px_rgba(255,184,0,0.25)]"
              whileHover={{ rotate: 360 }}
              transition={{ duration: 0.8 }}
            />
          ) : (
            <div className="flex h-11 w-11 items-center justify-center rounded-full border border-[#FFB800]/40 bg-[#FFB800]/15 text-sm font-black uppercase text-[#FFB800]">
              {brandPrimary.charAt(0)}
            </div>
          )}
          <div className="flex flex-col text-left">
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-black uppercase tracking-wider text-white transition-colors group-hover:text-[#FFB800]">
                {brandPrimary}
              </span>
              {storefront.isDemo && (
                <span className="rounded border border-[#FFB800]/40 bg-[#FFB800]/10 px-1.5 py-0.5 text-[8px] font-bold uppercase tracking-widest text-[#FFB800]">
                  {BETA_AUTH_STATUS.badge}
                </span>
              )}
            </div>
            {brandSecondary && (
              <span className="-mt-0.5 text-[9px] font-semibold uppercase tracking-[0.22em] text-[#FFB800]">
                {brandSecondary}
              </span>
            )}
          </div>
        </button>

        <nav className="hidden items-center gap-5 text-[13px] text-white md:flex lg:gap-9">
          {navLinks.map(([label, id]) => (
            <button
              key={id}
              onClick={() => scrollToId(id)}
              className="relative whitespace-nowrap py-1 transition-colors hover:text-[#FFB800]"
            >
              {label}
              {current === id && (
                <motion.span
                  layoutId="nav-underline"
                  className="absolute inset-x-0 -bottom-0.5 h-[2px] rounded bg-[#FFB800]"
                />
              )}
            </button>
          ))}
        </nav>

        <div className="flex items-center gap-2.5 text-[13px] md:gap-4">
          {hasDashboardAccess && (
            <Link
              to={storefront.isDemo ? "/dashboard" : `/r/${storefront.slug}/dashboard`}
              className="hidden rounded-full border border-[#FFB800]/40 bg-[#FFB800]/10 px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider text-[#FFB800] transition hover:bg-[#FFB800] hover:text-black sm:inline-flex"
            >
              Dashboard
            </Link>
          )}

          {/* Cart button */}
          <button
            onClick={onOpenCart}
            className="relative flex h-10 w-10 items-center justify-center rounded-full border border-white/10 bg-white/5 text-white transition hover:border-[#FFB800] hover:bg-[#FFB800]/10 hover:text-[#FFB800]"
            aria-label="Open Cart"
            title="Open Cart"
          >
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8">
              <path d="M3 4h2l2.5 11h10L20 7H6.500" strokeLinecap="round" strokeLinejoin="round" />
              <circle cx="9" cy="19" r="1.4" />
              <circle cx="17" cy="19" r="1.4" />
            </svg>
            <AnimatePresence>
              {cartCount > 0 && (
                <motion.span
                  key={cartCount}
                  initial={{ scale: 0 }}
                  animate={{ scale: 1 }}
                  exit={{ scale: 0 }}
                  className="absolute -right-1.5 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#e63946] px-1 text-[10px] font-bold text-white shadow-md"
                >
                  {cartCount}
                </motion.span>
              )}
            </AnimatePresence>
          </button>

          {/* User state / Auth buttons */}
          {user ? (
            <div className="flex items-center gap-2">
              <div className="hidden items-center gap-2 rounded-full border border-[#FFB800]/40 bg-[#FFB800]/10 px-3 py-1 sm:flex">
                <div className="flex h-6 w-6 items-center justify-center rounded-full bg-[#FFB800] text-xs font-bold text-black">
                  {user.name.charAt(0).toUpperCase()}
                </div>
                <span className="text-xs font-medium text-white">{user.name.split(" ")[0]}</span>
              </div>
              <motion.button
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
                onClick={onLogout}
                className="whitespace-nowrap rounded-full border border-white/20 bg-white/5 px-3 py-1.5 text-xs text-white/70 transition hover:border-red-500 hover:bg-red-500/20 hover:text-white"
                title="Log Out"
              >
                Log Out
              </motion.button>
            </div>
          ) : storefront.isDemo ? (
            <div className="flex items-center gap-2">
              <button
                onClick={() => onAuth("signup")}
                className="hidden whitespace-nowrap px-2 py-1 text-xs font-semibold text-white transition hover:text-[#FFB800] sm:block"
              >
                Sign Up
              </button>
              <motion.button
                onClick={() => onAuth("login")}
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
                className="whitespace-nowrap rounded-full bg-[#d6303f] px-4 py-1.5 text-xs font-bold text-white shadow hover:bg-[#e63946]"
              >
                Log In
              </motion.button>
            </div>
          ) : (
            <Link
              to="/login"
              className="whitespace-nowrap rounded-full border border-white/15 bg-white/5 px-4 py-1.5 text-xs font-bold text-white transition hover:border-[#FFB800] hover:text-[#FFB800]"
            >
              Staff Login
            </Link>
          )}

          {/* Mobile hamburger */}
          <button
            className="flex h-10 w-10 items-center justify-center rounded-full text-white md:hidden"
            onClick={() => setOpen((o) => !o)}
            aria-label="Menu"
          >
            <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2">
              <path d={open ? "M6 6l12 12M18 6L6 18" : "M4 7h16M4 12h16M4 17h16"} strokeLinecap="round" />
            </svg>
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="overflow-hidden border-b border-white/10 bg-zinc-950/95 md:hidden"
          >
            <div className="flex flex-col gap-1 px-5 pb-5 pt-2">
              {navLinks.map(([label, id]) => (
                <button
                  key={id}
                  onClick={() => {
                    setOpen(false);
                    scrollToId(id);
                  }}
                  className="py-2.5 text-left text-sm font-semibold text-white/80 hover:text-[#FFB800]"
                >
                  {label}
                </button>
              ))}
              {hasDashboardAccess && (
                <Link
                  to={storefront.isDemo ? "/dashboard" : `/r/${storefront.slug}/dashboard`}
                  onClick={() => setOpen(false)}
                  className="py-2.5 text-left text-sm font-bold text-[#FFB800]"
                >
                  Open Restaurant Dashboard
                </Link>
              )}

              <div className="mt-2 border-t border-white/10 pt-3">
                {user ? (
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <div className="flex h-7 w-7 items-center justify-center rounded-full bg-[#FFB800] text-xs font-bold text-black">
                        {user.name.charAt(0).toUpperCase()}
                      </div>
                      <span className="text-xs font-semibold text-white">{user.name}</span>
                    </div>
                    <button
                      onClick={() => {
                        setOpen(false);
                        onLogout();
                      }}
                      className="text-xs text-red-400 underline"
                    >
                      Log Out
                    </button>
                  </div>
                ) : storefront.isDemo ? (
                  <div className="flex gap-2">
                    <button
                      onClick={() => {
                        setOpen(false);
                        onAuth("signup");
                      }}
                      className="flex-1 rounded-xl border border-white/20 py-2 text-center text-xs font-semibold text-white"
                    >
                      Sign Up
                    </button>
                    <button
                      onClick={() => {
                        setOpen(false);
                        onAuth("login");
                      }}
                      className="flex-1 rounded-xl bg-[#d6303f] py-2 text-center text-xs font-bold text-white"
                    >
                      Log In
                    </button>
                  </div>
                ) : (
                  <Link
                    to="/login"
                    onClick={() => setOpen(false)}
                    className="block w-full rounded-xl bg-[#FFB800] py-2 text-center text-xs font-bold text-black"
                  >
                    Staff Login
                  </Link>
                )}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.header>
  );
}

/* ------------------------------ HELPERS ------------------------------ */
function Reveal({
  children,
  delay = 0,
  className = "",
}: {
  children: React.ReactNode;
  delay?: number;
  className?: string;
}) {
  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y: 50 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-80px" }}
      transition={{ duration: 0.8, delay, ease: [0.16, 1, 0.3, 1] }}
    >
      {children}
    </motion.div>
  );
}

function SectionTitle({ kicker, title }: { kicker: string; title: string }) {
  return (
    <Reveal className="mb-12 text-center">
      <div className="mb-2 text-xs font-semibold uppercase tracking-[0.35em] text-[#FFB800]">{kicker}</div>
      <h2 className="text-5xl font-black uppercase tracking-tight text-white md:text-7xl">{title}</h2>
    </Reveal>
  );
}

/* ------------------------------ MENU ------------------------------ */
function TiltMenuCard({
  item,
  index,
  currencySymbol,
  cutUrl,
  onAdd,
}: {
  item: MenuItem;
  index: number;
  currencySymbol: string;
  cutUrl?: string;
  onAdd: (item: MenuItem, resolvedImage: string) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const px = useMotionValue(0);
  const py = useMotionValue(0);
  const sx = useSpring(px, { stiffness: 150, damping: 15 });
  const sy = useSpring(py, { stiffness: 150, damping: 15 });
  const rx = useTransform(sy, [-0.5, 0.5], [14, -14]);
  const ry = useTransform(sx, [-0.5, 0.5], [-14, 14]);
  const imgX = useTransform(sx, [-0.5, 0.5], [-14, 14]);
  const imgY = useTransform(sy, [-0.5, 0.5], [-10, 10]);
  const [added, setAdded] = useState(false);

  const imgSrc = cutUrl || item.imageUrl || friesImg;

  return (
    <motion.div
      initial={{ opacity: 0, y: 80, rotateX: -20 }}
      whileInView={{ opacity: 1, y: 0, rotateX: 0 }}
      viewport={{ once: true, margin: "-60px" }}
      transition={{ duration: 0.8, delay: (index % 3) * 0.12, ease: [0.16, 1, 0.3, 1] }}
      style={{ perspective: 1000 }}
    >
      <motion.div
        ref={ref}
        onPointerMove={(e) => {
          const r = ref.current!.getBoundingClientRect();
          px.set((e.clientX - r.left) / r.width - 0.5);
          py.set((e.clientY - r.top) / r.height - 0.5);
        }}
        onPointerLeave={() => {
          px.set(0);
          py.set(0);
        }}
        style={{ rotateX: rx, rotateY: ry, transformStyle: "preserve-3d" }}
        className="group relative overflow-hidden rounded-3xl border border-white/10 bg-gradient-to-b from-zinc-900 to-black p-6"
      >
        <div
          className="absolute left-1/2 top-16 h-48 w-48 -translate-x-1/2 rounded-full opacity-30 blur-3xl transition-opacity group-hover:opacity-60"
          style={{ background: item.glow || "#FFB800" }}
        />
        <div className="relative flex items-center justify-between" style={{ transform: "translateZ(30px)" }}>
          {item.tag ? (
            <span className="rounded-full border border-[#FFB800]/50 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.2em] text-[#FFB800]">
              {item.tag}
            </span>
          ) : (
            <span />
          )}
          {typeof item.kcal === "number" ? (
            <span className="text-xs text-white/50">{item.kcal} kcal</span>
          ) : item.volume ? (
            <span className="text-xs text-white/50">{item.volume}</span>
          ) : null}
        </div>
        <motion.div
          className="relative mx-auto my-5 flex h-52 items-center justify-center"
          style={{ x: imgX, y: imgY, transform: "translateZ(90px)" }}
        >
          <img
            src={imgSrc}
            alt={item.name}
            className="max-h-full max-w-full rounded-xl object-contain transition-transform duration-500 group-hover:scale-110"
            style={{ filter: "drop-shadow(0 25px 25px rgba(0,0,0,0.8))" }}
          />
        </motion.div>
        <div className="relative" style={{ transform: "translateZ(50px)" }}>
          <h3 className="text-xl font-extrabold uppercase text-white">{item.name}</h3>
          <p className="mt-1 min-h-[60px] text-sm leading-relaxed text-white/55">
            {item.description}
          </p>
          <div className="mt-4 flex items-center justify-between">
            <span className="text-2xl font-black text-[#FFB800]">
              {formatCurrency(item.price, currencySymbol)}
            </span>
            <motion.button
              whileTap={{ scale: 0.9 }}
              whileHover={{ scale: 1.06 }}
              onClick={() => {
                onAdd(item, imgSrc);
                setAdded(true);
                setTimeout(() => setAdded(false), 1200);
              }}
              className={`rounded-full px-5 py-2 text-sm font-semibold transition-colors ${
                added ? "bg-emerald-500 text-black" : "bg-[#FFB800] text-black hover:bg-white"
              }`}
            >
              {added ? "Added ✓" : "Add to cart"}
            </motion.button>
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
}

function SecondaryMenuCard({
  item,
  index,
  currencySymbol,
  isDrinkCategory,
  onAdd,
}: {
  item: MenuItem;
  index: number;
  currencySymbol: string;
  isDrinkCategory: boolean;
  onAdd: () => void;
}) {
  const [added, setAdded] = useState(false);
  return (
    <Reveal delay={index * 0.08}>
      <motion.div
        whileHover={{ y: -8 }}
        className="group relative flex h-full flex-col justify-between overflow-hidden rounded-3xl border border-white/10 bg-gradient-to-b from-zinc-900 to-black p-6 transition-colors hover:border-[#FFB800]/50"
      >
        <div
          className="pointer-events-none absolute -top-12 left-1/2 h-36 w-36 -translate-x-1/2 rounded-full opacity-20 blur-2xl transition-opacity group-hover:opacity-50"
          style={{ background: item.glow || "#FFB800" }}
        />

        <div>
          <div className="relative flex items-center justify-between">
            {item.tag ? (
              <span
                className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                  isDrinkCategory
                    ? "border border-cyan-400/40 bg-cyan-400/10 text-cyan-300"
                    : "border border-[#FFB800]/50 bg-[#FFB800]/10 text-[#FFB800]"
                }`}
              >
                {item.tag}
              </span>
            ) : (
              <span />
            )}
            {item.volume ? (
              <span className="font-mono text-[11px] text-white/50">{item.volume}</span>
            ) : typeof item.kcal === "number" ? (
              <span className="font-mono text-[11px] text-white/50">{item.kcal} kcal</span>
            ) : null}
          </div>

          <div className="relative my-5 flex h-44 items-center justify-center">
            <motion.img
              src={item.imageUrl || friesImg}
              alt={item.name}
              animate={{ y: [0, -6, 0] }}
              transition={{ repeat: Infinity, duration: 3 + index, ease: "easeInOut" }}
              className="max-h-full max-w-full rounded-xl object-contain drop-shadow-[0_12px_18px_rgba(0,0,0,0.8)] transition-transform duration-300 group-hover:scale-110"
            />
          </div>

          <h3 className="relative text-lg font-black uppercase text-white">{item.name}</h3>
          {item.tagline && (
            <div className="relative text-[11px] font-semibold text-[#FFB800]">{item.tagline}</div>
          )}
          <p className="relative mt-2 min-h-[44px] text-xs leading-relaxed text-white/55">
            {item.description}
          </p>
        </div>

        <div className="relative mt-5 flex items-center justify-between border-t border-white/10 pt-4">
          <span className="text-xl font-black text-[#FFB800]">
            {formatCurrency(item.price, currencySymbol)}
          </span>
          <motion.button
            whileTap={{ scale: 0.9 }}
            whileHover={{ scale: 1.05 }}
            onClick={() => {
              onAdd();
              setAdded(true);
              setTimeout(() => setAdded(false), 1200);
            }}
            className={`rounded-full px-4 py-2 text-xs font-bold transition ${
              added ? "bg-emerald-500 text-black" : "bg-[#FFB800] text-black hover:bg-white"
            }`}
          >
            {added ? "Added ✓" : "+ Add"}
          </motion.button>
        </div>
      </motion.div>
    </Reveal>
  );
}

export function Menu({
  storefront,
  categories,
  items,
  cutsById,
  onAddMenuItem,
  onAddCombo,
}: {
  storefront: PublicStorefront;
  categories: MenuCategory[];
  items: MenuItem[];
  cutsById: Record<string, Cutout>;
  onAddMenuItem: (item: MenuItem, resolvedImage?: string) => void;
  onAddCombo: () => void;
}) {
  const currencySymbol = storefront.ordering.currencySymbol || "$";

  // Separate demo combo upsell card in demo mode so first category preserves exact 6-card grid layout
  const visibleCategories = categories.filter((cat) =>
    items.some((item) => item.categoryId === cat.id)
  );

  if (visibleCategories.length === 0 || items.length === 0) {
    return (
      <section id="food" className="relative bg-black px-5 py-28 md:px-10">
        <div className="mx-auto max-w-[900px] text-center">
          <SectionTitle kicker="Our Menu" title={storefront.name} />
          <div className="rounded-3xl border border-white/10 bg-zinc-950 p-10">
            <p className="text-sm text-white/70">
              This restaurant has not published any active menu items yet. Check back soon!
            </p>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section id="food" className="relative bg-black px-5 py-28 md:px-10">
      <div className="mx-auto max-w-[1200px]">
        {visibleCategories.map((category, catIndex) => {
          const categoryItems = items.filter((item) => {
            if (item.categoryId !== category.id) return false;
            if (storefront.isDemo && item.id === "combo-999") return false;
            return true;
          });

          const isPrimary = catIndex === 0;
          const isDrinkCategory =
            category.id.toLowerCase().includes("gazouz") ||
            category.name.toLowerCase().includes("drink") ||
            category.name.toLowerCase().includes("beverage");

          return (
            <div
              key={category.id}
              id={`cat-${category.id}`}
              className={
                catIndex === 0 ? "" : "mt-28 border-t border-white/10 pt-16"
              }
            >
              <SectionTitle
                kicker={category.kicker || "Menu"}
                title={category.title || category.name}
              />

              {isPrimary ? (
                <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-3">
                  {categoryItems.map((item, idx) => (
                    <TiltMenuCard
                      key={item.id}
                      item={item}
                      index={idx}
                      currencySymbol={currencySymbol}
                      cutUrl={cutsById[item.id]?.url}
                      onAdd={(it, img) => onAddMenuItem(it, img)}
                    />
                  ))}

                  {storefront.isDemo && (
                    <Reveal delay={0.3} className="flex">
                      <div className="flex w-full flex-col items-center justify-center rounded-3xl border border-dashed border-[#FFB800]/40 bg-white/[0.02] p-8 text-center">
                        <div className="mb-2 flex h-36 items-center justify-center">
                          <img
                            src={friesImg}
                            alt="Hot French Fries"
                            className="max-h-full max-w-full object-contain transition-transform duration-300"
                            style={{ mixBlendMode: "multiply", filter: "drop-shadow(0 8px 12px rgba(255,184,0,0.25))" }}
                          />
                        </div>
                        <h3 className="mt-3 text-xl font-extrabold uppercase text-white">Combo it up</h3>
                        <p className="mt-2 text-sm text-white/55">
                          Add crispy seasoned fries &amp; a rich shake to any burger for just $4.50.
                        </p>
                        <motion.button
                          whileHover={{ scale: 1.05 }}
                          whileTap={{ scale: 0.95 }}
                          onClick={onAddCombo}
                          className="mt-4 rounded-full border border-[#FFB800] bg-[#FFB800]/10 px-5 py-2 text-xs font-bold text-[#FFB800] transition-colors hover:bg-[#FFB800] hover:text-black"
                        >
                          + Add Combo to Cart ($4.50)
                        </motion.button>
                      </div>
                    </Reveal>
                  )}
                </div>
              ) : (
                <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                  {categoryItems.map((item, idx) => (
                    <SecondaryMenuCard
                      key={item.id}
                      item={item}
                      index={idx}
                      currencySymbol={currencySymbol}
                      isDrinkCategory={isDrinkCategory}
                      onAdd={() => onAddMenuItem(item)}
                    />
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}

/* ------------------------------ MAP ------------------------------ */
export function MapSection({ locations }: { locations?: RestaurantLocation[] }) {
  const [sel, setSel] = useState(0);
  if (!locations || locations.length === 0) return null;

  return (
    <section id="map" className="bg-gradient-to-b from-black via-zinc-950 to-black px-5 py-28 md:px-10">
      <div className="mx-auto max-w-[1200px]">
        <SectionTitle kicker="Find us" title="Locations" />
        <div className="grid items-stretch gap-8 lg:grid-cols-[1.5fr_1fr]">
          <Reveal>
            <div className="relative aspect-[4/3] overflow-hidden rounded-3xl border border-white/10 bg-zinc-900" style={{ perspective: 1200 }}>
              <motion.div
                className="absolute inset-0"
                initial={{ rotateX: 40, scale: 1.1 }}
                whileInView={{ rotateX: 18, scale: 1.05 }}
                viewport={{ once: true }}
                transition={{ duration: 1.4, ease: [0.16, 1, 0.3, 1] }}
                style={{
                  transformOrigin: "50% 80%",
                  backgroundImage:
                    "linear-gradient(rgba(255,184,0,0.12) 1px, transparent 1px), linear-gradient(90deg, rgba(255,184,0,0.12) 1px, transparent 1px)",
                  backgroundSize: "48px 48px",
                }}
              >
                <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full">
                  <motion.path
                    d="M0 55 C 20 40, 30 70, 50 50 S 80 30, 100 45"
                    fill="none"
                    stroke="#FFB800"
                    strokeOpacity="0.5"
                    strokeWidth="1.2"
                    initial={{ pathLength: 0 }}
                    whileInView={{ pathLength: 1 }}
                    viewport={{ once: true }}
                    transition={{ duration: 2.2, delay: 0.3 }}
                  />
                  <motion.path
                    d="M20 0 C 30 30, 45 40, 40 100"
                    fill="none"
                    stroke="#fff"
                    strokeOpacity="0.15"
                    strokeWidth="0.8"
                    initial={{ pathLength: 0 }}
                    whileInView={{ pathLength: 1 }}
                    viewport={{ once: true }}
                    transition={{ duration: 2, delay: 0.5 }}
                  />
                </svg>
                {locations.map((s, i) => (
                  <button
                    key={s.id || s.name}
                    onClick={() => setSel(i)}
                    className="absolute -translate-x-1/2 -translate-y-1/2"
                    style={{ left: `${s.x}%`, top: `${s.y}%` }}
                    aria-label={s.name}
                  >
                    <span className="absolute inset-0 -m-3 animate-ping rounded-full bg-[#FFB800]/40" />
                    <motion.span
                      className="relative block h-5 w-5 rounded-full border-2 border-black"
                      animate={{
                        backgroundColor: sel === i ? "#e63946" : AMBER,
                        scale: sel === i ? 1.5 : 1,
                        y: sel === i ? -8 : 0,
                      }}
                    />
                  </button>
                ))}
              </motion.div>
            </div>
          </Reveal>
          <div className="flex flex-col gap-4">
            {locations.map((s, i) => (
              <Reveal key={s.id || s.name} delay={i * 0.1}>
                <button
                  onClick={() => setSel(i)}
                  className={`w-full rounded-2xl border p-5 text-left transition-all ${
                    sel === i ? "border-[#FFB800] bg-[#FFB800]/10" : "border-white/10 bg-white/[0.03] hover:border-white/30"
                  }`}
                >
                  <div className="text-lg font-bold text-white">{s.name}</div>
                  <div className="text-sm text-white/55">{s.addr}</div>
                  <div className="mt-2 text-xs font-semibold text-[#FFB800]">Open {s.hours}</div>
                </button>
              </Reveal>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

/* ------------------------------ ABOUT ------------------------------ */
function Counter({ to, suffix = "" }: { to: number; suffix?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true });
  useEffect(() => {
    if (!inView || !ref.current) return;
    const c = animate(0, to, {
      duration: 2,
      ease: "easeOut",
      onUpdate: (v) => {
        if (ref.current) ref.current.textContent = Math.round(v).toLocaleString() + suffix;
      },
    });
    return () => c.stop();
  }, [inView, to, suffix]);
  return <span ref={ref}>0{suffix}</span>;
}

export function About({
  about,
  cutUrl,
  restaurantName,
}: {
  about?: RestaurantAboutConfig;
  cutUrl?: string;
  restaurantName: string;
}) {
  if (!about) return null;

  return (
    <section id="about" className="relative overflow-hidden bg-black px-5 py-28 md:px-10">
      <div className="mx-auto grid max-w-[1200px] items-center gap-14 lg:grid-cols-2">
        <Reveal>
          <div className="mb-2 text-xs font-semibold uppercase tracking-[0.35em] text-[#FFB800]">
            {about.kicker}
          </div>
          <h2 className="text-5xl font-black uppercase leading-[0.95] text-white md:text-7xl">
            {about.headline}
            <br />
            <span className="text-[#FFB800]">{about.highlight}</span>
          </h2>
          <p className="mt-6 max-w-lg text-white/60">{about.body}</p>
          {about.stats.length > 0 && (
            <div className="mt-10 grid grid-cols-2 gap-6 sm:grid-cols-4">
              {about.stats.map((st) => (
                <div key={st.label}>
                  <div className="text-4xl font-black text-white">
                    <Counter to={st.value} suffix={st.suffix} />
                  </div>
                  <div className="text-xs uppercase tracking-wider text-white/50">{st.label}</div>
                </div>
              ))}
            </div>
          )}
        </Reveal>
        {cutUrl && (
          <motion.div
            className="relative flex justify-center"
            initial={{ opacity: 0, rotateY: 90, scale: 0.7 }}
            whileInView={{ opacity: 1, rotateY: 0, scale: 1 }}
            viewport={{ once: true, margin: "-100px" }}
            transition={{ duration: 1.2, ease: [0.16, 1, 0.3, 1] }}
            style={{ perspective: 1200 }}
          >
            <div className="absolute inset-10 rounded-full bg-[#FFB800]/20 blur-3xl" />
            <motion.img
              src={cutUrl}
              alt={restaurantName}
              className="relative w-full max-w-[520px]"
              style={{ filter: "drop-shadow(0 40px 40px rgba(0,0,0,0.8))" }}
              animate={{ y: [0, -16, 0], rotateY: [-8, 8, -8] }}
              transition={{ repeat: Infinity, duration: 7, ease: "easeInOut" }}
            />
          </motion.div>
        )}
      </div>
    </section>
  );
}

/* ------------------------------ CONTACT ------------------------------ */
export function Contact({ storefront }: { storefront: PublicStorefront }) {
  return (
    <section id="contact" className="bg-gradient-to-b from-black to-zinc-950 px-5 pb-10 pt-28 md:px-10">
      <div className="mx-auto max-w-[900px]">
        <SectionTitle kicker="Say hello" title="Contact" />
        <Reveal>
          <form
            onSubmit={(e) => {
              e.preventDefault();
            }}
            aria-disabled={!BETA_CONTACT_STATUS.canSubmit}
            className="grid gap-4 rounded-3xl border border-white/10 bg-white/[0.03] p-6 md:grid-cols-2 md:p-10"
          >
            <div
              role="status"
              className="rounded-2xl border border-[#FFB800]/30 bg-[#FFB800]/5 p-4 text-xs leading-relaxed text-white/80 md:col-span-2"
            >
              <div className="font-bold uppercase tracking-wider text-[#FFB800]">
                {BETA_CONTACT_STATUS.title}
              </div>
              <p className="mt-1 text-white/70">{BETA_CONTACT_STATUS.message}</p>
            </div>
            {["Name", "Email"].map((p) => (
              <input
                key={p}
                disabled={!BETA_CONTACT_STATUS.canSubmit}
                type={p === "Email" ? "email" : "text"}
                placeholder={p}
                aria-label={p}
                className="cursor-not-allowed rounded-xl border border-white/10 bg-black/60 px-4 py-3 text-white/40 opacity-60 outline-none"
              />
            ))}
            <textarea
              disabled={!BETA_CONTACT_STATUS.canSubmit}
              rows={4}
              placeholder="Your message"
              aria-label="Your message"
              className="cursor-not-allowed rounded-xl border border-white/10 bg-black/60 px-4 py-3 text-white/40 opacity-60 outline-none md:col-span-2"
            />
            <button
              type="submit"
              disabled={!BETA_CONTACT_STATUS.canSubmit}
              className="cursor-not-allowed rounded-full border border-white/15 bg-white/5 py-3 font-bold text-white/50 md:col-span-2"
            >
              {BETA_CONTACT_STATUS.buttonLabel}
            </button>
          </form>
        </Reveal>
        <div className="mt-16 flex flex-col items-center justify-between gap-3 border-t border-white/10 pt-6 text-xs text-white/40 sm:flex-row">
          <span>
            © {new Date().getFullYear()} {storefront.name}. All rights reserved.
          </span>
          <span>
            {storefront.isDemo
              ? "Public Demo · Test WhatsApp Ordering Only"
              : "Online Ordering Storefront"}
          </span>
        </div>
      </div>
    </section>
  );
}
