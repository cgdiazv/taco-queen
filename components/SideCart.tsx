"use client";

import { useEffect } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCart } from "@/components/CartContext";
import { formatPrice } from "@/data/menu";

export default function SideCart() {
  const pathname = usePathname();
  const {
    entries,
    isOpen,
    totalItems,
    subtotal,
    updateQuantity,
    removeItem,
    openCart,
    closeCart,
  } = useCart();

  useEffect(() => {
    if (!isOpen) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        closeCart();
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen, closeCart]);

  return (
    <>
      {/* Floating Cart Button when closed & cart has items */}
      {!isOpen && totalItems > 0 && pathname !== "/checkout" && (
        <button
          type="button"
          onClick={openCart}
          aria-label={`Open cart with ${totalItems} items`}
          className="fixed bottom-5 right-5 z-40 inline-flex items-center gap-3 rounded-none bg-queen-pink px-6 py-4 font-display text-sm font-bold uppercase tracking-wider text-white shadow-xl shadow-queen-dark/25 transition-colors hover:bg-queen-pink-dark"
        >
          <svg
            className="h-5 w-5"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z" />
            <path d="M3 6h18" />
            <path d="M16 10a4 4 0 0 1-8 0" />
          </svg>
          <span>
            Cart ({totalItems}) · {formatPrice(subtotal)}
          </span>
        </button>
      )}

      {/* Side Cart Overlay & Drawer */}
      {isOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="side-cart-title"
          className="fixed inset-0 z-50 flex justify-end bg-queen-dark/65 backdrop-blur-xs"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              closeCart();
            }
          }}
        >
          <aside className="flex h-full w-full max-w-md flex-col rounded-none bg-white shadow-2xl">
            {/* Drawer Header */}
            <div className="flex items-center justify-between border-b border-queen-rose/30 px-6 py-5">
              <div>
                <h2
                  id="side-cart-title"
                  className="font-display text-xl font-extrabold text-queen-dark"
                >
                  Your Cart ({totalItems})
                </h2>
                <p className="text-xs text-queen-muted">
                  Fresh to order at Taco Queen
                </p>
              </div>
              <button
                type="button"
                onClick={closeCart}
                aria-label="Close side cart"
                className="flex h-10 w-10 items-center justify-center rounded-none border border-neutral-300 text-queen-dark transition-colors hover:border-queen-pink hover:bg-queen-pink hover:text-white"
              >
                <svg
                  className="h-5 w-5"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={2}
                  strokeLinecap="round"
                >
                  <path d="M18 6L6 18M6 6l12 12" />
                </svg>
              </button>
            </div>

            {/* Scrollable Cart Items */}
            <div className="flex-1 overflow-y-auto px-6 py-5">
              {entries.length === 0 ? (
                <div className="flex flex-col items-center justify-center border border-dashed border-queen-rose/60 bg-queen-blush/30 px-6 py-12 text-center">
                  <p className="font-display text-base font-bold text-queen-dark">
                    Your cart is empty
                  </p>
                  <p className="mt-1.5 text-sm text-queen-muted">
                    Add tacos, combos, or a Pink Horchata to start your order.
                  </p>
                  <Link
                    href="/menu"
                    onClick={closeCart}
                    className="mt-5 inline-flex items-center justify-center rounded-none bg-queen-pink px-6 py-3 font-display text-xs font-bold uppercase tracking-wider text-white transition-colors hover:bg-queen-pink-dark"
                  >
                    Browse Full Menu
                  </Link>
                </div>
              ) : (
                <ul className="divide-y divide-queen-rose/25">
                  {entries.map((entry) => (
                    <li key={entry.key} className="flex gap-4 py-4 first:pt-0">
                      <div className="relative h-20 w-20 shrink-0 overflow-hidden bg-queen-blush">
                        <Image
                          src={entry.item.image}
                          alt={entry.displayName}
                          fill
                          sizes="80px"
                          className="object-cover"
                        />
                      </div>
                      <div className="flex min-w-0 flex-1 flex-col justify-between">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <h3 className="font-display text-sm font-bold leading-snug text-queen-dark">
                              {entry.item.name}
                            </h3>
                            {entry.selectedOption && (
                              <p className="mt-0.5 text-xs font-semibold text-queen-pink-dark">
                                Meat: {entry.selectedOption.label}
                              </p>
                            )}
                          </div>
                          <span className="shrink-0 font-display text-sm font-bold text-queen-dark">
                            {formatPrice(entry.unitPrice * entry.quantity)}
                          </span>
                        </div>

                        <div className="mt-2 flex items-center justify-between">
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => updateQuantity(entry.key, -1)}
                              aria-label={`Decrease quantity of ${entry.displayName}`}
                              className="flex h-7 w-7 items-center justify-center rounded-none border border-queen-rose/70 text-sm font-bold text-queen-dark transition-colors hover:border-queen-pink hover:text-queen-pink"
                            >
                              −
                            </button>
                            <span className="w-6 text-center text-sm font-semibold text-queen-dark">
                              {entry.quantity}
                            </span>
                            <button
                              type="button"
                              onClick={() => updateQuantity(entry.key, 1)}
                              aria-label={`Increase quantity of ${entry.displayName}`}
                              className="flex h-7 w-7 items-center justify-center rounded-none bg-queen-pink text-sm font-bold text-white transition-colors hover:bg-queen-pink-dark"
                            >
                              +
                            </button>
                          </div>

                          <button
                            type="button"
                            onClick={() => removeItem(entry.key)}
                            className="text-xs font-medium text-queen-muted underline underline-offset-2 transition-colors hover:text-queen-pink"
                          >
                            Remove
                          </button>
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* Sticky Drawer Footer */}
            {entries.length > 0 && (
              <div className="space-y-3 border-t border-queen-rose/30 bg-queen-blush/35 px-6 py-5">
                <div className="flex items-center justify-between font-display text-base font-extrabold text-queen-dark">
                  <span>Subtotal</span>
                  <span className="text-queen-pink">
                    {formatPrice(subtotal)}
                  </span>
                </div>
                <p className="text-xs text-queen-muted">
                  Taxes, tip, and pickup/delivery options calculated at checkout.
                </p>
                <Link
                  href="/checkout"
                  onClick={closeCart}
                  className="flex w-full items-center justify-center gap-2 rounded-none bg-queen-pink px-6 py-4 font-display text-sm font-bold uppercase tracking-wider text-white transition-colors hover:bg-queen-pink-dark"
                >
                  <span>Proceed to Checkout</span>
                  <span aria-hidden="true">→</span>
                </Link>
              </div>
            )}
          </aside>
        </div>
      )}
    </>
  );
}
