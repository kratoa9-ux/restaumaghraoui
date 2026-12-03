import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import type { User } from "../types";
import logo from "../assets/images/logo.png";

const USERS_STORAGE_KEY = "maghraoui_users";
const CURRENT_USER_KEY = "maghraoui_current_user";

// Default demo account
const DEFAULT_USERS = [
  {
    id: "user-1",
    name: "Snoop Maghraoui",
    email: "snoop@maghraoui.com",
    password: "password123",
  },
];

export function getStoredUser(): User | null {
  try {
    const raw = localStorage.getItem(CURRENT_USER_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function saveStoredUser(user: User | null) {
  try {
    if (user) {
      localStorage.setItem(CURRENT_USER_KEY, JSON.stringify(user));
    } else {
      localStorage.removeItem(CURRENT_USER_KEY);
    }
  } catch {
    // fallback if storage disabled
  }
}

function getRegisteredUsers(): Array<{ id: string; name: string; email: string; password: string }> {
  try {
    const raw = localStorage.getItem(USERS_STORAGE_KEY);
    if (!raw) {
      localStorage.setItem(USERS_STORAGE_KEY, JSON.stringify(DEFAULT_USERS));
      return DEFAULT_USERS;
    }
    return JSON.parse(raw);
  } catch {
    return DEFAULT_USERS;
  }
}

export function AuthModal({
  mode,
  setMode,
  onClose,
  onSuccess,
}: {
  mode: "login" | "signup" | null;
  setMode: (m: "login" | "signup") => void;
  onClose: () => void;
  onSuccess: (user: User, action: "login" | "signup") => void;
}) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const users = getRegisteredUsers();

    if (mode === "login") {
      const found = users.find(
        (u) => u.email.toLowerCase() === email.trim().toLowerCase() && u.password === password
      );
      if (!found) {
        setError("Invalid email or password. Try demo: snoop@maghraoui.com / password123");
        return;
      }
      const user: User = { id: found.id, name: found.name, email: found.email };
      saveStoredUser(user);
      onSuccess(user, "login");
      onClose();
    } else {
      if (!name.trim()) {
        setError("Please enter your name");
        return;
      }
      if (password.length < 4) {
        setError("Password must be at least 4 characters");
        return;
      }
      const exists = users.some((u) => u.email.toLowerCase() === email.trim().toLowerCase());
      if (exists) {
        setError("This email is already registered. Please log in.");
        return;
      }
      const newUser = {
        id: "user-" + Date.now(),
        name: name.trim(),
        email: email.trim(),
        password,
      };
      const updated = [...users, newUser];
      try {
        localStorage.setItem(USERS_STORAGE_KEY, JSON.stringify(updated));
      } catch {
        // ignore
      }
      const user: User = { id: newUser.id, name: newUser.name, email: newUser.email };
      saveStoredUser(user);
      onSuccess(user, "signup");
      onClose();
    }
  };

  const handleDemoLogin = () => {
    const demo = DEFAULT_USERS[0];
    const user: User = { id: demo.id, name: demo.name, email: demo.email };
    saveStoredUser(user);
    onSuccess(user, "login");
    onClose();
  };

  return (
    <AnimatePresence>
      {mode && (
        <motion.div
          className="fixed inset-0 z-[250] flex items-center justify-center bg-black/80 p-4 backdrop-blur-md"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
        >
          <motion.div
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-md rounded-3xl border border-white/10 bg-zinc-950 p-7 shadow-2xl md:p-8"
            initial={{ rotateX: -20, y: 50, opacity: 0, scale: 0.95 }}
            animate={{ rotateX: 0, y: 0, opacity: 1, scale: 1 }}
            exit={{ rotateX: 20, y: 30, opacity: 0, scale: 0.95 }}
            transition={{ type: "spring", stiffness: 180, damping: 20 }}
          >
            {/* Close button */}
            <button
              onClick={onClose}
              className="absolute right-5 top-5 flex h-8 w-8 items-center justify-center rounded-full bg-white/5 text-white/60 transition hover:bg-white/10 hover:text-white"
              aria-label="Close"
            >
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M6 6l12 12M18 6L6 18" strokeLinecap="round" />
              </svg>
            </button>

            {/* Header with Logo */}
            <div className="mb-6 flex flex-col items-center text-center">
              <motion.img
                src={logo}
                alt="Maghraoui Restau"
                className="h-16 w-16 rounded-full object-cover shadow-[0_0_25px_rgba(255,184,0,0.3)]"
                whileHover={{ rotate: 360 }}
                transition={{ duration: 0.8 }}
              />
              <h2 className="mt-3 text-xl font-black uppercase tracking-wider text-white">
                Maghraoui <span className="text-[#FFB800]">Restau</span>
              </h2>
              <p className="mt-1 text-xs text-white/50">
                {mode === "login" ? "Welcome back! Log in to order faster." : "Join the burger club & get special deals."}
              </p>
            </div>

            {/* Tab switch */}
            <div className="mb-5 flex rounded-full bg-white/5 p-1 text-xs">
              {(["login", "signup"] as const).map((m) => (
                <button
                  key={m}
                  onClick={() => {
                    setMode(m);
                    setError(null);
                  }}
                  className="relative flex-1 rounded-full py-2 font-bold uppercase tracking-wider transition-colors"
                >
                  {mode === m && (
                    <motion.span layoutId="auth-pill-modal" className="absolute inset-0 rounded-full bg-[#FFB800]" />
                  )}
                  <span className={`relative z-10 ${mode === m ? "text-black" : "text-white/70"}`}>
                    {m === "login" ? "Log In" : "Sign Up"}
                  </span>
                </button>
              ))}
            </div>

            {/* Error banner */}
            {error && (
              <motion.div
                initial={{ opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                className="mb-4 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-2.5 text-xs text-red-400"
              >
                {error}
              </motion.div>
            )}

            {/* Form */}
            <form onSubmit={handleSubmit} className="flex flex-col gap-3">
              {mode === "signup" && (
                <div>
                  <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-white/60">
                    Full Name
                  </label>
                  <input
                    required
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. John Doe"
                    className="w-full rounded-xl border border-white/10 bg-black/60 px-4 py-2.5 text-sm text-white outline-none transition focus:border-[#FFB800]"
                  />
                </div>
              )}

              <div>
                <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-white/60">
                  Email Address
                </label>
                <input
                  required
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@example.com"
                  className="w-full rounded-xl border border-white/10 bg-black/60 px-4 py-2.5 text-sm text-white outline-none transition focus:border-[#FFB800]"
                />
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-white/60">
                  Password
                </label>
                <div className="relative">
                  <input
                    required
                    type={showPassword ? "text" : "password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full rounded-xl border border-white/10 bg-black/60 px-4 py-2.5 pr-10 text-sm text-white outline-none transition focus:border-[#FFB800]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-white/40 hover:text-white"
                  >
                    {showPassword ? "Hide" : "Show"}
                  </button>
                </div>
              </div>

              <motion.button
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                type="submit"
                className="mt-2 rounded-full bg-[#FFB800] py-3 text-xs font-black uppercase tracking-wider text-black transition hover:bg-white"
              >
                {mode === "login" ? "Log In Now" : "Create My Account"}
              </motion.button>
            </form>

            {/* Quick Demo Login */}
            {mode === "login" && (
              <div className="mt-3">
                <button
                  type="button"
                  onClick={handleDemoLogin}
                  className="w-full rounded-full border border-dashed border-[#FFB800]/40 bg-white/[0.02] py-2 text-xs font-semibold text-[#FFB800] transition hover:bg-[#FFB800]/10"
                >
                  ⚡ Quick Demo Login (1-Click)
                </button>
              </div>
            )}

            {/* Footer toggle */}
            <div className="mt-5 text-center text-xs text-white/50">
              {mode === "login" ? (
                <>
                  Don't have an account?{" "}
                  <button
                    type="button"
                    onClick={() => {
                      setMode("signup");
                      setError(null);
                    }}
                    className="font-bold text-[#FFB800] underline hover:text-white"
                  >
                    Sign Up
                  </button>
                </>
              ) : (
                <>
                  Already registered?{" "}
                  <button
                    type="button"
                    onClick={() => {
                      setMode("login");
                      setError(null);
                    }}
                    className="font-bold text-[#FFB800] underline hover:text-white"
                  >
                    Log In
                  </button>
                </>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
