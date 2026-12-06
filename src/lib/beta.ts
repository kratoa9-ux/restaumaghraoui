export const LEGACY_AUTH_STORAGE_KEYS = [
  "maghraoui_users",
  "maghraoui_current_user",
] as const;

export const DEMO_SITE_STATUS = {
  isDemo: true,
  badge: "DEMO",
  bannerTitle: "Public Demo",
  bannerMessage:
    "This website is a public DEMO. All WhatsApp orders are test orders and are not real restaurant orders.",
  checkoutNotice:
    "DEMO ONLY: All WhatsApp orders are test orders, not real restaurant orders. Orders are not stored or received.",
} as const;

export const BETA_AUTH_STATUS = {
  enabled: false,
  badge: DEMO_SITE_STATUS.badge,
  title: "Accounts Unavailable in Demo",
  message:
    "Sign in and account registration are disabled in this public Demo. You can test the order flow using Guest Checkout.",
} as const;

export const BETA_CONTACT_STATUS = {
  enabled: false,
  canSubmit: false,
  title: "Contact Form Unavailable in Demo",
  message:
    "Direct contact messaging is disabled in this public Demo because no backend is connected. To test ordering, use the Cart & WhatsApp test checkout.",
  buttonLabel: "Messaging Disabled in Demo",
} as const;

export function clearLegacyAuthStorage(
  storage?: Pick<Storage, "removeItem"> | null
): void {
  const target =
    storage !== undefined
      ? storage
      : typeof window !== "undefined"
        ? window.localStorage
        : null;
  if (!target) return;

  for (const key of LEGACY_AUTH_STORAGE_KEYS) {
    try {
      target.removeItem(key);
    } catch {
      // ignore storage errors when disabled
    }
  }
}
