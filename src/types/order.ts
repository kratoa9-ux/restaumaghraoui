export type OrderStatus =
  | "pending_whatsapp"
  | "confirmed"
  | "preparing"
  | "out_for_delivery"
  | "completed"
  | "cancelled";

export const TERMINAL_ORDER_STATUSES: ReadonlySet<OrderStatus> = new Set([
  "completed",
  "cancelled",
]);

export const ALLOWED_ORDER_STATUS_TRANSITIONS: Record<
  OrderStatus,
  readonly OrderStatus[]
> = {
  pending_whatsapp: ["confirmed", "cancelled"],
  confirmed: ["preparing", "cancelled"],
  preparing: ["out_for_delivery", "cancelled"],
  out_for_delivery: ["completed", "cancelled"],
  completed: [],
  cancelled: [],
};

export function isValidOrderStatusTransition(
  fromStatus: OrderStatus,
  toStatus: OrderStatus
): boolean {
  return ALLOWED_ORDER_STATUS_TRANSITIONS[fromStatus]?.includes(toStatus) ?? false;
}

export type OrderItem = {
  itemId: string;
  name: string;
  unitPrice: number;
  quantity: number;
  lineTotal: number;
};

export type OrderCustomer = {
  name: string;
  phone: string;
  address: string;
};

export type Order = {
  id: string;
  restaurantId: string;
  orderRef: string;
  items: OrderItem[];
  subtotal: number;
  deliveryFee: number;
  total: number;
  customer: OrderCustomer;
  status: OrderStatus;
  createdAt: string;
  updatedAt: string;
};
