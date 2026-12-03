import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import type { CartItem, User } from "../types";
import { gazouzList, friesImg, type Drink } from "../data";

export function CartDrawer({
  open,
  onClose,
  items,
  onUpdateQty,
  onRemoveItem,
  onAddCombo,
  onAddDrink,
  onClearCart,
  user,
  onRequireAuth,
  onOrderSuccess,
}: {
  open: boolean;
  onClose: () => void;
  items: CartItem[];
  onUpdateQty: (id: number, delta: number) => void;
  onRemoveItem: (id: number) => void;
  onAddCombo: () => void;
  onAddDrink: (drink: Drink) => void;
  onClearCart: () => void;
  user: User | null;
  onRequireAuth: () => void;
  onOrderSuccess: (orderId: string) => void;
}) {
  const [step, setStep] = useState<"cart" | "checkout" | "success">("cart");
  const [address, setAddress] = useState("");
  const [phone, setPhone] = useState("");
  const [customerName, setCustomerName] = useState(user?.name || "");
  const [paymentMethod, setPaymentMethod] = useState<"cash" | "card">("cash");
  const [orderNumber, setOrderNumber] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const subtotal = items.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const delivery = subtotal > 30 || subtotal === 0 ? 0 : 2.5;
  const total = subtotal + delivery;

  const handleStartCheckout = () => {
    if (!user) {
      onRequireAuth();
      return;
    }
    setCustomerName(user.name);
    setStep("checkout");
  };

  const handlePlaceOrder = (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setTimeout(() => {
      const id = "MR-" + Math.floor(1000 + Math.random() * 9000);
      setOrderNumber(id);
      setIsSubmitting(false);
      setStep("success");
      onOrderSuccess(id);
      onClearCart();
    }, 1000);
  };

  const handleClose = () => {
    if (step === "success") {
      setStep("cart");
    }
    onClose();
  };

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
                  {step === "checkout" && "Fast Checkout"}
                  {step === "success" && "Order Confirmed!"}
                </h3>
                {step === "cart" && items.length > 0 && (
                  <span className="rounded-full bg-[#FFB800] px-2 py-0.5 text-xs font-black text-black">
                    {items.reduce((s, i) => s + i.quantity, 0)}
                  </span>
                )}
              </div>
              <button
                onClick={handleClose}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-white/5 text-white/60 transition hover:bg-white/10 hover:text-white"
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
                    <h4 className="mt-4 text-base font-bold text-white">Your cart is hungry!</h4>
                    <p className="mt-1 max-w-[220px] text-xs text-white/50">
                      Explore our burgers & cold gazouz, and pick your feast.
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

                          <div className="flex-1 min-w-0">
                            <div className="truncate text-xs font-bold uppercase text-white flex items-center gap-1.5">
                              <span>{item.name}</span>
                              {item.isDrink && (
                                <span className="rounded-full bg-cyan-500/20 px-1.5 py-0.5 text-[9px] font-semibold text-cyan-300">
                                  Gazouz
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-[#FFB800]">
                              ${item.price.toFixed(2)} each
                            </div>
                            <div className="mt-2 flex items-center gap-2">
                              <button
                                onClick={() => onUpdateQty(item.id, -1)}
                                className="flex h-6 w-6 items-center justify-center rounded-md border border-white/10 bg-white/5 text-xs hover:bg-white/20"
                              >
                                -
                              </button>
                              <span className="min-w-4 text-center font-mono text-xs font-bold text-white">
                                {item.quantity}
                              </span>
                              <button
                                onClick={() => onUpdateQty(item.id, 1)}
                                className="flex h-6 w-6 items-center justify-center rounded-md border border-white/10 bg-white/5 text-xs hover:bg-white/20"
                              >
                                +
                              </button>
                            </div>
                          </div>

                          <div className="flex flex-col items-end justify-between self-stretch">
                            <button
                              onClick={() => onRemoveItem(item.id)}
                              className="text-white/30 transition hover:text-red-400"
                              title="Remove item"
                            >
                              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2">
                                <path d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" strokeLinecap="round" strokeLinejoin="round" />
                              </svg>
                            </button>
                            <span className="font-mono text-xs font-bold text-white">
                              ${(item.price * item.quantity).toFixed(2)}
                            </span>
                          </div>
                        </motion.div>
                      ))}

                      {/* Zid Gazouz Bared Quick Selector */}
                      <div className="rounded-2xl border border-white/10 bg-gradient-to-b from-white/[0.04] to-transparent p-3.5">
                        <div className="flex items-center justify-between mb-2.5">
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
                              <div className="flex items-center gap-2 truncate">
                                <img
                                  src={drink.image}
                                  alt={drink.name}
                                  className="h-8 w-6 flex-shrink-0 object-contain drop-shadow"
                                />
                                <div className="truncate">
                                  <div className="truncate text-[11px] font-bold text-white">{drink.name}</div>
                                  <div className="text-[9px] text-white/40">{drink.volume}</div>
                                </div>
                              </div>
                              <span className="text-[10px] font-black text-[#FFB800]">+ Add</span>
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* Combo Suggestion Banner */}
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
                    </div>

                    {/* Summary */}
                    <div className="border-t border-white/10 pt-4">
                      <div className="flex justify-between text-xs text-white/60">
                        <span>Subtotal</span>
                        <span className="font-mono text-white">${subtotal.toFixed(2)}</span>
                      </div>
                      <div className="mt-1 flex justify-between text-xs text-white/60">
                        <span>Delivery</span>
                        <span className="font-mono text-white">
                          {delivery === 0 ? <span className="text-emerald-400">FREE</span> : `$${delivery.toFixed(2)}`}
                        </span>
                      </div>
                      <div className="mt-3 flex justify-between border-t border-white/10 pt-3 text-base font-black uppercase text-white">
                        <span>Total</span>
                        <span className="font-mono text-[#FFB800]">${total.toFixed(2)}</span>
                      </div>

                      <motion.button
                        whileHover={{ scale: 1.02 }}
                        whileTap={{ scale: 0.98 }}
                        onClick={handleStartCheckout}
                        className="mt-4 flex w-full items-center justify-center gap-2 rounded-full bg-[#FFB800] py-3 text-xs font-black uppercase tracking-wider text-black transition hover:bg-white"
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

            {/* STEP 2: CHECKOUT VIEW */}
            {step === "checkout" && (
              <form onSubmit={handlePlaceOrder} className="flex flex-1 flex-col justify-between py-4">
                <div className="space-y-4 overflow-y-auto pr-1">
                  <div className="rounded-2xl border border-white/10 bg-white/[0.02] p-3 text-xs">
                    <div className="font-bold uppercase text-[#FFB800]">Order Summary</div>
                    <div className="mt-1 flex justify-between text-white/70">
                      <span>{items.reduce((s, i) => s + i.quantity, 0)} items</span>
                      <span className="font-mono font-bold text-white">${total.toFixed(2)}</span>
                    </div>
                  </div>

                  <div>
                    <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-white/60">
                      Customer Name
                    </label>
                    <input
                      required
                      type="text"
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      placeholder="Your name"
                      className="w-full rounded-xl border border-white/10 bg-black/60 px-4 py-2.5 text-xs text-white outline-none focus:border-[#FFB800]"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-white/60">
                      Phone Number
                    </label>
                    <input
                      required
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+216 22 123 456"
                      className="w-full rounded-xl border border-white/10 bg-black/60 px-4 py-2.5 text-xs text-white outline-none focus:border-[#FFB800]"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-white/60">
                      Delivery Address
                    </label>
                    <textarea
                      required
                      rows={2}
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      placeholder="Street, Building, Floor / Notes for driver"
                      className="w-full rounded-xl border border-white/10 bg-black/60 px-4 py-2.5 text-xs text-white outline-none focus:border-[#FFB800]"
                    />
                  </div>

                  <div>
                    <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-white/60">
                      Payment Mode
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setPaymentMethod("cash")}
                        className={`rounded-xl border p-2.5 text-left text-xs transition ${
                          paymentMethod === "cash"
                            ? "border-[#FFB800] bg-[#FFB800]/10 text-white"
                            : "border-white/10 bg-white/[0.02] text-white/60"
                        }`}
                      >
                        <div className="font-bold">💵 Cash on Delivery</div>
                        <div className="mt-0.5 text-[10px] text-white/40">Pay at door</div>
                      </button>
                      <button
                        type="button"
                        onClick={() => setPaymentMethod("card")}
                        className={`rounded-xl border p-2.5 text-left text-xs transition ${
                          paymentMethod === "card"
                            ? "border-[#FFB800] bg-[#FFB800]/10 text-white"
                            : "border-white/10 bg-white/[0.02] text-white/60"
                        }`}
                      >
                        <div className="font-bold">💳 Credit Card</div>
                        <div className="mt-0.5 text-[10px] text-white/40">Terminal at door</div>
                      </button>
                    </div>
                  </div>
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
                      disabled={isSubmitting}
                      type="submit"
                      className="flex-1 rounded-full bg-[#FFB800] py-3 text-xs font-black uppercase tracking-wider text-black transition hover:bg-white disabled:opacity-50"
                    >
                      {isSubmitting ? "Placing Order..." : `Confirm Order ($${total.toFixed(2)})`}
                    </motion.button>
                  </div>
                </div>
              </form>
            )}

            {/* STEP 3: ORDER SUCCESS */}
            {step === "success" && (
              <div className="flex flex-1 flex-col items-center justify-center text-center">
                <motion.div
                  initial={{ scale: 0 }}
                  animate={{ scale: 1 }}
                  transition={{ type: "spring", stiffness: 200, damping: 12 }}
                  className="flex h-20 w-20 items-center justify-center rounded-full bg-emerald-500/20 text-4xl text-emerald-400"
                >
                  ✓
                </motion.div>
                <h4 className="mt-5 text-xl font-black uppercase tracking-wide text-white">Order Received!</h4>
                <div className="mt-2 inline-block rounded-full border border-[#FFB800]/40 bg-[#FFB800]/10 px-3 py-1 font-mono text-xs font-bold text-[#FFB800]">
                  {orderNumber}
                </div>
                <p className="mt-4 max-w-[260px] text-xs text-white/60 leading-relaxed">
                  Thank you! Your burgers & cold gazouz are on the way. Our driver will contact you soon.
                </p>
                <div className="mt-2 text-[11px] text-emerald-400">
                  Estimated Delivery: ~25-35 minutes 🔥
                </div>
                <button
                  onClick={handleClose}
                  className="mt-8 rounded-full bg-[#FFB800] px-8 py-2.5 text-xs font-black uppercase tracking-wider text-black transition hover:bg-white"
                >
                  Enjoy! Back to Menu
                </button>
              </div>
            )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
