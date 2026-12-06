import test from "node:test";
import assert from "node:assert/strict";
import {
  DELIVERY_FEE,
  FREE_DELIVERY_THRESHOLD,
  buildWhatsAppOrderUrl,
  calculateOrderTotals,
  formatCurrency,
  formatWhatsAppOrderMessage,
  generateOrderReference,
  isValidWhatsAppNumber,
  normalizeWhatsAppNumber,
  validateOrderInput,
} from "./order.ts";

test("calculateOrderTotals returns zeroed totals for empty cart", () => {
  const totals = calculateOrderTotals([]);
  assert.deepEqual(totals, {
    subtotal: 0,
    deliveryFee: 0,
    total: 0,
    itemCount: 0,
    freeDeliveryRemaining: 0,
  });
});

test("calculateOrderTotals computes freeDeliveryRemaining for small orders", () => {
  const totals = calculateOrderTotals([{ price: 13.9, quantity: 1 }]);
  assert.equal(totals.subtotal, 13.9);
  assert.equal(totals.deliveryFee, DELIVERY_FEE);
  assert.equal(totals.total, 16.4);
  assert.equal(totals.itemCount, 1);
  assert.equal(totals.freeDeliveryRemaining, 16.1);
});

test("calculateOrderTotals applies delivery fee at or below free threshold", () => {
  const totals = calculateOrderTotals([
    { price: 13.9, quantity: 2 },
    { price: 2.2, quantity: 1 },
  ]);
  assert.equal(totals.subtotal, FREE_DELIVERY_THRESHOLD);
  assert.equal(totals.deliveryFee, DELIVERY_FEE);
  assert.equal(totals.total, 32.5);
  assert.equal(totals.itemCount, 3);
  assert.equal(totals.freeDeliveryRemaining, 0);
});

test("calculateOrderTotals waives delivery fee strictly above free threshold and avoids float drift", () => {
  const totals = calculateOrderTotals([
    { price: 13.9, quantity: 2 },
    { price: 2.5, quantity: 1 },
  ]);
  assert.equal(totals.subtotal, 30.3);
  assert.equal(totals.deliveryFee, 0);
  assert.equal(totals.total, 30.3);
  assert.equal(totals.itemCount, 3);
  assert.equal(totals.freeDeliveryRemaining, 0);
});

test("calculateOrderTotals clamps invalid quantities, NaN, and negative prices safely", () => {
  const totals = calculateOrderTotals([
    { price: 10.5, quantity: 1.9 },
    { price: -5, quantity: 3 },
    { price: 4.5, quantity: -2 },
    { price: Number.NaN, quantity: Number.POSITIVE_INFINITY },
  ]);
  assert.equal(totals.subtotal, 10.5);
  assert.equal(totals.deliveryFee, DELIVERY_FEE);
  assert.equal(totals.total, 13);
  assert.equal(totals.itemCount, 4);
});

test("formatCurrency formats numbers to two decimal places", () => {
  assert.equal(formatCurrency(12), "$12.00");
  assert.equal(formatCurrency(13.9), "$13.90");
  assert.equal(formatCurrency(Number.NaN), "$0.00");
});

test("validateOrderInput accepts valid guest customer details and trims whitespace", () => {
  const result = validateOrderInput({
    customerName: "  Amine Ben Ali  ",
    phone: " +216 22 123 456 ",
    address: " 12 Avenue Habib Bourguiba, Tunis ",
  });

  assert.equal(result.valid, true);
  assert.deepEqual(result.errors, {});
  assert.deepEqual(result.sanitized, {
    customerName: "Amine Ben Ali",
    phone: "+216 22 123 456",
    address: "12 Avenue Habib Bourguiba, Tunis",
  });
});

test("validateOrderInput rejects whitespace-only fields", () => {
  const result = validateOrderInput({
    customerName: "   ",
    phone: "   ",
    address: "   ",
  });

  assert.equal(result.valid, false);
  assert.equal(result.errors.customerName, "Please enter your name.");
  assert.equal(result.errors.phone, "Please enter your phone number.");
  assert.equal(result.errors.address, "Please enter your delivery address.");
});

test("validateOrderInput rejects too-short or overly-long fields", () => {
  const shortResult = validateOrderInput({
    customerName: "A",
    phone: "123456",
    address: "Rue",
  });
  assert.equal(shortResult.valid, false);
  assert.ok(shortResult.errors.customerName);
  assert.ok(shortResult.errors.phone);
  assert.ok(shortResult.errors.address);

  const longResult = validateOrderInput({
    customerName: "A".repeat(81),
    phone: "1".repeat(16),
    address: "B".repeat(301),
  });
  assert.equal(longResult.valid, false);
  assert.ok(longResult.errors.customerName);
  assert.ok(longResult.errors.phone);
  assert.ok(longResult.errors.address);
});

test("validateOrderInput rejects letters in phone number", () => {
  const result = validateOrderInput({
    customerName: "Sami",
    phone: "22-abc-4567",
    address: "10 Main Street",
  });

  assert.equal(result.valid, false);
  assert.ok(result.errors.phone);
  assert.equal(result.errors.customerName, undefined);
  assert.equal(result.errors.address, undefined);
});

test("generateOrderReference produces expected format and distinct values", () => {
  const fixedDate = new Date(Date.UTC(2026, 11, 6));
  const refs = new Set<string>();
  for (let i = 0; i < 50; i++) {
    const ref = generateOrderReference(fixedDate);
    assert.match(ref, /^MR-261206-[A-Z0-9]{6}$/);
    refs.add(ref);
  }
  assert.equal(refs.size, 50);
});

test("normalizeWhatsAppNumber enforces international digits-only format and rejects invalid values", () => {
  assert.equal(normalizeWhatsAppNumber("21622123456"), "21622123456");
  assert.equal(normalizeWhatsAppNumber("+216 22 123 456"), "21622123456");
  assert.equal(normalizeWhatsAppNumber("00216-22-123-456"), "21622123456");
  assert.equal(normalizeWhatsAppNumber("0612345678"), null);
  assert.equal(normalizeWhatsAppNumber("216abc123456"), null);
  assert.equal(normalizeWhatsAppNumber(""), null);
  assert.equal(normalizeWhatsAppNumber("12345"), null);
  assert.equal(normalizeWhatsAppNumber(undefined), null);
  assert.equal(isValidWhatsAppNumber("21622123456"), true);
  assert.equal(isValidWhatsAppNumber("0612345678"), false);
});

test("formatWhatsAppOrderMessage and buildWhatsAppOrderUrl include all required fields and URL-encode special chars", () => {
  const items = [
    { name: "Black Sesame Melt", price: 13.9, quantity: 2 },
    { name: "Fries & Shake Combo", price: 4.5, quantity: 1 },
  ];
  const totals = calculateOrderTotals(items);
  const message = formatWhatsAppOrderMessage({
    orderRef: "MR-261206-ABC123",
    items,
    totals,
    customer: {
      customerName: "Nadia & Ali",
      phone: "+216 55 111 222",
      address: "5 Seaside Ave #3, Floor 2?",
    },
  });

  assert.match(message, /\[DEMO TEST ORDER — NOT A REAL RESTAURANT ORDER\]/);
  assert.match(message, /Test Order Ref: MR-261206-ABC123/);
  assert.match(message, /2x Black Sesame Melt \(\$13\.90 each\) = \$27\.80/);
  assert.match(message, /1x Fries & Shake Combo \(\$4\.50 each\) = \$4\.50/);
  assert.match(message, /Subtotal: \$32\.30/);
  assert.match(message, /Delivery Fee: FREE/);
  assert.match(message, /Total: \$32\.30/);
  assert.match(message, /Name: Nadia & Ali/);
  assert.match(message, /Phone: \+216 55 111 222/);
  assert.match(message, /Address: 5 Seaside Ave #3, Floor 2\?/);
  assert.match(message, /Public demo test order only/i);

  const url = buildWhatsAppOrderUrl("+216 22 123 456", message);
  assert.ok(url);
  assert.ok(url.startsWith("https://wa.me/21622123456?text="));
  assert.ok(!url.includes("https://wa.me/+"));
  assert.ok(!url.split("?text=")[0].includes(" "));
  const encodedQuery = url.split("?text=")[1];
  assert.ok(encodedQuery.includes("%26"));
  assert.ok(encodedQuery.includes("%23"));
  assert.ok(encodedQuery.includes("%3F"));
  assert.equal(decodeURIComponent(encodedQuery), message);
  assert.equal(buildWhatsAppOrderUrl("", message), null);
  assert.equal(buildWhatsAppOrderUrl("0612345678", message), null);
});
