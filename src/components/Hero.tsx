import { useCallback, useEffect, useRef, useState } from "react";
import {
  AnimatePresence,
  motion,
  useMotionValue,
  useSpring,
  useTransform,
} from "framer-motion";
import type { MenuItem } from "../types/tenant";
import type { Cutout } from "../lib/cutout";
import { formatCurrency } from "../lib/order";

function useViewport() {
  const [vp, setVp] = useState({ w: window.innerWidth, h: window.innerHeight });
  useEffect(() => {
    const on = () => setVp({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener("resize", on);
    return () => window.removeEventListener("resize", on);
  }, []);
  return vp;
}

function offsetOf(i: number, active: number, count: number) {
  if (count <= 1) return 0;
  let d = i - active;
  if (d > count / 2) d -= count;
  if (d < -count / 2) d += count;
  return Math.round(d);
}

export default function Hero({
  heroTitle = "BIGBURGER",
  subtitle = "",
  currencySymbol = "$",
  items,
  cutsById,
  onOrder,
  onMore,
}: {
  heroTitle?: string;
  subtitle?: string;
  currencySymbol?: string;
  items: MenuItem[];
  cutsById: Record<string, Cutout>;
  onOrder: (item: MenuItem) => void;
  onMore: () => void;
}) {
  const { w, h } = useViewport();
  const count = items.length;
  const [active, setActive] = useState(0);
  const [dir, setDir] = useState(1);
  const activeRef = useRef(active);
  activeRef.current = active;
  const itemsSignature = items.map((item) => item.id).join("|");
  const prevSignatureRef = useRef(itemsSignature);
  const prevOffsets = useRef<number[]>(items.map((_, i) => offsetOf(i, 0, count)));

  useEffect(() => {
    if (prevSignatureRef.current === itemsSignature) return;
    prevSignatureRef.current = itemsSignature;
    setActive((cur) => (cur === 0 ? cur : 0));
    prevOffsets.current = items.map((_, i) => offsetOf(i, 0, count));
  }, [itemsSignature, items, count]);

  const go = useCallback(
    (to: number, d?: number) => {
      if (count <= 1) return;
      const cur = activeRef.current;
      const next = ((to % count) + count) % count;
      setDir(d ?? (next === cur ? 1 : offsetOf(next, cur, count) >= 0 ? 1 : -1));
      setActive(next);
    },
    [count]
  );
  const next = useCallback(() => go(active + 1, 1), [go, active]);
  const prev = useCallback(() => go(active - 1, -1), [go, active]);

  // autoplay
  useEffect(() => {
    if (count <= 1) return;
    const t = setTimeout(() => go(active + 1, 1), 6000);
    return () => clearTimeout(t);
  }, [active, go, count]);

  // keyboard
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") next();
      if (e.key === "ArrowLeft") prev();
    };
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, [next, prev]);

  useEffect(() => {
    prevOffsets.current = items.map((_, i) => offsetOf(i, active, count));
  }, [active, items, count]);

  // mouse parallax
  const mx = useMotionValue(0);
  const my = useMotionValue(0);
  const smx = useSpring(mx, { stiffness: 70, damping: 18 });
  const smy = useSpring(my, { stiffness: 70, damping: 18 });
  const rotY = useTransform(smx, [-1, 1], [-16, 16]);
  const rotX = useTransform(smy, [-1, 1], [10, -10]);
  const titleX = useTransform(smx, [-1, 1], [18, -18]);
  const titleY = useTransform(smy, [-1, 1], [8, -8]);
  const sideX = useTransform(smx, [-1, 1], [-10, 10]);

  useEffect(() => {
    const on = (e: PointerEvent) => {
      mx.set((e.clientX / window.innerWidth) * 2 - 1);
      my.set((e.clientY / window.innerHeight) * 2 - 1);
    };
    window.addEventListener("pointermove", on);
    return () => window.removeEventListener("pointermove", on);
  }, [mx, my]);

  const mobile = w < 700;
  const baseW = mobile ? w * 0.82 : w * 0.42;
  const maxH = h * (mobile ? 0.4 : 0.6);
  const baseline = Math.max(mobile ? 190 : 170, h * (mobile ? 0.22 : 0.2));

  const place = (off: number) => {
    const a = Math.abs(off);
    const s = Math.sign(off);
    if (a === 0) return { x: 0, y: 0, scale: 1, opacity: 1, rotateY: 0, z: 30 };
    if (a === 1)
      return {
        x: s * w * (mobile ? 0.5 : 0.295),
        y: mobile ? -10 : 8,
        scale: mobile ? 0.5 : 0.5,
        opacity: 1,
        rotateY: -s * 22,
        z: 20,
      };
    return {
      x: s * w * (mobile ? 0.75 : 0.435),
      y: mobile ? -20 : 0,
      scale: mobile ? 0.3 : 0.36,
      opacity: mobile ? 0 : 0.95,
      rotateY: -s * 32,
      z: 10,
    };
  };

  const title = heroTitle.slice(0, 18).split("");
  const cur = count > 0 ? items[Math.min(active, count - 1)] : null;
  const titleFontSize =
    title.length <= 10
      ? mobile
        ? "17vw"
        : "15.2vw"
      : mobile
      ? "11vw"
      : "9.5vw";

  return (
    <motion.section
      id="home"
      className="relative h-screen min-h-[620px] w-full select-none overflow-hidden bg-black"
      style={{ touchAction: "pan-y" }}
      onPanEnd={(_, info) => {
        if (info.offset.x < -60) next();
        else if (info.offset.x > 60) prev();
      }}
    >
      {/* ambient glow, color shifts per item */}
      <motion.div
        className="pointer-events-none absolute left-1/2 rounded-full blur-[110px]"
        style={{
          width: w * 0.5,
          height: w * 0.5,
          marginLeft: -w * 0.25,
          bottom: baseline - w * 0.12,
        }}
        animate={{ backgroundColor: cur?.glow || "#FFB800", opacity: 0.32 }}
        transition={{ duration: 0.9 }}
      />
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "radial-gradient(ellipse at 50% 40%, rgba(255,184,0,0.07), transparent 60%), radial-gradient(ellipse at 50% 120%, rgba(0,0,0,0.9), transparent 60%)",
        }}
      />

      {/* giant title */}
      <motion.h1
        className="pointer-events-none absolute left-0 right-0 z-[2] flex justify-center font-black leading-none tracking-tight text-[#FFB800]"
        style={{
          top: mobile ? "13vh" : "10.5vh",
          fontSize: titleFontSize,
          x: titleX,
          y: titleY,
          perspective: 900,
          textShadow: "0 0 60px rgba(255,184,0,0.25)",
          fontFamily: "'Inter', 'Helvetica Neue', Arial, sans-serif",
        }}
      >
        {title.map((c, i) => (
          <motion.span
            key={`${heroTitle}-${i}`}
            className="inline-block"
            initial={{ y: "60%", opacity: 0, rotateX: -80 }}
            animate={{ y: 0, opacity: 1, rotateX: 0 }}
            transition={{ delay: 0.15 + i * 0.07, duration: 0.9, ease: [0.16, 1, 0.3, 1] }}
          >
            {c === " " ? "\u00A0" : c}
          </motion.span>
        ))}
      </motion.h1>

      {/* floor ellipse (3D platform) */}
      <div
        className="pointer-events-none absolute left-1/2 z-[4]"
        style={{
          width: baseW * 0.95,
          height: baseW * 0.95,
          marginLeft: -baseW * 0.475,
          bottom: baseline - baseW * 0.95 * 0.5 + 6,
          perspective: 700,
        }}
      >
        <motion.div
          className="h-full w-full rounded-full"
          style={{
            rotateX: 76,
            border: "1px solid rgba(255,184,0,0.35)",
            background:
              "radial-gradient(circle, rgba(255,184,0,0.18) 0%, rgba(255,184,0,0.04) 55%, transparent 70%)",
            boxShadow: "0 0 50px rgba(255,184,0,0.18)",
          }}
          animate={{ scale: [1, 1.04, 1] }}
          transition={{ repeat: Infinity, duration: 4, ease: "easeInOut" }}
        />
      </div>

      {/* Empty tenant fallback hero state */}
      {count === 0 && (
        <div className="absolute inset-x-0 bottom-20 z-30 flex flex-col items-center px-6 text-center">
          {subtitle && (
            <p className="max-w-md text-sm text-white/70">{subtitle}</p>
          )}
          <p className="mt-2 text-xs uppercase tracking-[0.2em] text-[#FFB800]">
            Menu items coming soon
          </p>
          <button
            type="button"
            onClick={onMore}
            className="mt-5 rounded-full bg-[#FFB800] px-7 py-2.5 text-xs font-black uppercase tracking-wider text-black transition hover:bg-white"
          >
            Explore Storefront
          </button>
        </div>
      )}

      {/* burger / item stage */}
      {count > 0 && (
        <motion.div className="absolute inset-0 z-[10]" style={{ x: sideX }}>
          {items.map((b, i) => {
            const off = offsetOf(i, active, count);
            const p = place(off);
            const c = cutsById[b.id] ?? { url: b.imageUrl, ratio: 0.78 };
            const bw = Math.min(baseW, maxH / (c.ratio || 0.78));
            const wrapped = Math.abs(off - (prevOffsets.current[i] ?? off)) > 2;
            const isCenter = off === 0;
            return (
              <motion.div
                key={b.id}
                className="absolute"
                style={{
                  left: "50%",
                  marginLeft: -bw / 2,
                  bottom: baseline,
                  width: bw,
                  transformOrigin: "50% 100%",
                  zIndex: p.z,
                  transformPerspective: 1400,
                  cursor: isCenter ? "default" : "pointer",
                }}
                initial={{ x: p.x, y: p.y + 220, scale: p.scale * 0.7, opacity: 0, rotateY: p.rotateY }}
                animate={{
                  x: p.x,
                  y: p.y,
                  scale: p.scale,
                  rotateY: isCenter ? [dir * -70, 0] : p.rotateY,
                  opacity: wrapped ? [0, p.opacity] : p.opacity,
                }}
                transition={
                  wrapped
                    ? {
                        x: { duration: 0 },
                        y: { duration: 0 },
                        scale: { duration: 0 },
                        rotateY: { duration: 0.9 },
                        opacity: { duration: 0.7, delay: 0.2 },
                      }
                    : {
                        type: "spring",
                        stiffness: 70,
                        damping: 15,
                        mass: 1,
                        delay: 0,
                        opacity: { duration: 0.5 },
                        rotateY: { duration: 0.9, ease: [0.16, 1, 0.3, 1] },
                      }
                }
                onClick={() => !isCenter && go(i)}
                whileHover={isCenter ? undefined : { y: p.y - 14 }}
              >
                <motion.div
                  style={isCenter ? { rotateY: rotY, rotateX: rotX, transformPerspective: 1200 } : undefined}
                >
                  <motion.img
                    src={c.url}
                    alt={b.name}
                    draggable={false}
                    className="block w-full object-contain"
                    style={{
                      maxHeight: maxH,
                      filter: isCenter
                        ? "drop-shadow(0 40px 40px rgba(0,0,0,0.8)) drop-shadow(0 0 40px rgba(255,160,0,0.18))"
                        : "drop-shadow(0 20px 20px rgba(0,0,0,0.8)) brightness(0.9)",
                    }}
                    animate={isCenter ? { y: [0, -14, 0], rotateZ: [-0.6, 0.6, -0.6] } : { y: 0 }}
                    transition={
                      isCenter
                        ? { repeat: Infinity, duration: 5, ease: "easeInOut" }
                        : { duration: 0.4 }
                    }
                  />
                </motion.div>
              </motion.div>
            );
          })}
        </motion.div>
      )}

      {/* arrows */}
      {count > 1 &&
        (["prev", "next"] as const).map((k) => (
          <motion.button
            key={k}
            aria-label={k}
            onClick={k === "prev" ? prev : next}
            className={`absolute top-1/2 z-40 hidden h-12 w-12 -translate-y-1/2 items-center justify-center rounded-full border border-white/15 bg-white/5 text-white backdrop-blur transition hover:border-[#FFB800] hover:bg-[#FFB800] hover:text-black md:flex ${
              k === "prev" ? "left-6" : "right-6"
            }`}
            whileTap={{ scale: 0.88 }}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 1.2 }}
          >
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.2">
              <path d={k === "prev" ? "M15 5l-7 7 7 7" : "M9 5l7 7-7 7"} strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </motion.button>
        ))}

      {/* info + order */}
      {cur && (
        <div className="absolute bottom-6 left-1/2 z-40 flex -translate-x-1/2 flex-col items-center gap-3 text-center">
          <div className="h-[74px] overflow-hidden">
            <AnimatePresence mode="wait" custom={dir}>
              <motion.div
                key={cur.id}
                custom={dir}
                initial={{ y: 40 * dir, opacity: 0, filter: "blur(8px)" }}
                animate={{ y: 0, opacity: 1, filter: "blur(0px)" }}
                exit={{ y: -40 * dir, opacity: 0, filter: "blur(8px)" }}
                transition={{ duration: 0.45, ease: "easeOut" }}
              >
                {cur.tag && (
                  <div className="mb-1 inline-block rounded-full border border-[#FFB800]/50 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.2em] text-[#FFB800]">
                    {cur.tag}
                  </div>
                )}
                <div className="text-lg font-bold uppercase tracking-wider text-white md:text-xl">
                  {cur.name}{" "}
                  <span className="text-[#FFB800]">
                    · {formatCurrency(cur.price, currencySymbol)}
                  </span>
                </div>
                <div className="text-xs text-white/55">{cur.tagline}</div>
              </motion.div>
            </AnimatePresence>
          </div>
          <motion.button
            onClick={() => onOrder(cur)}
            className="rounded-full bg-[#5a2323] px-9 py-2.5 text-sm font-medium text-white shadow-[0_0_0_1px_rgba(255,255,255,0.08)] transition-colors hover:bg-[#e63946]"
            whileHover={{ scale: 1.06 }}
            whileTap={{ scale: 0.94 }}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 1.1 }}
          >
            Order Now
          </motion.button>
          {count > 1 && (
            <div className="flex items-center gap-1">
              {items.map((b, i) => (
                <button
                  key={b.id}
                  aria-label={`Show ${b.name}`}
                  onClick={() => go(i)}
                  className="flex items-center px-1 py-3"
                >
                  <span
                    className="relative block h-1.5 overflow-hidden rounded-full bg-white/20 transition-all"
                    style={{ width: i === active ? 34 : 10 }}
                  >
                    {i === active && (
                      <motion.span
                        key={active}
                        className="absolute inset-y-0 left-0 bg-[#FFB800]"
                        initial={{ width: "0%" }}
                        animate={{ width: "100%" }}
                        transition={{ duration: 6, ease: "linear" }}
                      />
                    )}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* counter + more */}
      {count > 0 && (
        <motion.div
          className="absolute bottom-6 right-6 z-40 flex flex-col items-end gap-2"
          initial={{ opacity: 0, x: 20 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ delay: 1.3 }}
        >
          <div className="font-mono text-xs text-white/50">
            <span className="text-base font-bold text-[#FFB800]">
              {String(active + 1).padStart(2, "0")}
            </span>{" "}
            / {String(count).padStart(2, "0")}
          </div>
          <button onClick={onMore} className="group flex items-center gap-1 py-2 pl-3 text-xs text-white">
            More
            <span className="transition-transform group-hover:translate-x-1">›</span>
          </button>
        </motion.div>
      )}
    </motion.section>
  );
}
