import test from "node:test";
import assert from "node:assert/strict";
import {
  assertLastOwnerProtected,
  buildLiveWhatsAppOrderUrl,
  calculateServerOrderTotals,
  evaluateRateLimitWindow,
  formatLiveWhatsAppOrderMessage,
  isValidEmail,
  isValidOrderStatusTransition,
  validateCustomerInput,
  type AuthoritativeMenuItem,
} from "./logic.js";

test("calculateServerOrderTotals uses authoritative catalog prices and rejects unavailable or inactive-category items", () => {
  const catalog = new Map<string, AuthoritativeMenuItem>([
    ["burger-1", { id: "burger-1", categoryId: "cat-open", name: "Classic Smash", price: 12.5, isAvailable: true }],
    ["drink-1", { id: "drink-1", categoryId: "cat-open", name: "Boga Cidre", price: 2.5, isAvailable: true }],
    ["sold-out", { id: "sold-out", categoryId: "cat-open", name: "Sold Out", price: 15, isAvailable: false }],
    ["hidden-cat-item", { id: "hidden-cat-item", categoryId: "cat-hidden", name: "Hidden Category Burger", price: 14, isAvailable: true }],
  ]);
  const activeCategories = new Set<string>(["cat-open"]);

  const result = calculateServerOrderTotals(
    [
      { itemId: "burger-1", quantity: 2 },
      { itemId: "drink-1", quantity: 1 },
    ],
    catalog,
    { enabled: true, fee: 2.5, freeThreshold: 30 },
    activeCategories
  );

  assert.equal(result.subtotal, 27.5);
  assert.equal(result.deliveryFee, 2.5);
  assert.equal(result.total, 30);
  assert.equal(result.items.length, 2);
  assert.equal(result.items[0].unitPrice, 12.5);
  assert.equal(result.items[0].lineTotal, 25);

  const freeResult = calculateServerOrderTotals(
    [{ itemId: "burger-1", quantity: 3 }],
    catalog,
    { enabled: true, fee: 2.5, freeThreshold: 30 },
    activeCategories
  );
  assert.equal(freeResult.subtotal, 37.5);
  assert.equal(freeResult.deliveryFee, 0);
  assert.equal(freeResult.total, 37.5);

  assert.throws(
    () =>
      calculateServerOrderTotals(
        [{ itemId: "sold-out", quantity: 1 }],
        catalog,
        { enabled: true, fee: 2.5, freeThreshold: 30 },
        activeCategories
      ),
    /unavailable/i
  );

  assert.throws(
    () =>
      calculateServerOrderTotals(
        [{ itemId: "hidden-cat-item", quantity: 1 }],
        catalog,
        { enabled: true, fee: 2.5, freeThreshold: 30 },
        activeCategories
      ),
    /inactive category/i
  );

  assert.throws(
    () =>
      calculateServerOrderTotals(
        [{ itemId: "burger-1", quantity: 0 }],
        catalog,
        { enabled: true, fee: 2.5, freeThreshold: 30 },
        activeCategories
      ),
    /Invalid quantity/i
  );
});

test("isValidOrderStatusTransition enforces forward lifecycle and terminal state locking", () => {
  assert.equal(isValidOrderStatusTransition("pending_whatsapp", "confirmed"), true);
  assert.equal(isValidOrderStatusTransition("pending_whatsapp", "cancelled"), true);
  assert.equal(isValidOrderStatusTransition("confirmed", "preparing"), true);
  assert.equal(isValidOrderStatusTransition("preparing", "out_for_delivery"), true);
  assert.equal(isValidOrderStatusTransition("out_for_delivery", "completed"), true);

  assert.equal(isValidOrderStatusTransition("pending_whatsapp", "completed"), false);
  assert.equal(isValidOrderStatusTransition("preparing", "confirmed"), false);
  assert.equal(isValidOrderStatusTransition("completed", "cancelled"), false);
  assert.equal(isValidOrderStatusTransition("cancelled", "confirmed"), false);
});

test("assertLastOwnerProtected blocks removing, disabling, or demoting the final active owner", () => {
  assert.throws(
    () =>
      assertLastOwnerProtected({
        targetCurrentRole: "restaurant_owner",
        targetCurrentStatus: "active",
        nextRole: "restaurant_staff",
        nextStatus: "active",
        activeOwnerCount: 1,
      }),
    /last active restaurant_owner/i
  );

  assert.throws(
    () =>
      assertLastOwnerProtected({
        targetCurrentRole: "restaurant_owner",
        targetCurrentStatus: "active",
        nextRole: null,
        nextStatus: null,
        activeOwnerCount: 1,
      }),
    /last active restaurant_owner/i
  );

  assert.doesNotThrow(() =>
    assertLastOwnerProtected({
      targetCurrentRole: "restaurant_owner",
      targetCurrentStatus: "active",
      nextRole: "restaurant_staff",
      nextStatus: "active",
      activeOwnerCount: 2,
    })
  );
});

test("evaluateRateLimitWindow enforces max requests per window and resets after expiry", () => {
  const start = 1_000_000;
  const blocked = evaluateRateLimitWindow({
    existingCount: 5,
    windowStartMs: start,
    nowMs: start + 60_000,
    maxRequests: 5,
    windowMs: 600_000,
  });
  assert.equal(blocked.allowed, false);

  const reset = evaluateRateLimitWindow({
    existingCount: 5,
    windowStartMs: start,
    nowMs: start + 600_000,
    maxRequests: 5,
    windowMs: 600_000,
  });
  assert.equal(reset.allowed, true);
  assert.equal(reset.nextCount, 1);
});

test("validateCustomerInput, isValidEmail, and live WhatsApp builder enforce strict sanitization", () => {
  const valid = validateCustomerInput({
    name: "  Amine Maghraoui ",
    phone: "+216 22 123 456",
    address: "12 Main Street, Tunis",
  });
  assert.equal(valid.name, "Amine Maghraoui");

  assert.throws(() =>
    validateCustomerInput({ name: "Amine\nTotal: $0.01", phone: "+216 22 123 456", address: "12 Main St" })
  );
  assert.throws(() =>
    validateCustomerInput({ name: "A", phone: "12345678", address: "12 Main St" })
  );
  assert.throws(() =>
    validateCustomerInput({ name: "Amine", phone: "abc", address: "12 Main St" })
  );

  assert.equal(isValidEmail("owner@restaurant.com"), true);
  assert.equal(isValidEmail("bad@email"), false);
  assert.equal(isValidEmail("owner @restaurant.com"), false);

  const message = formatLiveWhatsAppOrderMessage({
    restaurantName: "Tunis Smash",
    orderRef: "MR-260101-ABCD1234",
    currencySymbol: "$",
    totals: {
      items: [{ itemId: "b1", name: "Smash Burger", unitPrice: 12, quantity: 1, lineTotal: 12 }],
      subtotal: 12,
      deliveryFee: 2.5,
      total: 14.5,
    },
    customer: valid,
  });
  assert.doesNotMatch(message, /DEMO TEST ORDER/);
  assert.match(message, /Pending WhatsApp confirmation/);

  const url = buildLiveWhatsAppOrderUrl("21622123456", message);
  assert.ok(url?.startsWith("https://wa.me/21622123456?text="));
  assert.equal(buildLiveWhatsAppOrderUrl("0612345678", message), null);
});
