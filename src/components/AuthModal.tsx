import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import logo from "../assets/images/logo.png";
import { BETA_AUTH_STATUS } from "../lib/beta";
import { getSafeFirebaseErrorMessage } from "../lib/firebase/client";
import { useAuth } from "../hooks/useAuth";

export function AuthModal({
  mode,
  setMode,
  onClose,
}: {
  mode: "login" | "signup" | null;
  setMode: (m: "login" | "signup") => void;
  onClose: () => void;
}) {
  const { signInWithGoogle } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleGoogleSignIn = async () => {
    setBusy(true);
    setError(null);
    try {
      await signInWithGoogle();
      onClose();
    } catch (err) {
      setError(
        getSafeFirebaseErrorMessage(err, "Google sign-in could not be completed.")
      );
    } finally {
      setBusy(false);
    }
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
            className="relative max-h-[90vh] w-full max-w-md overflow-y-auto rounded-3xl border border-white/10 bg-zinc-950 p-7 shadow-2xl md:p-8"
            initial={{ rotateX: -20, y: 50, opacity: 0, scale: 0.95 }}
            animate={{ rotateX: 0, y: 0, opacity: 1, scale: 1 }}
            exit={{ rotateX: 20, y: 30, opacity: 0, scale: 0.95 }}
            transition={{ type: "spring", stiffness: 180, damping: 20 }}
          >
            {/* Close button */}
            <button
              type="button"
              onClick={onClose}
              className="absolute right-4 top-4 flex h-10 w-10 items-center justify-center rounded-full bg-white/5 text-white/60 transition hover:bg-white/10 hover:text-white"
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
              <div className="mt-3 flex items-center gap-2">
                <h2 className="text-xl font-black uppercase tracking-wider text-white">
                  Maghraoui <span className="text-[#FFB800]">Restau</span>
                </h2>
                <span className="rounded border border-[#FFB800]/40 bg-[#FFB800]/10 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-widest text-[#FFB800]">
                  {BETA_AUTH_STATUS.badge}
                </span>
              </div>
            </div>

            {/* Tab switch */}
            <div className="mb-5 flex rounded-full bg-white/5 p-1 text-xs">
              {(["login", "signup"] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMode(m)}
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

            <div className="rounded-2xl border border-[#FFB800]/30 bg-[#FFB800]/5 p-5 text-center">
              <div className="text-xs font-black uppercase tracking-wider text-[#FFB800]">
                Sign In with Google
              </div>
              <p className="mt-2 text-xs leading-relaxed text-white/75">
                Sign in with your Google account via Firebase Auth, or test the storefront directly with Guest Checkout.
              </p>
            </div>

            {error && (
              <div
                role="alert"
                className="mt-3 rounded-xl border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-200"
              >
                {error}
              </div>
            )}

            <button
              type="button"
              disabled={busy}
              onClick={handleGoogleSignIn}
              className="mt-4 w-full rounded-full border border-[#FFB800]/40 bg-white/10 py-3 text-xs font-black uppercase tracking-wider text-white transition hover:border-[#FFB800] hover:bg-[#FFB800]/15 disabled:opacity-50"
            >
              {busy ? "Signing In…" : "Continue with Google"}
            </button>

            <button
              type="button"
              onClick={onClose}
              className="mt-3 w-full rounded-full bg-[#FFB800] py-3 text-xs font-black uppercase tracking-wider text-black transition hover:bg-white"
            >
              Continue as Guest
            </button>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
