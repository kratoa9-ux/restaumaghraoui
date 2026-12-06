import { useEffect, useRef, useState } from "react";
import {
  AnimatePresence,
  animate,
  motion,
  useInView,
  useMotionValue,
  useSpring,
  useTransform,
} from "framer-motion";
import { burgers, gazouzList, sidesList, friesImg, type Burger, type Drink, type Side } from "../data";
import type { Cutout } from "../lib/cutout";
import { BETA_AUTH_STATUS, BETA_CONTACT_STATUS, DEMO_SITE_STATUS } from "../lib/beta";
import type { User } from "../types";
import logo from "../assets/images/logo.png";

const AMBER = "#FFB800";

/* ------------------------------ NAVBAR ------------------------------ */
const links = [
  ["Home", "home"],
  ["Burgers", "food"],
  ["Gazouz", "gazouz"],
  ["Map", "map"],
  ["About", "about"],
  ["Contact", "contact"],
];

export function scrollToId(id: string) {
  document.getElementById(id)?.scrollIntoView({ behavior: "smooth" });
}

export function Navbar({
  cartCount,
  onOpenCart,
  user,
  onAuth,
  onLogout,
}: {
  cartCount: number;
  onOpenCart: () => void;
  user: User | null;
  onAuth: (m: "login" | "signup") => void;
  onLogout: () => void;
}) {
  const [solid, setSolid] = useState(false);
  const [open, setOpen] = useState(false);
  const [current, setCurrent] = useState("home");

  useEffect(() => {
    const on = () => {
      setSolid(window.scrollY > 40);
      let c = "home";
      for (const [, id] of links) {
        const el = document.getElementById(id);
        if (el && el.getBoundingClientRect().top < window.innerHeight * 0.4) c = id;
      }
      setCurrent(c);
    };
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);

  return (
    <motion.header
      initial={{ y: -80, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={{ delay: 0.6, duration: 0.8, ease: [0.16, 1, 0.3, 1] }}
      className={`fixed inset-x-0 top-0 z-50 transition-colors duration-500 ${
        solid || open ? "bg-black/85 backdrop-blur-md" : "bg-transparent"
      }`}
    >
      {/* Public Demo Notice Bar */}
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

      <div className="mx-auto flex max-w-[1500px] items-center justify-between px-5 py-3 md:px-8">
        <button onClick={() => scrollToId("home")} className="group flex items-center gap-2.5">
          <motion.img
            src={logo}
            alt="Maghraoui Restau"
            className="h-11 w-11 rounded-full object-cover shadow-[0_0_15px_rgba(255,184,0,0.25)]"
            whileHover={{ rotate: 360 }}
            transition={{ duration: 0.8 }}
          />
          <div className="flex flex-col text-left">
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-black tracking-wider text-white transition-colors group-hover:text-[#FFB800]">
                MAGHRAOUI
              </span>
              <span className="rounded border border-[#FFB800]/40 bg-[#FFB800]/10 px-1.5 py-0.5 text-[8px] font-bold uppercase tracking-widest text-[#FFB800]">
                {BETA_AUTH_STATUS.badge}
              </span>
            </div>
            <span className="text-[9px] font-semibold tracking-[0.22em] text-[#FFB800] -mt-0.5">
              RESTAU
            </span>
          </div>
        </button>

        <nav className="hidden items-center gap-5 text-[13px] text-white md:flex lg:gap-9">
          {links.map(([label, id]) => (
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
              <div className="hidden sm:flex items-center gap-2 rounded-full border border-[#FFB800]/40 bg-[#FFB800]/10 px-3 py-1">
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
          ) : (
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
            className="overflow-hidden bg-zinc-950/95 border-b border-white/10 md:hidden"
          >
            <div className="flex flex-col gap-1 px-5 pb-5 pt-2">
              {links.map(([label, id]) => (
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
                ) : (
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
function TiltCard({
  i,
  cut,
  onAdd,
}: {
  i: number;
  cut: Cutout;
  onAdd: (burger: Burger, cut: Cutout) => void;
}) {
  const b = burgers[i];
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

  return (
    <motion.div
      initial={{ opacity: 0, y: 80, rotateX: -20 }}
      whileInView={{ opacity: 1, y: 0, rotateX: 0 }}
      viewport={{ once: true, margin: "-60px" }}
      transition={{ duration: 0.8, delay: (i % 3) * 0.12, ease: [0.16, 1, 0.3, 1] }}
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
          style={{ background: b.glow }}
        />
        <div className="relative flex items-center justify-between" style={{ transform: "translateZ(30px)" }}>
          <span className="rounded-full border border-[#FFB800]/50 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.2em] text-[#FFB800]">
            {b.tag}
          </span>
          <span className="text-xs text-white/50">{b.kcal} kcal</span>
        </div>
        <motion.div
          className="relative mx-auto my-5 flex h-52 items-center justify-center"
          style={{ x: imgX, y: imgY, transform: "translateZ(90px)" }}
        >
          <img
            src={cut.url}
            alt={b.name}
            className="max-h-full max-w-full object-contain transition-transform duration-500 group-hover:scale-110"
            style={{ filter: "drop-shadow(0 25px 25px rgba(0,0,0,0.8))" }}
          />
        </motion.div>
        <div className="relative" style={{ transform: "translateZ(50px)" }}>
          <h3 className="text-xl font-extrabold uppercase text-white">{b.name}</h3>
          <p className="mt-1 min-h-[60px] text-sm leading-relaxed text-white/55">{b.desc}</p>
          <div className="mt-4 flex items-center justify-between">
            <span className="text-2xl font-black text-[#FFB800]">${b.price.toFixed(2)}</span>
            <motion.button
              whileTap={{ scale: 0.9 }}
              whileHover={{ scale: 1.06 }}
              onClick={() => {
                onAdd(b, cut);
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

function DrinkCard({
  drink,
  index,
  onAdd,
}: {
  drink: Drink;
  index: number;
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
          style={{ background: drink.glow }}
        />

        <div>
          <div className="relative flex items-center justify-between">
            <span className="rounded-full border border-cyan-400/40 bg-cyan-400/10 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-cyan-300">
              {drink.tag}
            </span>
            <span className="font-mono text-[11px] text-white/50">{drink.volume}</span>
          </div>

          <div className="relative my-5 flex h-36 items-center justify-center">
            <motion.img
              src={drink.image}
              alt={drink.name}
              animate={{ y: [0, -6, 0] }}
              transition={{ repeat: Infinity, duration: 3 + index, ease: "easeInOut" }}
              className="max-h-full max-w-full object-contain drop-shadow-[0_12px_18px_rgba(0,0,0,0.8)] transition-transform duration-300 group-hover:scale-110"
            />
          </div>

          <h3 className="relative text-lg font-black uppercase text-white">{drink.name}</h3>
          <div className="relative text-[11px] font-semibold text-[#FFB800]">{drink.tagline}</div>
          <p className="relative mt-2 min-h-[44px] text-xs leading-relaxed text-white/55">{drink.desc}</p>
        </div>

        <div className="relative mt-5 flex items-center justify-between border-t border-white/10 pt-4">
          <span className="text-xl font-black text-[#FFB800]">${drink.price.toFixed(2)}</span>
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
            {added ? "Added ✓" : "+ Zid Gazouz"}
          </motion.button>
        </div>
      </motion.div>
    </Reveal>
  );
}

function SideCard({
  side,
  index,
  onAdd,
}: {
  side: Side;
  index: number;
  onAdd: () => void;
}) {
  const [added, setAdded] = useState(false);
  return (
    <Reveal delay={index * 0.1}>
      <motion.div
        whileHover={{ y: -8 }}
        className="group relative flex h-full flex-col justify-between overflow-hidden rounded-3xl border border-white/10 bg-gradient-to-b from-zinc-900 to-black p-6 transition-colors hover:border-[#FFB800]/50"
      >
        <div
          className="pointer-events-none absolute -top-12 left-1/2 h-40 w-40 -translate-x-1/2 rounded-full opacity-20 blur-2xl transition-opacity group-hover:opacity-50"
          style={{ background: side.glow }}
        />

        <div>
          <div className="relative flex items-center justify-between">
            <span className="rounded-full border border-[#FFB800]/50 bg-[#FFB800]/10 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#FFB800]">
              {side.tag}
            </span>
            <span className="font-mono text-[11px] text-white/50">{side.kcal} kcal</span>
          </div>

          <div className="relative my-5 flex h-52 items-center justify-center">
            <motion.img
              src={side.image}
              alt={side.name}
              animate={{ y: [0, -6, 0] }}
              transition={{ repeat: Infinity, duration: 3 + index, ease: "easeInOut" }}
              className="max-h-full max-w-full object-contain transition-transform duration-300 group-hover:scale-110"
              style={{ mixBlendMode: "multiply", filter: "drop-shadow(0 14px 20px rgba(255,184,0,0.3))" }}
            />
          </div>

          <h3 className="relative text-lg font-black uppercase text-white">{side.name}</h3>
          <div className="relative text-[11px] font-semibold text-[#FFB800]">{side.tagline}</div>
          <p className="relative mt-2 min-h-[44px] text-xs leading-relaxed text-white/55">{side.desc}</p>
        </div>

        <div className="relative mt-5 flex items-center justify-between border-t border-white/10 pt-4">
          <span className="text-xl font-black text-[#FFB800]">${side.price.toFixed(2)}</span>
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
            {added ? "Added ✓" : "+ Add Fries"}
          </motion.button>
        </div>
      </motion.div>
    </Reveal>
  );
}

export function Menu({
  cuts,
  onAdd,
  onAddCombo,
  onAddDrink,
  onAddSide,
}: {
  cuts: Cutout[];
  onAdd: (burger: Burger, cut: Cutout) => void;
  onAddCombo: () => void;
  onAddDrink: (drink: Drink) => void;
  onAddSide: (side: Side) => void;
}) {
  return (
    <section id="food" className="relative bg-black px-5 py-28 md:px-10">
      <div className="mx-auto max-w-[1200px]">
        <SectionTitle kicker="Our Menu" title="Pick your beast" />
        <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-3">
          {burgers.map((b, i) => (
            <TiltCard key={b.id} i={i} cut={cuts[i]} onAdd={onAdd} />
          ))}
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
              <p className="mt-2 text-sm text-white/55">Add crispy seasoned fries & a rich shake to any burger for just $4.50.</p>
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
        </div>

        {/* Sides Section */}
        <div id="sides" className="mt-28 border-t border-white/10 pt-16">
          <SectionTitle kicker="On the Side 🍟" title="Crispy Sides" />
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {sidesList.map((side, i) => (
              <SideCard
                key={side.id}
                side={side}
                index={i}
                onAdd={() => onAddSide(side)}
              />
            ))}
          </div>
        </div>

        {/* Gazouz Bared Section */}
        <div id="gazouz" className="mt-28 border-t border-white/10 pt-16">
          <SectionTitle kicker="Ice-Cold Refreshment 🇹🇳" title="Gazouz Bared" />
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {gazouzList.map((drink, i) => (
              <DrinkCard
                key={drink.id}
                drink={drink}
                index={i}
                onAdd={() => onAddDrink(drink)}
              />
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

/* ------------------------------ MAP ------------------------------ */
const spots = [
  { name: "Downtown Flagship", addr: "12 Main Street", x: 28, y: 36, hours: "10:00 – 01:00" },
  { name: "Harbor Grill", addr: "5 Seaside Avenue", x: 66, y: 24, hours: "11:00 – 00:00" },
  { name: "Old Town Smash", addr: "88 Market Square", x: 52, y: 66, hours: "10:00 – 23:00" },
];

export function MapSection() {
  const [sel, setSel] = useState(0);
  return (
    <section id="map" className="bg-gradient-to-b from-black via-zinc-950 to-black px-5 py-28 md:px-10">
      <div className="mx-auto max-w-[1200px]">
        <SectionTitle kicker="Find us" title="Burger map" />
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
                {spots.map((s, i) => (
                  <button
                    key={s.name}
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
            {spots.map((s, i) => (
              <Reveal key={s.name} delay={i * 0.1}>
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

export function About({ cut }: { cut: Cutout }) {
  const stats: [number, string, string][] = [
    [250, "k+", "Burgers served"],
    [12, "", "Signature recipes"],
    [3, "", "Locations"],
    [100, "%", "Fresh beef"],
  ];
  return (
    <section id="about" className="relative overflow-hidden bg-black px-5 py-28 md:px-10">
      <div className="mx-auto grid max-w-[1200px] items-center gap-14 lg:grid-cols-2">
        <Reveal>
          <div className="mb-2 text-xs font-semibold uppercase tracking-[0.35em] text-[#FFB800]">About us</div>
          <h2 className="text-5xl font-black uppercase leading-[0.95] text-white md:text-7xl">
            Big flavour.<br />
            <span className="text-[#FFB800]">Zero shortcuts.</span>
          </h2>
          <p className="mt-6 max-w-lg text-white/60">
            At Maghraoui Restau, we grind our beef daily, bake our buns in-house and melt cheese the old-fashioned way. Every Big Burger is
            built tall, served hot and made to be remembered.
          </p>
          <div className="mt-10 grid grid-cols-2 gap-6 sm:grid-cols-4">
            {stats.map(([n, s, l]) => (
              <div key={l}>
                <div className="text-4xl font-black text-white">
                  <Counter to={n} suffix={s} />
                </div>
                <div className="text-xs uppercase tracking-wider text-white/50">{l}</div>
              </div>
            ))}
          </div>
        </Reveal>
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
            src={cut.url}
            alt="Big Burger"
            className="relative w-full max-w-[520px]"
            style={{ filter: "drop-shadow(0 40px 40px rgba(0,0,0,0.8))" }}
            animate={{ y: [0, -16, 0], rotateY: [-8, 8, -8] }}
            transition={{ repeat: Infinity, duration: 7, ease: "easeInOut" }}
          />
        </motion.div>
      </div>
    </section>
  );
}

/* ------------------------------ CONTACT ------------------------------ */
export function Contact() {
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
                className="cursor-not-allowed rounded-xl border border-white/10 bg-black/60 px-4 py-3 text-white/40 outline-none opacity-60"
              />
            ))}
            <textarea
              disabled={!BETA_CONTACT_STATUS.canSubmit}
              rows={4}
              placeholder="Your message"
              aria-label="Your message"
              className="cursor-not-allowed rounded-xl border border-white/10 bg-black/60 px-4 py-3 text-white/40 outline-none opacity-60 md:col-span-2"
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
          <span>© {new Date().getFullYear()} Maghraoui Restau. All rights reserved.</span>
          <span>Public Demo · Test WhatsApp Ordering Only</span>
        </div>
      </div>
    </section>
  );
}
