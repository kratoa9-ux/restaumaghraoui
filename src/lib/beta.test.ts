import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  BETA_AUTH_STATUS,
  BETA_CONTACT_STATUS,
  DEMO_SITE_STATUS,
  LEGACY_AUTH_STORAGE_KEYS,
  clearLegacyAuthStorage,
} from "./beta.ts";
import { buildWhatsAppOrderUrl, getWhatsAppConfigStatus } from "./order.ts";

const SRC_ROOT = resolve(process.cwd(), "src");

test("DEMO_SITE_STATUS and BETA_AUTH_STATUS label public demo and clearLegacyAuthStorage removes legacy keys only", () => {
  assert.equal(DEMO_SITE_STATUS.isDemo, true);
  assert.equal(DEMO_SITE_STATUS.badge, "DEMO");
  assert.match(DEMO_SITE_STATUS.bannerMessage, /DEMO/i);
  assert.match(DEMO_SITE_STATUS.bannerMessage, /test orders/i);
  assert.match(DEMO_SITE_STATUS.bannerMessage, /not real restaurant orders/i);

  assert.equal(BETA_AUTH_STATUS.enabled, false);
  assert.match(BETA_AUTH_STATUS.message, /disabled in this public Demo/i);

  const backing = new Map<string, string>([
    ["maghraoui_users", JSON.stringify([{ email: "test@example.com", password: "secret" }])],
    ["maghraoui_current_user", JSON.stringify({ id: "1", name: "Test" })],
    ["maghraoui_cart", JSON.stringify([{ id: 0, quantity: 1 }])],
  ]);

  const mockStorage = {
    removeItem(key: string) {
      backing.delete(key);
    },
  };

  clearLegacyAuthStorage(mockStorage);

  for (const key of LEGACY_AUTH_STORAGE_KEYS) {
    assert.equal(backing.has(key), false);
  }
  assert.equal(backing.has("maghraoui_cart"), true);
});

test("AuthModal and App contain no hardcoded demo credentials or localStorage user persistence", () => {
  const authModalSrc = readFileSync(resolve(SRC_ROOT, "components/AuthModal.tsx"), "utf8");
  const appSrc = readFileSync(resolve(SRC_ROOT, "App.tsx"), "utf8");

  assert.doesNotMatch(authModalSrc, /password123|snoop@maghraoui\.com|DEFAULT_USERS/);
  assert.doesNotMatch(authModalSrc, /localStorage\.setItem/);
  assert.doesNotMatch(authModalSrc, /onSuccess/);
  assert.match(authModalSrc, /BETA_AUTH_STATUS/);

  assert.doesNotMatch(appSrc, /getStoredUser|saveStoredUser|handleAuthSuccess/);
  assert.match(appSrc, /clearLegacyAuthStorage/);
  assert.doesNotMatch(appSrc, /Order .* received!/i);
});

test("getWhatsAppConfigStatus reports explicit errors for missing or invalid VITE_WHATSAPP_NUMBER", () => {
  const missing = getWhatsAppConfigStatus(undefined);
  assert.equal(missing.configured, false);
  assert.equal(missing.valid, false);
  assert.equal(missing.normalized, null);
  assert.match(missing.error ?? "", /VITE_WHATSAPP_NUMBER/);

  const empty = getWhatsAppConfigStatus("   ");
  assert.equal(empty.configured, false);
  assert.equal(empty.valid, false);

  const localZero = getWhatsAppConfigStatus("0612345678");
  assert.equal(localZero.configured, true);
  assert.equal(localZero.valid, false);
  assert.equal(localZero.normalized, null);
  assert.match(localZero.error ?? "", /invalid/i);

  const letters = getWhatsAppConfigStatus("216abc123456");
  assert.equal(letters.configured, true);
  assert.equal(letters.valid, false);

  const valid = getWhatsAppConfigStatus("21622123456");
  assert.equal(valid.configured, true);
  assert.equal(valid.valid, true);
  assert.equal(valid.normalized, "21622123456");
  assert.equal(valid.error, null);

  assert.equal(buildWhatsAppOrderUrl(undefined, "hello"), null);
  assert.equal(buildWhatsAppOrderUrl("0612345678", "hello"), null);
});

test("CartDrawer reads WhatsApp number exclusively from VITE_WHATSAPP_NUMBER and displays demo test-order notice", () => {
  const drawerSrc = readFileSync(resolve(SRC_ROOT, "components/CartDrawer.tsx"), "utf8");
  assert.match(drawerSrc, /import\.meta\.env\.VITE_WHATSAPP_NUMBER/);
  assert.match(drawerSrc, /getWhatsAppConfigStatus/);
  assert.match(drawerSrc, /DEMO_SITE_STATUS/);
  assert.doesNotMatch(drawerSrc, /wa\.me\/\d/);
  assert.doesNotMatch(drawerSrc, /Order Confirmed!|Order Received!/);
});

test("Sections renders public DEMO banner, disables Contact form, and Hero removes placeholder social links", () => {
  assert.equal(BETA_CONTACT_STATUS.enabled, false);
  assert.equal(BETA_CONTACT_STATUS.canSubmit, false);

  const sectionsSrc = readFileSync(resolve(SRC_ROOT, "components/Sections.tsx"), "utf8");
  const heroSrc = readFileSync(resolve(SRC_ROOT, "components/Hero.tsx"), "utf8");

  assert.match(sectionsSrc, /DEMO_SITE_STATUS/);
  assert.match(sectionsSrc, /BETA_CONTACT_STATUS/);
  assert.doesNotMatch(sectionsSrc, /Message sent — thank you/);
  assert.doesNotMatch(sectionsSrc, /setSent\(true\)/);

  assert.doesNotMatch(heroSrc, /href="#"/);
});
