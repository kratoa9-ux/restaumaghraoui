import type { AuthSessionState, UserRole } from "../../types/auth.ts";

export const INITIAL_PHASE1_AUTH_SESSION: AuthSessionState = {
  status: "disabled_in_phase_1",
  user: null,
  platformRole: null,
  memberships: {},
  error: "Authentication required.",
};

export function canAccessAuthenticatedRoute(session: AuthSessionState): boolean {
  return session.status === "authenticated" && session.user !== null;
}

export function canAccessPlatformOwnerRoute(session: AuthSessionState): boolean {
  return (
    canAccessAuthenticatedRoute(session) &&
    session.user?.emailVerified === true &&
    session.platformRole === "platform_owner"
  );
}

export function canAccessTenantRoleRoute(
  session: AuthSessionState,
  restaurantId: string | null | undefined,
  allowedRoles: readonly UserRole[]
): boolean {
  if (!canAccessAuthenticatedRoute(session) || session.user?.emailVerified !== true) {
    return false;
  }

  if (
    session.platformRole === "platform_owner" &&
    allowedRoles.includes("platform_owner")
  ) {
    return true;
  }

  if (!restaurantId || restaurantId.trim().length === 0) {
    return false;
  }

  const membership = session.memberships[restaurantId];
  if (!membership) {
    return false;
  }

  if (membership.restaurantId !== restaurantId) {
    return false;
  }

  if (membership.status !== "active") {
    return false;
  }

  return allowedRoles.includes(membership.role);
}
