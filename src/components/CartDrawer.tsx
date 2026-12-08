import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import type { CartItem, User } from "../types";
import type { MenuItem, PublicStorefront } from "../types/tenant";
import { gazouzList, friesImg, type Drink } from "../data";
import { DEMO_SITE_STATUS } from "../lib/beta";
import {
  callCreateOrder,
  getAppCheckStatus,
  getSafeFirebaseErrorMessage,
} from "../lib/firebase/client";
import {
  buildWhatsAppOrderUrl,
  calculateOrderTotals,
  formatCurrency,
  formatWhatsAppOrderMessage,
  generateOrderReference,
  getWhatsAppConfigStatus,
  validateOrderInput,
  type OrderTotals,
  type OrderValidationErrors,
} from "../lib/order";

type DrawerStep = "cart" | "checkout" | "whatsapp";

function buildOrderSignature(
  items: ReadonlyArray<CartItem>,
  customer: { customerName: string; phone: string; address: string }
): string {
  const itemKey = items
    .map((item) => `${item.id}:${item.quantity}:${item.price}`)
    .sort()
    .join("|");
  return `${itemKey}::${customer.customerName}::${customer.phone}::${customer.address}`;
}

export function CartDrawer({
  open,
  onClose,
  items,
  onUpdateQty,
  onRemoveItem,
  onAddCombo,
  onAddDrink,
  onAddMenuItem,
  onClearCart,
  user,
  storefront,
  isLiveTenant,
  upsellItems = [],
  onOrderPrepared,
}: {
  open: boolean;
  onClose: () => void;
  items: CartItem[];
  onUpdateQty: (id: string | number, delta: number) => void;
  onRemoveItem: (id: string | number) => void;
  onAddCombo: () => void;
  onAddDrink: (drink: Drink) => void;
  onAddMenuItem?: (item: MenuItem) => void;
  onClearCart: () => void;
  user: User | null;
  storefront: PublicStorefront;
  isLiveTenant: boolean;
  upsellItems?: MenuItem[];
  onOrderPrepared: (orderRef: string, isLive?: boolean) => void;
}) {
  const [step, setStep] = useState<DrawerStep>("cart");
  const [address, setAddress] = useState("");
  const [phone, setPhone] = useState("");
  const [customerName, setCustomerName] = useState(user?.name || "");
  const [errors, setErrors] = useState<OrderValidationErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [orderRef, setOrderRef] = useState("");
  const [orderMessage, setOrderMessage] = useState("");
  const [serverTotals, setServerTotals] = useState<Pick<
    OrderTotals,
    "subtotal" | "deliveryFee" | "total"
  > | null>(null);
  const [whatsappUrl, setWhatsappUrl] = useState<string | null>(null);
  const [whatsappOpened, setWhatsappOpened] = useState(false);
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState<string | null>(null);
  const [isPreparing, setIsPreparing] = useState(false);
  const lastSignatureRef = useRef<string | null>(null);
  const isSubmittingRef = useRef(false);

  const currencySymbol = storefront.ordering.currencySymbol || "$";

  useEffect(() => {
    const trimmedName = user?.name?.trim();
    if (!trimmedName) return;
    setCustomerName((prev) => (prev.trim() ? prev : trimmedName));
  }, [user?.name]);

  useEffect(() => {
    if (items.length === 0 && step !== "cart") {
      setStep("cart");
      lastSignatureRef.current = null;
      setServerTotals(null);
    }
  }, [items.length, step]);

  const totals = calculateOrderTotals(items, storefront.deliveryConfig);
  const configuredWhatsAppNumber = import.meta.env.VITE_WHATSAPP_NUMBER;
  const whatsappConfig = getWhatsAppConfigStatus(configuredWhatsAppNumber);
  const appCheckStatus = getAppCheckStatus();

  const handleStartCheckout = () => {
    if (items.length === 0) return;
    if (user?.name && !customerName.trim()) {
      setCustomerName(user.name);
    }
    setErrors({});
    setSubmitError(null);
    setStep("checkout");
  };

  const handlePrepareWhatsAppOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmittingRef.current) return;
    if (items.length === 0) {
      setStep("cart");
      return;
    }

    const validation = validateOrderInput({
      customerName,
      phone,
      address,
    });

    if (!validation.valid) {
      setErrors(validation.errors);
      return;
    }

    isSubmittingRef.current = true;
    setIsPreparing(true);
    setSubmitError(null);

    try {
      setErrors({});
      setCustomerName(validation.sanitized.customerName);
      setPhone(validation.sanitized.phone);
      setAddress(validation.sanitized.address);

      const signature = buildOrderSignature(items, validation.sanitized);

      // Prevent duplicate order creation if the exact same payload is already prepared
      if (signature === lastSignatureRef.current && orderRef && orderMessage) {
        setCopyError(null);
        setStep("whatsapp");
        return;
      }

      if (isLiveTenant) {
        const response = await callCreateOrder({
          restaurantId: storefront.restaurantId,
          items: items.map((item) => ({
            itemId: String(item.id),
            quantity: item.quantity,
          })),
          customer: {
            name: validation.sanitized.customerName,
            phone: validation.sanitized.phone,
            address: validation.sanitized.address,
          },
        });

        const data = response.data;
        lastSignatureRef.current = signature;
        setOrderRef(data.orderRef);
        setOrderMessage(data.orderMessage);
        setServerTotals({
          subtotal: data.subtotal,
          deliveryFee: data.deliveryFee,
          total: data.total,
        });
        setWhatsappUrl(data.whatsappUrl);
        setWhatsappOpened(false);
        setCopied(false);
        setCopyError(null);
        setStep("whatsapp");
        onOrderPrepared(data.orderRef, true);
        return;
      }

      // Public Demo flow: strictly client-side, never persisted, uses VITE_WHATSAPP_NUMBER only
      const ref = generateOrderReference();
      const message = formatWhatsAppOrderMessage({
        orderRef: ref,
        items,
        totals,
        customer: validation.sanitized,
        restaurantName: storefront.name,
      });
      const url = buildWhatsAppOrderUrl(configuredWhatsAppNumber, message);

      lastSignatureRef.current = signature;
      setOrderRef(ref);
      setOrderMessage(message);
      setServerTotals(null);
      setWhatsappUrl(url);
      setWhatsappOpened(false);
      setCopied(false);
      setCopyError(null);
      setStep("whatsapp");
      onOrderPrepared(ref, false);
    } catch (err) {
      setSubmitError(
        getSafeFirebaseErrorMessage(
          err,
          "Unable to place order right now. Please check your details and retry."
        )
      );
    } finally {
      isSubmittingRef.current = false;
      setIsPreparing(false);
    }
  };

  const handleCopyMessage = async () => {
    if (!orderMessage) return;
    setCopyError(null);

    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
        await navigator.clipboard.writeText(orderMessage);
      } else {
        const textarea = document.createElement("textarea");
        textarea.value = orderMessage;
        textarea.setAttribute("readonly", "");
        textarea.style.position = "fixed";
        textarea.style.opacity = "0";
        document.body.appendChild(textarea);
        textarea.select();
        const ok = document.execCommand("copy");
        document.body.removeChild(textarea);
        if (!ok) {
          throw new Error("Copy command rejected");
        }
      }
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopyError("Automatic copy failed — please select and copy the message above manually.");
    }
  };

  const handleFinishAndClear = () => {
    onClearCart();
    lastSignatureRef.current = null;
    setStep("cart");
    setOrderRef("");
    setOrderMessage("");
    setServerTotals(null);
    setSubmitError(null);
    setWhatsappUrl(null);
    setWhatsappOpened(false);
    setCopyError(null);
    onClose();
  };

  const handleClose = () => {
    if (step === "whatsapp") {
      setStep("cart");
    }
    setSubmitError(null);
    onClose();
  };

  const displayedTotals = serverTotals ?? totals;

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[220] flex justify-end">
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={handleClose}
            className="fixed inset-0 bg-black/70 backdrop-blur-sm"
          />

          {/* Drawer Panel */}
          <motion.div
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={{ type: "spring", damping: 25, stiffness: 220 }}
            className="relative z-10 flex h-full w-full max-w-md flex-col border-l border-white/10 bg-zinc-950 p-6 text-white shadow-2xl md:p-8"
          >
            {/* Header */}
            <div className="flex items-center justify-between border-b border-white/10 pb-4">
              <div className="flex items-center gap-2">
                <span className="text-xl">🍔</span>
                <h3 className="text-lg font-black uppercase tracking-wider text-white">
                  {step === "cart" && "Your Cart"}
                  {step === "checkout" &&
                    (isLiveTenant ? "Guest Checkout" : "Demo Guest Checkout")}
                  {step === "whatsapp" &&
                    (isLiveTenant ? "Order Created" : "Send Test via WhatsApp")}
                </h3>
                {!isLiveTenant && (
                  <span className="rounded border border-[#FFB800]/50 bg-[#FFB800]/15 px-1.5 py-0.5 text-[9px] font-black uppercase tracking-widest text-[#FFB800]">
                    {DEMO_SITE_STATUS.badge}
                  </span>
                )}
                {step === "cart" && items.length > 0 && (
                  <span className="rounded-full bg-[#FFB800] px-2 py-0.5 text-xs font-black text-black">
                    {totals.itemCount}
                  </span>
                )}
              </div>
              <button
                onClick={handleClose}
                className="flex h-10 w-10 items-center justify-center rounded-full bg-white/5 text-white/60 transition hover:bg-white/10 hover:text-white"
                aria-label="Close cart"
              >
                <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M6 6l12 12M18 6L6 18" strokeLinecap="round" />
                </svg>
              </button>
            </div>

            {/* STEP 1: CART VIEW */}
            {step === "cart" && (
              <>
                {items.length === 0 ? (
                  <div className="flex flex-1 flex-col items-center justify-center text-center">
                    <div className="text-6xl">🛒</div>
                    <h4 className="mt-4 text-base font-bold text-white">Your cart is empty</h4>
                    <p className="mt-1 max-w-[240px] text-xs text-white/50">
                      Explore {storefront.name} menu items and add your favorites to get started.
                    </p>
                    <button
                      onClick={handleClose}
                      className="mt-6 rounded-full bg-[#FFB800] px-6 py-2.5 text-xs font-black uppercase tracking-wider text-black transition hover:bg-white"
                    >
                      Browse Menu
                    </button>
                  </div>
                ) : (
                  <>
                    {/* Item list */}
                    <div className="flex-1 space-y-3 overflow-y-auto py-4 pr-1">
                      {items.map((item) => (
                        <motion.div
                          key={item.id}
                          layout
                          initial={{ opacity: 0, y: 15 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, scale: 0.9 }}
                          className="flex items-center gap-3 rounded-2xl border border-white/5 bg-white/[0.03] p-3"
                        >
                          <div className="flex h-16 w-16 flex-shrink-0 items-center justify-center rounded-xl bg-black/60 p-1">
                            <img
                              src={item.cutUrl || item.image || friesImg}
                              alt={item.name}
                              className="max-h-full max-w-full object-contain"
                              style={{ filter: "drop-shadow(0 4px 6px rgba(0,0,0,0.5))" }}
                            />
                          </div>

                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5 truncate text-xs font-bold uppercase text-white">
                              <span>{item.name}</span>
                              {item.isDrink && (
                                <span className="rounded-full bg-cyan-500/20 px-1.5 py-0.5 text-[9px] font-semibold text-cyan-300">
                                  Drink
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-[#FFB800]">
                              {formatCurrency(item.price, currencySymbol)} each
                            </div>
                            <div className="mt-2 flex items-center gap-2">
                              <button
                                onClick={() => onUpdateQty(item.id, -1)}
                                className="flex h-9 w-9 items-center justify-center rounded-md border border-white/10 bg-white/5 text-sm font-bold hover:bg-white/20"
                                aria-label={`Decrease ${item.name} quantity`}
                              >
                                -
                              </button>
                              <span className="min-w-5 text-center font-mono text-xs font-bold text-white">
                                {item.quantity}
                              </span>
                              <button
                                onClick={() => onUpdateQty(item.id, 1)}
                                className="flex h-9 w-9 items-center justify-center rounded-md border border-white/10 bg-white/5 text-sm font-bold hover:bg-white/20"
                                aria-label={`Increase ${item.name} quantity`}
                              >
                                +
                              </button>
                            </div>
                          </div>

                          <div className="flex flex-col items-end justify-between self-stretch">
                            <button
                              onClick={() => onRemoveItem(item.id)}
                              className="flex h-9 w-9 items-center justify-center rounded-md text-white/30 transition hover:text-red-400"
                              title="Remove item"
                              aria-label={`Remove ${item.name}`}
                            >
                              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2">
                                <path d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" strokeLinecap="round" strokeLinejoin="round" />
                              </svg>
                            </button>
                            <span className="font-mono text-xs font-bold text-white">
                              {formatCurrency(item.price * item.quantity, currencySymbol)}
                            </span>
                          </div>
                        </motion.div>
                      ))}

                      {/* Live tenant upsells (only from tenant's own Firestore menu items) */}
                      {isLiveTenant && upsellItems.length > 0 && onAddMenuItem && (
                        <div className="rounded-2xl border border-white/10 bg-gradient-to-b from-white/[0.04] to-transparent p-3.5">
                          <div className="mb-2.5 text-xs font-black uppercase text-white">
                            Add Extras
                          </div>
                          <div className="grid grid-cols-1 gap-2">
                            {upsellItems.slice(0, 4).map((extra) => (
                              <button
                                key={extra.id}
                                type="button"
                                onClick={() => onAddMenuItem(extra)}
                                className="flex items-center justify-between rounded-xl border border-white/10 bg-black/60 px-3 py-2 text-left transition hover:border-[#FFB800] hover:bg-[#FFB800]/10"
                              >
                                <div className="min-w-0 flex-1 pr-2">
                                  <div className="truncate text-[11px] font-bold text-white">
                                    {extra.name}
                                  </div>
                                  <div className="text-[10px] text-[#FFB800]">
                                    {formatCurrency(extra.price, currencySymbol)}
                                  </div>
                                </div>
                                <span className="text-[10px] font-black text-[#FFB800]">+ Add</span>
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Demo Upsells (Public Demo storefront only) */}
                      {!isLiveTenant && (
                        <>
                          <div className="rounded-2xl border border-white/10 bg-gradient-to-b from-white/[0.04] to-transparent p-3.5">
                            <div className="mb-2.5 flex items-center justify-between">
                              <div className="flex items-center gap-2">
                                <span className="text-xl">🍾</span>
                                <div>
                                  <div className="text-xs font-black uppercase text-white">Zid Gazouz Bared?</div>
                                  <div className="text-[10px] text-white/50">Ice-cold Tunisian sodas · $2.50</div>
                                </div>
                              </div>
                            </div>
                            <div className="grid grid-cols-2 gap-2">
                              {gazouzList.map((drink) => (
                                <button
                                  key={drink.id}
                                  type="button"
                                  onClick={() => onAddDrink(drink)}
                                  className="group flex items-center justify-between rounded-xl border border-white/10 bg-black/60 px-3 py-2 text-left transition hover:border-[#FFB800] hover:bg-[#FFB800]/10"
                                >
                                  <div className="flex min-w-0 flex-1 items-center gap-2">
                                    <img
                                      src={drink.image}
                                      alt={drink.name}
                                      className="h-8 w-6 flex-shrink-0 object-contain drop-shadow"
                                    />
                                    <div className="min-w-0 flex-1">
                                      <div className="truncate text-[11px] font-bold text-white">{drink.name}</div>
                                      <div className="text-[9px] text-white/40">{drink.volume}</div>
                                    </div>
                                  </div>
                                  <span className="ml-1 flex-shrink-0 text-[10px] font-black text-[#FFB800]">+ Add</span>
                                </button>
                              ))}
                            </div>
                          </div>

                          <div className="flex items-center justify-between rounded-2xl border border-dashed border-[#FFB800]/40 bg-[#FFB800]/5 p-3.5">
                            <div className="flex items-center gap-2.5">
                              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-black/40 p-1">
                                <img src={friesImg} alt="French Fries" className="max-h-full max-w-full object-contain" />
                              </div>
                              <div>
                                <div className="text-xs font-bold uppercase text-white">Combo It Up?</div>
                                <div className="text-[10px] text-white/50">Add hot crispy fries for +$4.50</div>
                              </div>
                            </div>
                            <button
                              onClick={onAddCombo}
                              className="rounded-full bg-[#FFB800] px-3 py-1.5 text-[11px] font-bold text-black hover:bg-white"
                            >
                              + Add
                            </button>
                          </div>
                        </>
                      )}
                    </div>

                    {/* Summary */}
                    <div className="border-t border-white/10 pt-4">
                      <div className="flex justify-between text-xs text-white/60">
                        <span>Subtotal</span>
                        <span className="font-mono text-white">
                          {formatCurrency(totals.subtotal, currencySymbol)}
                        </span>
                      </div>
                      <div className="mt-1 flex justify-between text-xs text-white/60">
                        <span>Delivery</span>
                        <span className="font-mono text-white">
                          {totals.deliveryFee === 0 ? (
                            <span className="text-emerald-400">FREE</span>
                          ) : (
                            formatCurrency(totals.deliveryFee, currencySymbol)
                          )}
                        </span>
                      </div>
                      <div className="mt-3 flex justify-between border-t border-white/10 pt-3 text-base font-black uppercase text-white">
                        <span>Total</span>
                        <span className="font-mono text-[#FFB800]">
                          {formatCurrency(totals.total, currencySymbol)}
                        </span>
                      </div>

                      {!isLiveTenant && (
                        <p className="mt-2 text-[11px] leading-snug text-white/55">
                          <span className="font-bold text-[#FFB800]">Demo:</span> WhatsApp orders are test orders only, not real restaurant orders.
                        </p>
                      )}

                      <motion.button
                        whileHover={{ scale: 1.02 }}
                        whileTap={{ scale: 0.98 }}
                        onClick={handleStartCheckout}
                        className="mt-3 flex w-full items-center justify-center gap-2 rounded-full bg-[#FFB800] py-3 text-xs font-black uppercase tracking-wider text-black transition hover:bg-white"
                      >
                        Proceed to Checkout
                        <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.5">
                          <path d="M5 12h14M12 5l7 7-7 7" strokeLinecap="round" strokeLinejoin="round" />
                        </svg>
                      </motion.button>
                    </div>
                  </>
                )}
              </>
            )}

            {/* STEP 2: GUEST CHECKOUT DETAILS */}
            {step === "checkout" && (
              <form noValidate onSubmit={handlePrepareWhatsAppOrder} className="flex flex-1 flex-col justify-between py-4">
                <div className="space-y-4 overflow-y-auto pr-1">
                  <div className="rounded-2xl border border-white/10 bg-white/[0.02] p-3 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-bold uppercase text-[#FFB800]">Order Summary</span>
                      <span className="font-mono text-white/60">{totals.itemCount} items</span>
                    </div>
                    <div className="mt-2 space-y-1 border-t border-white/10 pt-2 text-[11px] text-white/70">
                      <div className="flex justify-between">
                        <span>Subtotal</span>
                        <span className="font-mono text-white">
                          {formatCurrency(totals.subtotal, currencySymbol)}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span>Delivery Fee</span>
                        <span className="font-mono text-white">
                          {totals.deliveryFee === 0
                            ? "FREE"
                            : formatCurrency(totals.deliveryFee, currencySymbol)}
                        </span>
                      </div>
                      <div className="flex justify-between pt-1 font-bold text-white">
                        <span>Total</span>
                        <span className="font-mono text-[#FFB800]">
                          {formatCurrency(totals.total, currencySymbol)}
                        </span>
                      </div>
                    </div>
                  </div>

                  {isLiveTenant && !appCheckStatus.configured && (
                    <div
                      role="alert"
                      className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-200"
                    >
                      {appCheckStatus.error}
                    </div>
                  )}

                  {submitError && (
                    <div
                      role="alert"
                      className="rounded-xl border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-200"
                    >
                      {submitError}
                    </div>
                  )}

                  <div>
                    <label
                      htmlFor="checkout-name"
                      className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-white/60"
                    >
                      Customer Name
                    </label>
                    <input
                      id="checkout-name"
                      required
                      type="text"
                      value={customerName}
                      onChange={(e) => {
                        setCustomerName(e.target.value);
                        if (errors.customerName) setErrors((prev) => ({ ...prev, customerName: undefined }));
                      }}
                      placeholder="Your full name"
                      className={`w-full rounded-xl border bg-black/60 px-4 py-2.5 text-xs text-white outline-none transition focus:border-[#FFB800] ${
                        errors.customerName ? "border-red-500/60" : "border-white/10"
                      }`}
                    />
                    {errors.customerName && (
                      <p className="mt-1 text-[11px] text-red-400">{errors.customerName}</p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="checkout-phone"
                      className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-white/60"
                    >
                      Phone Number
                    </label>
                    <input
                      id="checkout-phone"
                      required
                      type="tel"
                      value={phone}
                      onChange={(e) => {
                        setPhone(e.target.value);
                        if (errors.phone) setErrors((prev) => ({ ...prev, phone: undefined }));
                      }}
                      placeholder="+216 22 123 456"
                      className={`w-full rounded-xl border bg-black/60 px-4 py-2.5 text-xs text-white outline-none transition focus:border-[#FFB800] ${
                        errors.phone ? "border-red-500/60" : "border-white/10"
                      }`}
                    />
                    {errors.phone && (
                      <p className="mt-1 text-[11px] text-red-400">{errors.phone}</p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="checkout-address"
                      className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-white/60"
                    >
                      Delivery Address
                    </label>
                    <textarea
                      id="checkout-address"
                      required
                      rows={2}
                      value={address}
                      onChange={(e) => {
                        setAddress(e.target.value);
                        if (errors.address) setErrors((prev) => ({ ...prev, address: undefined }));
                      }}
                      placeholder="Street, Building, Floor / Notes for driver"
                      className={`w-full rounded-xl border bg-black/60 px-4 py-2.5 text-xs text-white outline-none transition focus:border-[#FFB800] ${
                        errors.address ? "border-red-500/60" : "border-white/10"
                      }`}
                    />
                    {errors.address && (
                      <p className="mt-1 text-[11px] text-red-400">{errors.address}</p>
                    )}
                  </div>

                  {isLiveTenant ? (
                    <div
                      role="note"
                      className="rounded-xl border border-white/10 bg-white/[0.03] p-3 text-[11px] leading-relaxed text-white/75"
                    >
                      Your order totals are verified by {storefront.name} before a confirmation reference is generated.
                    </div>
                  ) : (
                    <div
                      role="note"
                      className="rounded-xl border border-[#FFB800]/35 bg-[#FFB800]/10 p-3 text-[11px] leading-relaxed text-white/85"
                    >
                      <div className="font-bold uppercase tracking-wider text-[#FFB800]">
                        Demo Test Order (WhatsApp)
                      </div>
                      <p className="mt-1">{DEMO_SITE_STATUS.checkoutNotice}</p>
                    </div>
                  )}
                </div>

                <div className="border-t border-white/10 pt-4">
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setStep("cart")}
                      className="rounded-full border border-white/15 px-4 py-3 text-xs font-semibold text-white hover:bg-white/10"
                    >
                      Back
                    </button>
                    <motion.button
                      whileHover={{ scale: 1.02 }}
                      whileTap={{ scale: 0.98 }}
                      disabled={isPreparing}
                      type="submit"
                      className="flex-1 rounded-full bg-[#FFB800] py-3 text-xs font-black uppercase tracking-wider text-black transition hover:bg-white disabled:opacity-50"
                    >
                      {isPreparing
                        ? isLiveTenant
                          ? "Submitting Order..."
                          : "Preparing..."
                        : isLiveTenant
                        ? `Submit Order (${formatCurrency(totals.total, currencySymbol)})`
                        : `Review Test Order (${formatCurrency(totals.total, currencySymbol)})`}
                    </motion.button>
                  </div>
                </div>
              </form>
            )}

            {/* STEP 3: ORDER CONFIRMATION / WHATSAPP HANDOFF */}
            {step === "whatsapp" && (
              <div className="flex flex-1 flex-col justify-between overflow-y-auto py-4">
                <div className="space-y-4">
                  {!isLiveTenant && (
                    <div
                      role="note"
                      className="rounded-xl border border-[#FFB800]/40 bg-[#FFB800]/10 p-3 text-xs leading-relaxed text-white/90"
                    >
                      <span className="font-black uppercase tracking-wider text-[#FFB800]">Demo Notice: </span>
                      {DEMO_SITE_STATUS.checkoutNotice}
                    </div>
                  )}

                  <div className="rounded-2xl border border-[#FFB800]/30 bg-[#FFB800]/5 p-4 text-center">
                    <div className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#FFB800]">
                      {isLiveTenant ? "Order Reference (Pending Confirmation)" : "Test Order Reference"}
                    </div>
                    <div className="mt-1 font-mono text-base font-black text-white">
                      {orderRef}
                    </div>
                    {isLiveTenant && (
                      <div className="mt-1 font-mono text-xs font-bold text-[#FFB800]">
                        Authoritative Total: {formatCurrency(displayedTotals.total, currencySymbol)}
                      </div>
                    )}
                    <p className="mt-2 text-xs leading-relaxed text-white/75">
                      {isLiveTenant
                        ? whatsappOpened
                          ? "WhatsApp was opened with your order details. The restaurant will confirm once reviewed."
                          : "Your order is saved as Pending Restaurant Confirmation. Tap below to send it via WhatsApp."
                        : whatsappOpened
                        ? "WhatsApp has been opened with your test message. This demo does not store or submit real restaurant orders."
                        : "Your test order has NOT been sent yet. Tap Send Test Order on WhatsApp below to preview or send the test message."}
                    </p>
                  </div>

                  <div className="rounded-2xl border border-white/10 bg-white/[0.02] p-3.5 text-xs">
                    <div className="mb-2 font-bold uppercase tracking-wider text-[#FFB800]">
                      {isLiveTenant ? "Order Summary Message" : "Test Message Preview"}
                    </div>
                    <pre className="max-h-56 overflow-y-auto whitespace-pre-wrap font-mono text-[11px] leading-relaxed text-white/80">
                      {orderMessage}
                    </pre>
                  </div>

                  {!isLiveTenant && (!whatsappUrl || whatsappConfig.error) && (
                    <div
                      role="alert"
                      className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs leading-relaxed text-amber-200"
                    >
                      {whatsappConfig.error ||
                        "WhatsApp destination number is unavailable. Use Copy Order Message below to test manually."}
                    </div>
                  )}

                  {isLiveTenant && !whatsappUrl && (
                    <div
                      role="note"
                      className="rounded-xl border border-white/15 bg-white/5 p-3 text-xs leading-relaxed text-white/75"
                    >
                      WhatsApp forwarding is not enabled for {storefront.name}. Your order reference{" "}
                      <span className="font-mono font-bold text-[#FFB800]">{orderRef}</span> is saved.
                    </div>
                  )}
                </div>

                <div className="mt-4 space-y-2.5 border-t border-white/10 pt-4">
                  {whatsappUrl && (
                    <motion.a
                      whileHover={{ scale: 1.02 }}
                      whileTap={{ scale: 0.98 }}
                      href={whatsappUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => setWhatsappOpened(true)}
                      className="flex w-full items-center justify-center gap-2 rounded-full bg-[#FFB800] py-3 text-xs font-black uppercase tracking-wider text-black transition hover:bg-white"
                    >
                      <span>
                        {isLiveTenant
                          ? whatsappOpened
                            ? "Re-open Order in WhatsApp"
                            : "Send Order on WhatsApp"
                          : whatsappOpened
                          ? "Re-open Test Order in WhatsApp"
                          : "Send Test Order on WhatsApp"}
                      </span>
                    </motion.a>
                  )}

                  <button
                    type="button"
                    onClick={handleCopyMessage}
                    className="w-full rounded-full border border-white/15 bg-white/5 py-2.5 text-xs font-semibold text-white transition hover:border-[#FFB800] hover:text-[#FFB800]"
                  >
                    {copied ? "Copied Order Message ✓" : "Copy Order Message"}
                  </button>
                  {copyError && (
                    <p className="text-center text-[11px] text-amber-300">{copyError}</p>
                  )}

                  <div className="flex gap-2 pt-1">
                    {!isLiveTenant && (
                      <button
                        type="button"
                        onClick={() => setStep("checkout")}
                        className="flex-1 rounded-full border border-white/15 py-2.5 text-xs font-semibold text-white/80 hover:bg-white/10"
                      >
                        Edit Details
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={handleFinishAndClear}
                      className="flex-1 rounded-full border border-white/15 py-2.5 text-xs font-semibold text-white/80 hover:border-emerald-400/50 hover:text-emerald-300"
                    >
                      Clear Cart &amp; Close
                    </button>
                  </div>
                </div>
              </div>
            )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
