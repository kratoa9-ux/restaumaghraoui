import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import logo from "../assets/images/logo.png";
import { useAuth } from "../hooks/useAuth";
import {
  FIREBASE_APPLET_CONFIG,
  callAcceptTenantInvitation,
  getAppCheckStatus,
  getSafeFirebaseErrorMessage,
} from "../lib/firebase/client";

export function LoginPage() {
  const { authReady, session, signInWithGoogle, signOut, refreshSession } =
    useAuth();
  const [searchParams] = useSearchParams();
  const [busy, setBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [inviteRestaurantId, setInviteRestaurantId] = useState(
    () => searchParams.get("restaurantId") ?? ""
  );
  const [inviteId, setInviteId] = useState(
    () => searchParams.get("inviteId") ?? ""
  );
  const [inviteBusy, setInviteBusy] = useState(false);
  const [inviteStatus, setInviteStatus] = useState<string | null>(null);
  const [inviteError, setInviteError] = useState<string | null>(null);

  const memberships = Object.values(session.memberships);
  const appCheckStatus = getAppCheckStatus();

  const handleGoogleLogin = async () => {
    setBusy(true);
    setAuthError(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      setAuthError(
        getSafeFirebaseErrorMessage(err, "Failed to complete Google Sign-In.")
      );
    } finally {
      setBusy(false);
    }
  };

  const handleLogout = async () => {
    setBusy(true);
    try {
      await signOut();
    } finally {
      setBusy(false);
    }
  };

  const handleAcceptInvitation = async (e: React.FormEvent) => {
    e.preventDefault();
    setInviteStatus(null);
    setInviteError(null);

    const restId = inviteRestaurantId.trim();
    const invId = inviteId.trim();
    if (!restId || !invId) {
      setInviteError("Both Restaurant ID and Invitation ID are required.");
      return;
    }

    setInviteBusy(true);
    try {
      await callAcceptTenantInvitation({ restaurantId: restId, inviteId: invId });
      setInviteStatus(`Invitation accepted for restaurant "${restId}".`);
      setInviteId("");
      refreshSession();
    } catch (err) {
      setInviteError(
        getSafeFirebaseErrorMessage(err, "Unable to accept invitation.")
      );
    } finally {
      setInviteBusy(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-black px-6 py-12 text-white antialiased">
      <div className="w-full max-w-md rounded-3xl border border-white/10 bg-zinc-950 p-8 shadow-2xl">
        <div className="flex flex-col items-center text-center">
          <img
            src={logo}
            alt="Maghraoui Restau"
            className="h-16 w-16 rounded-full object-cover shadow-[0_0_25px_rgba(255,184,0,0.28)]"
          />
          <div className="mt-4 flex items-center gap-2">
            <h1 className="text-xl font-black uppercase tracking-wider text-white">
              Maghraoui <span className="text-[#FFB800]">SaaS</span>
            </h1>
            <span className="rounded border border-[#FFB800]/40 bg-[#FFB800]/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-widest text-[#FFB800]">
              Firebase
            </span>
          </div>
          <p className="mt-2 text-xs text-white/60">
            Restaurant Owner &amp; Platform Portal
          </p>
        </div>

        <div className="mt-5 rounded-xl border border-white/10 bg-black/50 p-3.5 text-[11px] text-white/60">
          <div className="font-semibold text-white/80">Connected Firebase Project</div>
          <div className="mt-1 font-mono text-[#FFB800]">
            {FIREBASE_APPLET_CONFIG.projectId}
          </div>
        </div>

        {(authError || session.error) && (
          <div
            role="alert"
            className="mt-4 rounded-xl border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-200"
          >
            {authError || session.error}
          </div>
        )}

        {!authReady || session.status === "loading" ? (
          <div className="mt-6 flex flex-col items-center py-6">
            <div className="h-8 w-8 animate-spin rounded-full border-2 border-[#FFB800]/30 border-t-[#FFB800]" />
            <p className="mt-3 text-xs text-white/60">Checking session…</p>
          </div>
        ) : session.status === "authenticated" && session.user ? (
          <div className="mt-6 space-y-4">
            <div className="rounded-2xl border border-[#FFB800]/30 bg-[#FFB800]/5 p-4 text-center">
              <div className="text-xs font-bold uppercase tracking-wider text-[#FFB800]">
                Signed In
              </div>
              <div className="mt-1 text-sm font-bold text-white">
                {session.user.displayName || session.user.email}
              </div>
              <div className="mt-0.5 text-xs text-white/60">{session.user.email}</div>
              <div className="mt-2 inline-block rounded-full border border-white/15 bg-black/50 px-3 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white/80">
                Platform Role: {session.platformRole ?? "none"}
              </div>
            </div>

            {memberships.length > 0 && (
              <div className="rounded-2xl border border-white/10 bg-black/50 p-4">
                <div className="text-[11px] font-bold uppercase tracking-wider text-[#FFB800]">
                  Active Restaurant Access
                </div>
                <ul className="mt-2.5 space-y-2">
                  {memberships.map((m) => (
                    <li
                      key={m.restaurantId}
                      className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-zinc-950 px-3 py-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="truncate font-bold text-white">
                          {m.restaurantId}
                        </div>
                        <div className="text-[10px] uppercase text-white/50">
                          {m.role}
                        </div>
                      </div>
                      <Link
                        to={`/dashboard?tenant=${encodeURIComponent(m.restaurantId)}`}
                        className="rounded-full bg-[#FFB800] px-3 py-1 text-[10px] font-black uppercase tracking-wider text-black hover:bg-white"
                      >
                        Dashboard
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <form
              onSubmit={handleAcceptInvitation}
              className="space-y-2.5 rounded-2xl border border-white/10 bg-black/40 p-4"
            >
              <div className="text-[11px] font-bold uppercase tracking-wider text-white/80">
                Accept Team Invitation
              </div>
              {!appCheckStatus.configured && (
                <p role="alert" className="text-[11px] text-amber-200">
                  {appCheckStatus.error}
                </p>
              )}
              {inviteError && (
                <p className="text-[11px] text-red-300">{inviteError}</p>
              )}
              {inviteStatus && (
                <p className="text-[11px] text-emerald-300">{inviteStatus}</p>
              )}
              <input
                type="text"
                value={inviteRestaurantId}
                onChange={(e) => setInviteRestaurantId(e.target.value)}
                placeholder="Restaurant ID (e.g. maghraoui-tunis)"
                className="w-full rounded-xl border border-white/10 bg-black/70 px-3 py-2 text-xs text-white outline-none focus:border-[#FFB800]"
              />
              <input
                type="text"
                value={inviteId}
                onChange={(e) => setInviteId(e.target.value)}
                placeholder="Invitation ID"
                className="w-full rounded-xl border border-white/10 bg-black/70 px-3 py-2 text-xs text-white outline-none focus:border-[#FFB800]"
              />
              <button
                type="submit"
                disabled={inviteBusy}
                className="w-full rounded-full border border-[#FFB800]/50 bg-[#FFB800]/15 py-2 text-[11px] font-bold uppercase tracking-wider text-[#FFB800] hover:bg-[#FFB800] hover:text-black disabled:opacity-50"
              >
                {inviteBusy ? "Accepting…" : "Accept Invitation"}
              </button>
            </form>

            <div className="flex flex-col gap-2.5">
              {session.platformRole === "platform_owner" && (
                <Link
                  to="/platform"
                  className="w-full rounded-full bg-[#FFB800] py-3 text-center text-xs font-black uppercase tracking-wider text-black transition hover:bg-white"
                >
                  Open Platform Owner Console
                </Link>
              )}
              <button
                type="button"
                disabled={busy}
                onClick={handleLogout}
                className="w-full rounded-full border border-white/15 bg-white/5 py-3 text-xs font-bold uppercase tracking-wider text-white/80 transition hover:border-red-400/50 hover:text-red-300 disabled:opacity-50"
              >
                {busy ? "Signing Out…" : "Sign Out"}
              </button>
            </div>
          </div>
        ) : (
          <div className="mt-6 space-y-4">
            <button
              type="button"
              disabled={busy}
              onClick={handleGoogleLogin}
              className="flex w-full items-center justify-center gap-3 rounded-full bg-[#FFB800] py-3 text-xs font-black uppercase tracking-wider text-black transition hover:bg-white disabled:opacity-60"
            >
              <span>{busy ? "Signing In…" : "Continue with Google"}</span>
            </button>
            <p className="text-center text-[11px] leading-relaxed text-white/55">
              Guest ordering on the restaurant storefront does not require an account.
            </p>
          </div>
        )}

        <div className="mt-6 flex items-center justify-between gap-3 text-xs">
          <Link
            to="/"
            className="font-semibold text-[#FFB800] transition hover:text-white"
          >
            ← Back to Demo Storefront
          </Link>
          <Link
            to="/r/maghraoui-restau"
            className="font-semibold text-white/60 transition hover:text-white"
          >
            Tenant Preview
          </Link>
        </div>
      </div>
    </div>
  );
}
