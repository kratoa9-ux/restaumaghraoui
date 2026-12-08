import type { CartItem } from "../types/index.ts";

export const DELIVERY_FEE = 2.5;
export const FREE_DELIVERY_THRESHOLD = 30;
export const DEFAULT_RESTAURANT_NAME = "Maghraoui Restau — Big Burger";

export type OrderTotals = {
  subtotal: number;
  deliveryFee: number;
  total: number;
  itemCount: number;
  freeDeliveryRemaining: number;
};

export type CustomerOrderInput = {
  customerName: string;
  phone: string;
  address: string;
};

export type OrderValidationErrors = Partial<Record<keyof CustomerOrderInput, string>>;

export type OrderValidationResult = {
  valid: boolean;
  errors: OrderValidationErrors;
  sanitized: CustomerOrderInput;
};

export function roundCurrency(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function formatCurrency(value: number, currencySymbol = "$"): string {
  return `${currencySymbol}${roundCurrency(value).toFixed(2)}`;
}

export function calculateOrderTotals(
  items: ReadonlyArray<Pick<CartItem, "price" | "quantity">>,
  deliveryConfig: { enabled: boolean; fee: number; freeThreshold: number } = {
    enabled: true,
    fee: DELIVERY_FEE,
    freeThreshold: FREE_DELIVERY_THRESHOLD,
  }
): OrderTotals {
  let rawSubtotal = 0;
  let itemCount = 0;

  for (const item of items) {
    const qty = Number.isFinite(item.quantity) ? Math.max(0, Math.floor(item.quantity)) : 0;
    const price = Number.isFinite(item.price) ? Math.max(0, item.price) : 0;
    rawSubtotal += price * qty;
    itemCount += qty;
  }

  const subtotal = roundCurrency(rawSubtotal);
  const safeFee = Number.isFinite(deliveryConfig.fee) ? Math.max(0, deliveryConfig.fee) : 0;
  const safeThreshold = Number.isFinite(deliveryConfig.freeThreshold)
    ? Math.max(0, deliveryConfig.freeThreshold)
    : 0;
  const deliveryFee =
    !deliveryConfig.enabled || subtotal === 0 || (safeThreshold > 0 && subtotal > safeThreshold)
      ? 0
      : roundCurrency(safeFee);
  const total = roundCurrency(subtotal + deliveryFee);
  const freeDeliveryRemaining =
    !deliveryConfig.enabled ||
    subtotal === 0 ||
    safeThreshold === 0 ||
    subtotal > safeThreshold
      ? 0
      : roundCurrency(safeThreshold - subtotal);

  return {
    subtotal,
    deliveryFee,
    total,
    itemCount,
    freeDeliveryRemaining,
  };
}

export function validateOrderInput(input: CustomerOrderInput): OrderValidationResult {
  const customerName = input.customerName.trim();
  const phone = input.phone.trim();
  const address = input.address.trim();

  const errors: OrderValidationErrors = {};

  if (!customerName) {
    errors.customerName = "Please enter your name.";
  } else if (customerName.length < 2) {
    errors.customerName = "Name must be at least 2 characters.";
  } else if (customerName.length > 80) {
    errors.customerName = "Name must be 80 characters or fewer.";
  }

  if (!phone) {
    errors.phone = "Please enter your phone number.";
  } else if (!/^[+\d\s().-]+$/.test(phone)) {
    errors.phone = "Phone number can only include digits, +, spaces, dashes, and parentheses.";
  } else {
    const digitsOnly = phone.replace(/\D/g, "");
    if (digitsOnly.length < 7 || digitsOnly.length > 15) {
      errors.phone = "Please enter a valid phone number (7 to 15 digits).";
    }
  }

  if (!address) {
    errors.address = "Please enter your delivery address.";
  } else if (address.length < 5) {
    errors.address = "Delivery address must be at least 5 characters.";
  } else if (address.length > 300) {
    errors.address = "Delivery address must be 300 characters or fewer.";
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
    sanitized: {
      customerName,
      phone,
      address,
    },
  };
}

const REF_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export function generateOrderReference(now: Date = new Date()): string {
  const yy = String(now.getUTCFullYear()).slice(-2);
  const mm = String(now.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(now.getUTCDate()).padStart(2, "0");

  const bytes = new Uint8Array(6);
  if (typeof globalThis.crypto !== "undefined" && typeof globalThis.crypto.getRandomValues === "function") {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }

  let suffix = "";
  for (let i = 0; i < bytes.length; i++) {
    suffix += REF_ALPHABET[bytes[i] % REF_ALPHABET.length];
  }

  return `MR-${yy}${mm}${dd}-${suffix}`;
}

export function normalizeWhatsAppNumber(rawNumber: string | undefined | null): string | null {
  if (!rawNumber) return null;
  const trimmed = rawNumber.trim();
  if (!trimmed || !/^[+\d\s().-]+$/.test(trimmed)) {
    return null;
  }
  let digits = trimmed.replace(/\D/g, "");
  if (digits.startsWith("00") && digits.length > 9) {
    digits = digits.slice(2);
  }
  // International E.164 numbers never start with 0 and contain 7 to 15 digits
  if (digits.startsWith("0") || digits.length < 7 || digits.length > 15) {
    return null;
  }
  return digits;
}

export function isValidWhatsAppNumber(rawNumber: string | undefined | null): boolean {
  return normalizeWhatsAppNumber(rawNumber) !== null;
}

export type WhatsAppConfigStatus = {
  configured: boolean;
  valid: boolean;
  normalized: string | null;
  error: string | null;
};

export function getWhatsAppConfigStatus(
  rawNumber: string | undefined | null
): WhatsAppConfigStatus {
  const trimmed = typeof rawNumber === "string" ? rawNumber.trim() : "";
  if (!trimmed) {
    return {
      configured: false,
      valid: false,
      normalized: null,
      error:
        "WhatsApp destination number is not configured (VITE_WHATSAPP_NUMBER). Set it in your environment variables or copy the order message manually.",
    };
  }

  const normalized = normalizeWhatsAppNumber(trimmed);
  if (!normalized) {
    return {
      configured: true,
      valid: false,
      normalized: null,
      error:
        "WhatsApp destination number (VITE_WHATSAPP_NUMBER) is invalid. Use international digits without + or spaces (7–15 digits, e.g. 21622123456).",
    };
  }

  return {
    configured: true,
    valid: true,
    normalized,
    error: null,
  };
}

export function formatWhatsAppOrderMessage(params: {
  orderRef: string;
  items: ReadonlyArray<Pick<CartItem, "name" | "price" | "quantity">>;
  totals: OrderTotals;
  customer: CustomerOrderInput;
  restaurantName?: string;
}): string {
  const {
    orderRef,
    items,
    totals,
    customer,
    restaurantName = DEFAULT_RESTAURANT_NAME,
  } = params;

  const itemLines = items.map((item) => {
    const qty = Math.max(0, Math.floor(item.quantity));
    const lineTotal = roundCurrency(item.price * qty);
    return `- ${qty}x ${item.name} (${formatCurrency(item.price)} each) = ${formatCurrency(lineTotal)}`;
  });

  const deliveryLine =
    totals.deliveryFee === 0 ? "FREE" : formatCurrency(totals.deliveryFee);

  return [
    `[DEMO TEST ORDER — NOT A REAL RESTAURANT ORDER]`,
    `Demo Store: ${restaurantName}`,
    `Test Order Ref: ${orderRef}`,
    "",
    "Items:",
    ...itemLines,
    "",
    `Subtotal: ${formatCurrency(totals.subtotal)}`,
    `Delivery Fee: ${deliveryLine}`,
    `Total: ${formatCurrency(totals.total)}`,
    "",
    "Test Customer Details:",
    `Name: ${customer.customerName.trim()}`,
    `Phone: ${customer.phone.trim()}`,
    `Address: ${customer.address.trim()}`,
    "",
    "Note: Public demo test order only. Not stored or fulfilled.",
  ].join("\n");
}

export function buildWhatsAppOrderUrl(
  rawWhatsAppNumber: string | undefined | null,
  message: string
): string | null {
  const normalized = normalizeWhatsAppNumber(rawWhatsAppNumber);
  if (!normalized) return null;
  return `https://wa.me/${normalized}?text=${encodeURIComponent(message)}`;
}
