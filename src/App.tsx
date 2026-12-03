import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { burgers, friesImg, type Burger, type Drink, type Side } from "./data";
import { cutout, type Cutout } from "./lib/cutout";
import type { CartItem, User } from "./types";
import Hero from "./components/Hero";
import { About, Contact, MapSection, Menu, Navbar, scrollToId } from "./components/Sections";
import { AuthModal, getStoredUser, saveStoredUser } from "./components/AuthModal";
import { CartDrawer } from "./components/CartDrawer";
import logo from "./assets/images/logo.png";

const COMBO_BURGER = {
  id: 999,
  name: "Fries & Shake Combo",
  price: 4.5,
};

export default function App() {
  const [cuts, setCuts] = useState<Cutout[] | null>(null);
  const [cartItems, setCartItems] = useState<CartItem[]>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [user, setUser] = useState<User | null>(() => getStoredUser());
  const [auth, setAuth] = useState<"login" | "signup" | null>(null);
  const [toast, setToast] = useState<{ message: string; icon?: string } | null>(null);

  const showToast = (message: string, icon = "🍔") => {
    setToast({ message, icon });
  };

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3200);
    return () => clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    let alive = true;
    const minWait = new Promise((r) => setTimeout(r, 1400));
    Promise.all([Promise.all(burgers.map((b) => cutout(b.src))), minWait]).then(([c]) => {
      if (alive) setCuts(c);
    });
    return () => {
      alive = false;
    };
  }, []);

  const totalCartCount = cartItems.reduce((acc, item) => acc + item.quantity, 0);

  const handleAddToCart = (burger: Burger, cut: Cutout) => {
    setCartItems((prev) => {
      const idx = prev.findIndex((i) => i.id === burger.id);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = { ...copy[idx], quantity: copy[idx].quantity + 1 };
        return copy;
      }
      return [
        ...prev,
        {
          id: burger.id,
          name: burger.name,
          price: burger.price,
          cutUrl: cut.url,
          quantity: 1,
        },
      ];
    });
    showToast(`Added ${burger.name} to cart!`, "🛒");
  };

  const handleAddDrink = (drink: Drink) => {
    setCartItems((prev) => {
      const idx = prev.findIndex((i) => i.id === drink.id);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = { ...copy[idx], quantity: copy[idx].quantity + 1 };
        return copy;
      }
      return [
        ...prev,
        {
          id: drink.id,
          name: drink.name,
          price: drink.price,
          image: drink.image,
          quantity: 1,
          isDrink: true,
        },
      ];
    });
    showToast(`Added ${drink.name} (Gazouz Bared)!`, "🍾");
  };

  const handleAddSide = (side: Side) => {
    setCartItems((prev) => {
      const idx = prev.findIndex((i) => i.id === side.id);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = { ...copy[idx], quantity: copy[idx].quantity + 1 };
        return copy;
      }
      return [
        ...prev,
        {
          id: side.id,
          name: side.name,
          price: side.price,
          image: side.image,
          quantity: 1,
          isSide: true,
        },
      ];
    });
    showToast(`Added ${side.name} to cart!`, "🍟");
  };

  const handleAddCombo = () => {
    setCartItems((prev) => {
      const idx = prev.findIndex((i) => i.id === COMBO_BURGER.id);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = { ...copy[idx], quantity: copy[idx].quantity + 1 };
        return copy;
      }
      return [
        ...prev,
        {
          id: COMBO_BURGER.id,
          name: COMBO_BURGER.name,
          price: COMBO_BURGER.price,
          image: friesImg,
          quantity: 1,
          isCombo: true,
        },
      ];
    });
    showToast("Added Hot Crispy Fries ($4.50)!", "🍟");
  };

  const handleUpdateQty = (itemId: number, delta: number) => {
    setCartItems((prev) => {
      return prev
        .map((item) => {
          if (item.id === itemId) {
            const nextQty = item.quantity + delta;
            return nextQty > 0 ? { ...item, quantity: nextQty } : null;
          }
          return item;
        })
        .filter(Boolean) as CartItem[];
    });
  };

  const handleRemoveItem = (itemId: number) => {
    setCartItems((prev) => prev.filter((item) => item.id !== itemId));
  };

  const handleClearCart = () => {
    setCartItems([]);
  };

  const handleAuthSuccess = (loggedUser: User, action: "login" | "signup") => {
    setUser(loggedUser);
    showToast(
      action === "login" ? `Welcome back, ${loggedUser.name}!` : `Account created! Welcome, ${loggedUser.name}!`,
      "🎉"
    );
  };

  const handleLogout = () => {
    saveStoredUser(null);
    setUser(null);
    showToast("Logged out successfully", "👋");
  };

  return (
    <div className="bg-black font-sans text-white antialiased">
      {/* Loading Screen */}
      <AnimatePresence>
        {!cuts && (
          <motion.div
            key="loader"
            className="fixed inset-0 z-[200] flex flex-col items-center justify-center bg-black"
            exit={{ opacity: 0, scale: 1.1 }}
            transition={{ duration: 0.7 }}
          >
            <motion.img
              src={logo}
              alt="Maghraoui Restau"
              className="h-24 w-24 rounded-full object-cover shadow-[0_0_40px_rgba(255,184,0,0.25)]"
              animate={{ rotateY: 360 }}
              transition={{ repeat: Infinity, duration: 2, ease: "linear" }}
            />
            <div className="mt-5 text-xl font-black uppercase tracking-[0.25em] text-[#FFB800]">
              Maghraoui Restau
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
      {cuts && (
        <>
          <Navbar
            cartCount={totalCartCount}
            onOpenCart={() => setCartOpen(true)}
            user={user}
            onAuth={setAuth}
            onLogout={handleLogout}
          />
          <Hero
            cuts={cuts}
            onOrder={(id) => {
              const b = burgers[id];
              handleAddToCart(b, cuts[id]);
              setCartOpen(true);
            }}
            onMore={() => scrollToId("food")}
          />
          <Menu
            cuts={cuts}
            onAdd={handleAddToCart}
            onAddCombo={handleAddCombo}
            onAddDrink={handleAddDrink}
            onAddSide={handleAddSide}
          />
          <MapSection />
          <About cut={cuts[2]} />
          <Contact />

          {/* Login / Sign Up Modal */}
          <AuthModal
            mode={auth}
            setMode={setAuth}
            onClose={() => setAuth(null)}
            onSuccess={handleAuthSuccess}
          />

          {/* Interactive Cart Drawer */}
          <CartDrawer
            open={cartOpen}
            onClose={() => setCartOpen(false)}
            items={cartItems}
            onUpdateQty={handleUpdateQty}
            onRemoveItem={handleRemoveItem}
            onAddCombo={handleAddCombo}
            onAddDrink={handleAddDrink}
            onClearCart={handleClearCart}
            user={user}
            onRequireAuth={() => {
              setCartOpen(false);
              setAuth("login");
              showToast("Please log in to complete your checkout", "🔐");
            }}
            onOrderSuccess={(orderId) => {
              showToast(`Order ${orderId} received! Grill is on! 🔥`, "🍔");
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
        </>
      )}
    </div>
  );
}
