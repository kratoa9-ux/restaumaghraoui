import type { ReactNode } from "react";
import { Link, useLocation } from "react-router-dom";
import type { AuthSessionState, UserRole } from "../../types/auth";
import {
  canAccessAuthenticatedRoute,
  canAccessPlatformOwnerRoute,
  canAccessTenantRoleRoute,
} from "../../lib/auth/routeGuardLogic";
import { useAuth } from "../../hooks/useAuth";
import { FIREBASE_APPLET_CONFIG } from "../../lib/firebase/client";

function AuthLoadingView() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-black px-6 text-white antialiased">
      <div className="h-10 w-10 animate-spin rounded-full border-2 border-[#FFB800]/30 border-t-[#FFB800]" />
      <p className="mt-4 text-xs font-bold uppercase tracking-[0.25em] text-[#FFB800]">
        Verifying Access…
      </p>
    </div>
  );
}

function ProtectedRouteLockView({
  badge,
  title,
  message,
  attemptedPath,
}: {
  badge: string;
  title: string;
  message: string;
  attemptedPath: string;
}) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-black px-6 py-16 text-white antialiased">
      <div className="w-full max-w-lg rounded-3xl border border-[#FFB800]/30 bg-zinc-950 p-8 shadow-2xl">
        <div className="inline-flex items-center gap-2 rounded-full border border-[#FFB800]/40 bg-[#FFB800]/10 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.2em] text-[#FFB800]">
          {badge}
        </div>
        <h1 className="mt-4 text-2xl font-black uppercase tracking-wide text-white">
          {title}
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-white/70">{message}</p>

        <div className="mt-5 rounded-2xl border border-white/10 bg-black/60 p-4 text-xs text-white/60">
          <div>
            <span className="font-semibold text-white/80">Protected route:</span>{" "}
            <code className="text-[#FFB800]">{attemptedPath}</code>
          </div>
          <div className="mt-1.5">
            <span className="font-semibold text-white/80">Firebase project:</span>{" "}
            <code className="text-white/80">{FIREBASE_APPLET_CONFIG.projectId}</code>
          </div>
        </div>

        <div className="mt-6 flex flex-wrap gap-3">
          <Link
            to="/login"
            className="rounded-full bg-[#FFB800] px-5 py-2.5 text-xs font-black uppercase tracking-wider text-black transition hover:bg-white"
          >
            Go to Sign In
          </Link>
          <Link
            to="/"
            className="rounded-full border border-white/15 bg-white/5 px-5 py-2.5 text-xs font-bold uppercase tracking-wider text-white/80 transition hover:border-white/30 hover:text-white"
          >
            Back to Storefront
          </Link>
        </div>
      </div>
    </div>
  );
}

export function RequireAuth({
  session: propSession,
  children,
}: {
  session?: AuthSessionState;
  children: ReactNode;
}) {
  const location = useLocation();
  const { authReady, session: contextSession } = useAuth();
  const session = propSession ?? contextSession;

  if (!propSession && (!authReady || session.status === "loading")) {
    return <AuthLoadingView />;
  }

  if (!canAccessAuthenticatedRoute(session)) {
    return (
      <ProtectedRouteLockView
        badge="Protected Route"
        title="Authentication Required"
        message={
          session.error ||
          "Sign in with an authorized Google account to access the restaurant management portal."
        }
        attemptedPath={location.pathname}
      />
    );
  }

  return <>{children}</>;
}

export function RequireTenantRole({
  session: propSession,
  restaurantId,
  allowedRoles,
  children,
}: {
  session?: AuthSessionState;
  restaurantId?: string | null;
  allowedRoles: readonly UserRole[];
  children: ReactNode;
}) {
  const location = useLocation();
  const { authReady, session: contextSession } = useAuth();
  const session = propSession ?? contextSession;

  if (!propSession && (!authReady || session.status === "loading")) {
    return <AuthLoadingView />;
  }

  if (!canAccessTenantRoleRoute(session, restaurantId, allowedRoles)) {
    return (
      <ProtectedRouteLockView
        badge="Tenant Access Denied"
        title="Restaurant Staff Role Required"
        message="This area requires an authenticated user with an active restaurant membership matching one of the allowed tenant roles."
        attemptedPath={location.pathname}
      />
    );
  }

  return <>{children}</>;
}

export function RequirePlatformOwner({
  session: propSession,
  children,
}: {
  session?: AuthSessionState;
  children: ReactNode;
}) {
  const location = useLocation();
  const { authReady, session: contextSession } = useAuth();
  const session = propSession ?? contextSession;

  if (!propSession && (!authReady || session.status === "loading")) {
    return <AuthLoadingView />;
  }

  if (!canAccessPlatformOwnerRoute(session)) {
    return (
      <ProtectedRouteLockView
        badge="Platform Restricted"
        title="Platform Owner Access Required"
        message="This route is restricted exclusively to verified platform_owner administrators."
        attemptedPath={location.pathname}
      />
    );
  }

  return <>{children}</>;
}
