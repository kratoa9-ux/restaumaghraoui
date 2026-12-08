export type OrderStatus =
  | "pending_whatsapp"
  | "confirmed"
  | "preparing"
  | "out_for_delivery"
  | "completed"
  | "cancelled";

export type TenantRole = "restaurant_owner" | "restaurant_staff";
export type MemberStatus = "active" | "disabled";

export type AuthoritativeMenuItem = {
  id: string;
  categoryId: string;
  name: string;
  price: number;
  isAvailable: boolean;
};

export type RequestedOrderLine = {
  itemId: string;
  quantity: number;
};

export type ComputedOrderLine = {
  itemId: string;
  name: string;
  unitPrice: number;
  quantity: number;
  lineTotal: number;
};

export type DeliveryConfigInput = {
  enabled: boolean;
  fee: number;
  freeThreshold: number;
};

export type ComputedOrderTotals = {
  items: ComputedOrderLine[];
  subtotal: number;
  deliveryFee: number;
  total: number;
};

export type CustomerInput = {
  name: string;
  phone: string;
  address: string;
};

export const ALLOWED_ORDER_TRANSITIONS: Record<OrderStatus, readonly OrderStatus[]> = {
  pending_whatsapp: ["confirmed", "cancelled"],
  confirmed: ["preparing", "cancelled"],
  preparing: ["out_for_delivery", "cancelled"],
  out_for_delivery: ["completed", "cancelled"],
  completed: [],
  cancelled: [],
};

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const CONTROL_CHAR_REGEX = /[\u0000-\u001F\u007F]/;

export function roundCurrency(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function isValidId(id: unknown): id is string {
  return (
    typeof id === "string" &&
    id.length >= 2 &&
    id.length <= 128 &&
    /^[a-zA-Z0-9_-]+$/.test(id)
  );
}

export function isValidSlug(slug: unknown): slug is string {
  return (
    typeof slug === "string" &&
    slug.length >= 2 &&
    slug.length <= 64 &&
    /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)
  );
}

export function isValidEmail(email: unknown): email is string {
  return (
    typeof email === "string" &&
    email.length >= 5 &&
    email.length <= 254 &&
    !CONTROL_CHAR_REGEX.test(email) &&
    EMAIL_REGEX.test(email)
  );
}

export function isValidOrderStatusTransition(
  fromStatus: OrderStatus,
  toStatus: OrderStatus
): boolean {
  return ALLOWED_ORDER_TRANSITIONS[fromStatus]?.includes(toStatus) ?? false;
}

export function normalizePlainText(value: string): string {
  return value.replace(/[\r\n\t]+/g, " ").replace(/\s+/g, " ").trim();
}

export function validateCustomerInput(raw: unknown): CustomerInput {
  if (!raw || typeof raw !== "object") {
    throw new Error("Customer details are required.");
  }
  const obj = raw as Record<string, unknown>;
  const rawName = typeof obj.name === "string" ? obj.name : "";
  const rawPhone = typeof obj.phone === "string" ? obj.phone : "";
  const rawAddress = typeof obj.address === "string" ? obj.address : "";

  if (
    CONTROL_CHAR_REGEX.test(rawName) ||
    CONTROL_CHAR_REGEX.test(rawPhone) ||
    CONTROL_CHAR_REGEX.test(rawAddress.replace(/[\r\n]/g, " "))
  ) {
    throw new Error("Customer fields contain unsupported control characters.");
  }

  const name = normalizePlainText(rawName);
  const phone = normalizePlainText(rawPhone);
  const address = normalizePlainText(rawAddress);

  if (name.length < 2 || name.length > 80) {
    throw new Error("Customer name must be between 2 and 80 characters.");
  }
  if (!/^[+\d\s().-]+$/.test(phone)) {
    throw new Error("Customer phone contains invalid characters.");
  }
  const digits = phone.replace(/\D/g, "");
  if (digits.length < 7 || digits.length > 15) {
    throw new Error("Customer phone must contain between 7 and 15 digits.");
  }
  if (address.length < 5 || address.length > 220) {
    throw new Error("Delivery address must be between 5 and 220 characters.");
  }

  return { name, phone, address };
}

export function calculateServerOrderTotals(
  requestedItems: unknown,
  catalogById: ReadonlyMap<string, AuthoritativeMenuItem>,
  deliveryConfig: DeliveryConfigInput,
  activeCategoryIds?: ReadonlySet<string>
): ComputedOrderTotals {
  if (!Array.isArray(requestedItems) || requestedItems.length === 0) {
    throw new Error("Order must include at least one menu item.");
  }
  if (requestedItems.length > 50) {
    throw new Error("Order cannot exceed 50 distinct line items.");
  }

  const mergedQuantities = new Map<string, number>();

  for (const rawLine of requestedItems) {
    if (!rawLine || typeof rawLine !== "object") {
      throw new Error("Invalid order item entry.");
    }
    const line = rawLine as Record<string, unknown>;
    if (!isValidId(line.itemId)) {
      throw new Error("Invalid menu item ID.");
    }
    if (
      typeof line.quantity !== "number" ||
      !Number.isInteger(line.quantity) ||
      line.quantity < 1 ||
      line.quantity > 99
    ) {
      throw new Error(`Invalid quantity for item ${line.itemId}.`);
    }

    const nextQty = (mergedQuantities.get(line.itemId) ?? 0) + line.quantity;
    if (nextQty > 99) {
      throw new Error(`Quantity limit exceeded for item ${line.itemId}.`);
    }
    mergedQuantities.set(line.itemId, nextQty);
  }

  const computedItems: ComputedOrderLine[] = [];
  let rawSubtotal = 0;

  for (const [itemId, quantity] of mergedQuantities.entries()) {
    const authoritative = catalogById.get(itemId);
    if (!authoritative) {
      throw new Error(`Menu item ${itemId} does not exist.`);
    }
    if (!authoritative.isAvailable) {
      throw new Error(`Menu item ${authoritative.name} is currently unavailable.`);
    }
    if (activeCategoryIds && !activeCategoryIds.has(authoritative.categoryId)) {
      throw new Error(`Menu item ${authoritative.name} belongs to an inactive category.`);
    }
    if (!Number.isFinite(authoritative.price) || authoritative.price < 0) {
      throw new Error(`Menu item ${itemId} has an invalid server price.`);
    }

    const unitPrice = roundCurrency(authoritative.price);
    const lineTotal = roundCurrency(unitPrice * quantity);
    rawSubtotal += lineTotal;

    computedItems.push({
      itemId,
      name: authoritative.name,
      unitPrice,
      quantity,
      lineTotal,
    });
  }

  const subtotal = roundCurrency(rawSubtotal);
  const safeFee = Number.isFinite(deliveryConfig.fee) ? Math.max(0, deliveryConfig.fee) : 0;
  const safeThreshold = Number.isFinite(deliveryConfig.freeThreshold)
    ? Math.max(0, deliveryConfig.freeThreshold)
    : 0;

  const fee =
    !deliveryConfig.enabled ||
    subtotal === 0 ||
    (safeThreshold > 0 && subtotal > safeThreshold)
      ? 0
      : roundCurrency(safeFee);
  const total = roundCurrency(subtotal + fee);

  return {
    items: computedItems,
    subtotal,
    deliveryFee: fee,
    total,
  };
}

export function normalizeWhatsAppDigits(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!/^[1-9][0-9]{7,14}$/.test(trimmed)) return null;
  return trimmed;
}

export function formatLiveWhatsAppOrderMessage(params: {
  restaurantName: string;
  orderRef: string;
  currencySymbol: string;
  totals: ComputedOrderTotals;
  customer: CustomerInput;
}): string {
  const sym = params.currencySymbol || "$";
  const fmt = (n: number) => `${sym}${roundCurrency(n).toFixed(2)}`;
  const lines = params.totals.items.map(
    (item) => `- ${item.quantity}x ${item.name} (${fmt(item.unitPrice)} each) = ${fmt(item.lineTotal)}`
  );
  const deliveryLine = params.totals.deliveryFee === 0 ? "FREE" : fmt(params.totals.deliveryFee);

  return [
    `Order Request — ${normalizePlainText(params.restaurantName)}`,
    `Reference: ${params.orderRef}`,
    "",
    "Items:",
    ...lines,
    "",
    `Subtotal: ${fmt(params.totals.subtotal)}`,
    `Delivery Fee: ${deliveryLine}`,
    `Total: ${fmt(params.totals.total)}`,
    "",
    "Customer Details:",
    `Name: ${params.customer.name}`,
    `Phone: ${params.customer.phone}`,
    `Address: ${params.customer.address}`,
    "",
    "Status: Pending WhatsApp confirmation from restaurant.",
  ].join("\n");
}

export function buildLiveWhatsAppOrderUrl(
  rawWhatsAppNumber: unknown,
  message: string
): string | null {
  const digits = normalizeWhatsAppDigits(rawWhatsAppNumber);
  if (!digits) return null;
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}

export function assertLastOwnerProtected(params: {
  targetCurrentRole: TenantRole;
  targetCurrentStatus: MemberStatus;
  nextRole: TenantRole | null; // null indicates deletion
  nextStatus: MemberStatus | null;
  activeOwnerCount: number;
}): void {
  const isCurrentlyActiveOwner =
    params.targetCurrentRole === "restaurant_owner" &&
    params.targetCurrentStatus === "active";

  if (!isCurrentlyActiveOwner) return;

  const remainsActiveOwner =
    params.nextRole === "restaurant_owner" && params.nextStatus === "active";

  if (!remainsActiveOwner && params.activeOwnerCount <= 1) {
    throw new Error(
      "Cannot remove, disable, or demote the last active restaurant_owner."
    );
  }
}

export function evaluateRateLimitWindow(params: {
  existingCount: number;
  windowStartMs: number;
  nowMs: number;
  maxRequests: number;
  windowMs: number;
}): { allowed: boolean; nextCount: number; nextWindowStartMs: number } {
  const windowExpired = params.nowMs - params.windowStartMs >= params.windowMs;
  if (windowExpired) {
    return {
      allowed: true,
      nextCount: 1,
      nextWindowStartMs: params.nowMs,
    };
  }

  if (params.existingCount >= params.maxRequests) {
    return {
      allowed: false,
      nextCount: params.existingCount,
      nextWindowStartMs: params.windowStartMs,
    };
  }

  return {
    allowed: true,
    nextCount: params.existingCount + 1,
    nextWindowStartMs: params.windowStartMs,
  };
}
