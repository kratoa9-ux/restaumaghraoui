export type UserRole = "platform_owner" | "restaurant_owner" | "restaurant_staff";

export type TenantRole = Exclude<UserRole, "platform_owner">;

export type MemberStatus = "active" | "disabled";

export type InvitationStatus = "pending" | "accepted" | "revoked" | "expired";

export type UserProfile = {
  uid: string;
  email: string;
  displayName: string;
  photoURL?: string;
  createdAt: string;
  updatedAt: string;
};

export type PlatformAdmin = {
  uid: string;
  email: string;
  role: "platform_owner";
  status: "active" | "disabled";
  createdAt: string;
  updatedAt: string;
};

export type TenantMember = {
  uid: string;
  restaurantId: string;
  role: TenantRole;
  status: MemberStatus;
  email: string;
  displayName?: string;
  createdAt: string;
  updatedAt: string;
};

export type TenantInvitation = {
  id: string;
  restaurantId: string;
  email: string;
  role: TenantRole;
  status: InvitationStatus;
  invitedByUid: string;
  expiresAt: string;
  createdAt: string;
  updatedAt: string;
};

export type AuthUser = {
  uid: string;
  email: string | null;
  displayName: string | null;
  emailVerified: boolean;
};

export type AuthStatus =
  | "disabled_in_phase_1"
  | "loading"
  | "unauthenticated"
  | "authenticated";

export type AuthSessionState = {
  status: AuthStatus;
  user: AuthUser | null;
  platformRole: "platform_owner" | null;
  memberships: Record<string, TenantMember>;
  error: string | null;
};
