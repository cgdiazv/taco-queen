"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useAuth } from "@/components/AuthContext";
import { useCart, type CartEntry } from "@/components/CartContext";
import SquareCardForm, {
  type SquareCardFormHandle,
} from "@/components/SquareCardForm";
import { formatPrice } from "@/data/menu";
import { siteConfig } from "@/data/site";

type TimingOption = "asap" | "scheduled";
type PaymentMethod = "counter" | "card";
type TipChoice = 0 | 10 | 15 | 20 | "custom";

interface SquareCheckoutClientConfig {
  loaded: boolean;
  enabled: boolean;
  applicationId: string;
  locationId: string;
  sdkUrl: string;
}

interface ConfirmedOrder {
  reference: string;
  timingLabel: string;
  paymentMethod: PaymentMethod;
  paymentMethodTitle?: string;
  receiptUrl?: string;
  customerName: string;
  customerPhone: string;
  items: CartEntry[];
  subtotal: number;
  tax: number;
  tip: number;
  total: number;
  notes?: string;
}

const TAX_RATE = 0.0825; // Houston, TX sales tax

const SCHEDULE_SLOTS = [
  "3:30 PM",
  "4:00 PM",
  "4:30 PM",
  "5:00 PM",
  "5:30 PM",
  "6:00 PM",
  "6:30 PM",
  "7:00 PM",
  "7:30 PM",
  "8:00 PM",
  "8:30 PM",
  "9:00 PM",
  "9:30 PM",
  "10:00 PM",
  "10:30 PM",
];

const PAYMENT_BADGES = [
  { src: "/icons/applepay.9a0b7c0.png", alt: "Apple Pay", width: 42, height: 26 },
  { src: "/icons/googlepay.b804649.png", alt: "Google Pay", width: 42, height: 26 },
  { src: "/icons/visa.39d96ca.png", alt: "Visa", width: 42, height: 26 },
  { src: "/icons/mc.480a4dd.png", alt: "Mastercard", width: 42, height: 26 },
];

const INPUT_CLASS =
  "w-full rounded-none border border-queen-rose/60 bg-white px-4 py-3 text-base text-queen-dark placeholder:text-queen-muted/70 focus:border-queen-pink focus:outline-none focus:ring-1 focus:ring-queen-pink sm:text-sm";

const LABEL_CLASS =
  "mb-1.5 block font-display text-xs font-bold uppercase tracking-wider text-queen-dark";

export default function CheckoutFlow() {
  const { firebaseUser, profile, recordOrder } = useAuth();
  const { entries, subtotal, updateQuantity, clearCart } = useCart();

  // Contact state (falls back to signed-in profile)
  const [nameInput, setNameInput] = useState("");
  const [emailInput, setEmailInput] = useState("");
  const [phoneInput, setPhoneInput] = useState("");

  // Pickup state
  const [timing, setTiming] = useState<TimingOption>("asap");
  const [scheduledSlot, setScheduledSlot] = useState("6:00 PM");
  const [notes, setNotes] = useState("");

  // Tip & Payment state
  const [tipChoice, setTipChoice] = useState<TipChoice>(15);
  const [customTip, setCustomTip] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("counter");
  const [squareConfig, setSquareConfig] = useState<SquareCheckoutClientConfig>({
    loaded: false,
    enabled: false,
    applicationId: "",
    locationId: "",
    sdkUrl: "https://web.squarecdn.com/v1/square.js",
  });
  const squareCardRef = useRef<SquareCardFormHandle | null>(null);

  useEffect(() => {
    let active = true;
    fetch("/api/square/checkout-config", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then(
        (
          data: {
            enabled?: boolean;
            applicationId?: string;
            locationId?: string;
            sdkUrl?: string;
          } | null
        ) => {
          if (!active) return;
          setSquareConfig({
            loaded: true,
            enabled: Boolean(
              data?.enabled && data.applicationId && data.locationId
            ),
            applicationId: data?.applicationId || "",
            locationId: data?.locationId || "",
            sdkUrl: data?.sdkUrl || "https://web.squarecdn.com/v1/square.js",
          });
        }
      )
      .catch(() => {
        if (!active) return;
        setSquareConfig((prev) => ({ ...prev, loaded: true, enabled: false }));
      });

    return () => {
      active = false;
    };
  }, []);

  // Submission state
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [confirmedOrder, setConfirmedOrder] = useState<ConfirmedOrder | null>(
    null
  );

  const effectiveName = nameInput || profile?.name || "";
  const effectiveEmail = emailInput || profile?.email || "";
  const effectivePhone = phoneInput || profile?.phone || "";

  const tax = Number((subtotal * TAX_RATE).toFixed(2));
  const tip = useMemo(() => {
    if (tipChoice === "custom") {
      const parsed = Number.parseFloat(customTip);
      return Number.isFinite(parsed) && parsed > 0
        ? Number(parsed.toFixed(2))
        : 0;
    }
    return Number(((subtotal * tipChoice) / 100).toFixed(2));
  }, [tipChoice, customTip, subtotal]);

  const grandTotal = Number((subtotal + tax + tip).toFixed(2));

  async function submitSquarePayment(sourceId: string) {
    if (entries.length === 0) return;

    if (!effectiveName.trim() || effectiveName.trim().length < 2) {
      setErrorMessage("Please enter your full name before paying.");
      return;
    }
    if (!effectiveEmail.trim()) {
      setErrorMessage("Please enter your email address for your receipt.");
      return;
    }
    if (!effectivePhone.trim()) {
      setErrorMessage("Please enter your phone number for pickup updates.");
      return;
    }

    setSubmitting(true);
    setErrorMessage(null);

    const timingLabel =
      timing === "asap" ? "ASAP (15–20 mins)" : `Today at ${scheduledSlot}`;

    try {
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
      };
      if (firebaseUser) {
        try {
          const idToken = await firebaseUser.getIdToken();
          headers.Authorization = `Bearer ${idToken}`;
        } catch {
          // Proceed as guest order if token refresh fails
        }
      }

      const response = await fetch("/api/square/pay", {
        method: "POST",
        headers,
        body: JSON.stringify({
          sourceId,
          idempotencyKey: crypto.randomUUID(),
          name: effectiveName.trim(),
          email: effectiveEmail.trim(),
          phone: effectivePhone.trim(),
          userId: firebaseUser?.uid,
          fulfillment: "pickup",
          timing: timingLabel,
          kitchenNotes: notes.trim() || undefined,
          items: entries.map((entry) => ({
            id: entry.key,
            name: entry.displayName,
            quantity: entry.quantity,
            price: entry.unitPrice,
          })),
          tip,
        }),
      });

      const raw = await response.text();
      const data = raw
        ? (JSON.parse(raw) as {
            ok?: boolean;
            reference?: string;
            orderSaved?: boolean;
            paymentMethodTitle?: string;
            receiptUrl?: string;
            subtotal?: number;
            tax?: number;
            tip?: number;
            total?: number;
            error?: string;
          })
        : {};

      if (!response.ok || !data.ok || !data.reference) {
        throw new Error(
          data.error ||
            "Your payment could not be completed. Please check your card and try again."
        );
      }

      const finalSubtotal =
        typeof data.subtotal === "number" ? data.subtotal : subtotal;
      const finalTax = typeof data.tax === "number" ? data.tax : tax;
      const finalTip = typeof data.tip === "number" ? data.tip : tip;
      const finalTotal =
        typeof data.total === "number" ? data.total : grandTotal;

      try {
        await recordOrder({
          reference: data.reference,
          customerName: effectiveName.trim(),
          customerEmail: effectiveEmail.trim(),
          customerPhone: effectivePhone.trim(),
          fulfillment: "pickup",
          timing: timingLabel,
          paymentMethod: "card",
          items: entries.map((entry) => ({
            id: entry.key,
            name: entry.displayName,
            quantity: entry.quantity,
            price: entry.unitPrice,
          })),
          subtotal: finalSubtotal,
          tax: finalTax,
          deliveryFee: 0,
          tip: finalTip,
          total: finalTotal,
          notes: notes.trim() || undefined,
          skipStoreOrderWrite: Boolean(data.orderSaved),
        });
      } catch (err) {
        console.error("Failed to record order history in Firestore:", err);
      }

      setConfirmedOrder({
        reference: data.reference,
        timingLabel,
        paymentMethod: "card",
        paymentMethodTitle: data.paymentMethodTitle,
        receiptUrl: data.receiptUrl,
        customerName: effectiveName.trim(),
        customerPhone: effectivePhone.trim(),
        items: [...entries],
        subtotal: finalSubtotal,
        tax: finalTax,
        tip: finalTip,
        total: finalTotal,
        notes: notes.trim() || undefined,
      });

      clearCart();
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : "Something went wrong processing your card payment."
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handlePlaceOrder(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (entries.length === 0) return;

    if (paymentMethod === "card") {
      if (!squareConfig.enabled || !squareCardRef.current) {
        setErrorMessage(
          "Online card payments are currently unavailable. Please select Pay at Pickup."
        );
        return;
      }

      setSubmitting(true);
      setErrorMessage(null);
      try {
        const { sourceId } = await squareCardRef.current.tokenizeCard({
          amount: grandTotal.toFixed(2),
          name: effectiveName.trim(),
          email: effectiveEmail.trim(),
          phone: effectivePhone.trim(),
        });
        await submitSquarePayment(sourceId);
      } catch (err) {
        setErrorMessage(
          err instanceof Error
            ? err.message
            : "Please check your card details and try again."
        );
        setSubmitting(false);
      }
      return;
    }

    setSubmitting(true);
    setErrorMessage(null);

    const timingLabel =
      timing === "asap" ? "ASAP (15–20 mins)" : `Today at ${scheduledSlot}`;

    const combinedNotes = [
      `Fulfillment: Pickup (${timingLabel})`,
      `Payment: ${paymentMethod === "counter" ? "Pay at Pickup" : "Card / Digital Wallet"}`,
      notes.trim() ? `Kitchen Notes: ${notes.trim()}` : "",
    ]
      .filter(Boolean)
      .join(" | ");

    try {
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
      };
      if (firebaseUser) {
        try {
          const idToken = await firebaseUser.getIdToken();
          headers.Authorization = `Bearer ${idToken}`;
        } catch {
          // Proceed as unauthenticated order if token refresh fails
        }
      }

      const response = await fetch("/api/contact", {
        method: "POST",
        headers,
        body: JSON.stringify({
          type: "order",
          name: effectiveName,
          email: effectiveEmail,
          phone: effectivePhone,
          userId: firebaseUser?.uid,
          fulfillment: "pickup",
          timing: timingLabel,
          paymentMethod,
          kitchenNotes: notes.trim() || undefined,
          notes: combinedNotes,
          items: entries.map((entry) => ({
            id: entry.key,
            name: entry.displayName,
            quantity: entry.quantity,
            price: entry.unitPrice,
          })),
          subtotal,
          tax,
          deliveryFee: 0,
          tip,
          total: grandTotal,
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || "Could not place your order.");
      }

      const reference: string =
        data.reference ||
        `TQ-${Date.now().toString(36).toUpperCase().slice(-6)}`;

      try {
        await recordOrder({
          reference,
          customerName: effectiveName,
          customerEmail: effectiveEmail,
          customerPhone: effectivePhone,
          fulfillment: "pickup",
          timing: timingLabel,
          paymentMethod,
          items: entries.map((entry) => ({
            id: entry.key,
            name: entry.displayName,
            quantity: entry.quantity,
            price: entry.unitPrice,
          })),
          subtotal,
          tax,
          deliveryFee: 0,
          tip,
          total: grandTotal,
          notes: combinedNotes,
          skipStoreOrderWrite: Boolean(data.orderSaved),
        });
      } catch (err) {
        console.error("Failed to record order history in Firestore:", err);
      }

      setConfirmedOrder({
        reference,
        timingLabel,
        paymentMethod,
        customerName: effectiveName,
        customerPhone: effectivePhone,
        items: [...entries],
        subtotal,
        tax,
        tip,
        total: grandTotal,
        notes: notes.trim() || undefined,
      });

      clearCart();
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : "Something went wrong placing your order."
      );
    } finally {
      setSubmitting(false);
    }
  }

  // ORDER CONFIRMATION RECEIPT
  if (confirmedOrder) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="rounded-none border border-queen-rose/40 bg-white p-6 shadow-sm sm:p-10">
          <div className="border-b border-queen-rose/30 pb-6 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-none bg-queen-pink text-white">
              <svg
                className="h-7 w-7"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={2.5}
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M20 6 9 17l-5-5" />
              </svg>
            </div>
            <h1 className="mt-4 font-display text-3xl font-extrabold text-queen-dark">
              Order Confirmed
            </h1>
            <p className="mt-2 text-sm text-queen-muted">
              Thank you, {confirmedOrder.customerName}! Your order{" "}
              <strong className="font-semibold text-queen-dark">
                {confirmedOrder.reference}
              </strong>{" "}
              is being prepared fresh in our kitchen.
            </p>
          </div>

          <div className="mt-6 grid gap-4 border-b border-queen-rose/30 pb-6 text-sm sm:grid-cols-2">
            <div>
              <p className="font-display text-xs font-bold uppercase tracking-wider text-queen-muted">
                Pickup
              </p>
              <p className="mt-1 font-semibold text-queen-dark">
                Pickup at Taco Queen · {confirmedOrder.timingLabel}
              </p>
            </div>
            <div>
              <p className="font-display text-xs font-bold uppercase tracking-wider text-queen-muted">
                Updates &amp; Payment
              </p>
              <p className="mt-1 font-semibold text-queen-dark">
                SMS updates to {confirmedOrder.customerPhone}
              </p>
              <p className="mt-1 text-queen-muted">
                {confirmedOrder.paymentMethod === "counter"
                  ? "Pay at Pickup (Cash or Card)"
                  : confirmedOrder.paymentMethodTitle
                    ? `Paid Online · ${confirmedOrder.paymentMethodTitle}`
                    : "Paid Online via Square"}
              </p>
              {confirmedOrder.receiptUrl && (
                <a
                  href={confirmedOrder.receiptUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-1 inline-block text-xs font-semibold text-queen-pink underline underline-offset-2 hover:text-queen-pink-dark"
                >
                  View Square Receipt →
                </a>
              )}
            </div>
          </div>

          <ul className="mt-6 space-y-2.5 text-sm">
            {confirmedOrder.items.map((entry) => (
              <li
                key={entry.key}
                className="flex items-center justify-between text-queen-dark"
              >
                <span>
                  {entry.quantity} × {entry.displayName}
                </span>
                <span className="font-semibold">
                  {formatPrice(entry.unitPrice * entry.quantity)}
                </span>
              </li>
            ))}
          </ul>

          <div className="mt-6 space-y-2 border-t border-queen-rose/30 pt-4 text-sm">
            <div className="flex justify-between text-queen-muted">
              <span>Subtotal</span>
              <span>{formatPrice(confirmedOrder.subtotal)}</span>
            </div>
            <div className="flex justify-between text-queen-muted">
              <span>Estimated Tax (8.25%)</span>
              <span>{formatPrice(confirmedOrder.tax)}</span>
            </div>
            {confirmedOrder.tip > 0 && (
              <div className="flex justify-between text-queen-muted">
                <span>Kitchen Tip</span>
                <span>{formatPrice(confirmedOrder.tip)}</span>
              </div>
            )}
            <div className="flex justify-between border-t border-queen-rose/30 pt-3 font-display text-lg font-extrabold text-queen-dark">
              <span>Total</span>
              <span className="text-queen-pink">
                {formatPrice(confirmedOrder.total)}
              </span>
            </div>
          </div>

          <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row sm:flex-wrap">
            <Link
              href="/account"
              className="w-full rounded-none bg-queen-pink px-7 py-3.5 text-center font-display text-xs font-bold uppercase tracking-wider text-white transition-colors hover:bg-queen-pink-dark sm:w-auto"
            >
              View Recent Orders
            </Link>
            <a
              href={siteConfig.mapUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full rounded-none border border-queen-dark/20 bg-white px-7 py-3.5 text-center font-display text-xs font-bold uppercase tracking-wider text-queen-dark transition-colors hover:border-queen-pink hover:text-queen-pink sm:w-auto"
            >
              Get Directions
            </a>
            <Link
              href="/menu"
              className="w-full rounded-none border border-queen-dark/20 bg-white px-7 py-3.5 text-center font-display text-xs font-bold uppercase tracking-wider text-queen-dark transition-colors hover:border-queen-pink hover:text-queen-pink sm:w-auto"
            >
              Back to Menu
            </Link>
          </div>
        </div>
      </div>
    );
  }

  // EMPTY CART STATE
  if (entries.length === 0) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-20 text-center sm:px-6 lg:px-8">
        <div className="rounded-none border border-queen-rose/40 bg-white p-10 shadow-sm">
          <h1 className="font-display text-2xl font-extrabold text-queen-dark sm:text-3xl">
            Your Cart Is Empty
          </h1>
          <p className="mt-2 text-sm text-queen-muted">
            Add your favorite pink tacos, combos, or a cold Pink Horchata from
            the menu before checking out.
          </p>
          <Link
            href="/menu"
            className="mt-6 inline-flex w-full items-center justify-center rounded-none bg-queen-pink px-8 py-4 font-display text-sm font-bold uppercase tracking-wider text-white transition-colors hover:bg-queen-pink-dark sm:w-auto"
          >
            Browse Full Menu
          </Link>
        </div>
      </div>
    );
  }

  // FULL CHECKOUT FORM + ORDER SUMMARY
  return (
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-extrabold tracking-tight text-queen-dark sm:text-4xl">
            Checkout
          </h1>
          <p className="mt-1 text-sm text-queen-muted">
            Complete your order details below — prepared hot and fresh at Taco
            Queen.
          </p>
        </div>
        <Link
          href="/menu"
          className="text-sm font-semibold text-queen-pink underline underline-offset-4 hover:text-queen-pink-dark"
        >
          ← Continue Browsing Menu
        </Link>
      </div>

      <form
        onSubmit={handlePlaceOrder}
        className="grid items-start gap-8 lg:grid-cols-12"
      >
        {/* Left Column: Checkout Steps */}
        <div className="space-y-8 lg:col-span-7">
          {errorMessage && (
            <div
              role="alert"
              className="rounded-none border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800"
            >
              {errorMessage}
            </div>
          )}

          {/* 1. Contact Info */}
          <section className="rounded-none border border-queen-rose/35 bg-white p-6 sm:p-8">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-xl font-extrabold text-queen-dark">
                1. Contact Details
              </h2>
              {!profile && (
                <Link
                  href="/account"
                  className="text-xs font-semibold text-queen-pink underline underline-offset-4 hover:text-queen-pink-dark"
                >
                  Sign in to autofill
                </Link>
              )}
            </div>

            <div className="mt-5 space-y-4">
              <div>
                <label htmlFor="checkout-name" className={LABEL_CLASS}>
                  Full Name
                </label>
                <input
                  id="checkout-name"
                  type="text"
                  required
                  value={effectiveName}
                  onChange={(e) => setNameInput(e.target.value)}
                  placeholder="Maria Lopez"
                  className={INPUT_CLASS}
                />
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="checkout-email" className={LABEL_CLASS}>
                    Email Address
                  </label>
                  <input
                    id="checkout-email"
                    type="email"
                    required
                    value={effectiveEmail}
                    onChange={(e) => setEmailInput(e.target.value)}
                    placeholder="you@example.com"
                    className={INPUT_CLASS}
                  />
                </div>
                <div>
                  <label htmlFor="checkout-phone" className={LABEL_CLASS}>
                    Phone Number
                  </label>
                  <input
                    id="checkout-phone"
                    type="tel"
                    required
                    value={effectivePhone}
                    onChange={(e) => setPhoneInput(e.target.value)}
                    placeholder="(346) 555-0142"
                    className={INPUT_CLASS}
                  />
                </div>
              </div>
            </div>
          </section>

          {/* 2. Pickup Details */}
          <section className="rounded-none border border-queen-rose/35 bg-white p-6 sm:p-8">
            <h2 className="font-display text-xl font-extrabold text-queen-dark">
              2. Pickup Details
            </h2>

            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-none border border-queen-pink bg-queen-blush px-4 py-3.5">
              <div>
                <p className="font-display text-sm font-bold uppercase tracking-wider text-queen-dark">
                  Pickup at Taco Queen
                </p>
                <p className="mt-0.5 text-xs text-queen-muted">
                  Ready in 15–20 mins · Free · {siteConfig.hours.days}{" "}
                  {siteConfig.hours.time}
                </p>
              </div>
              <a
                href={siteConfig.mapUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs font-bold uppercase tracking-wider text-queen-pink-dark underline underline-offset-4 hover:text-queen-pink"
              >
                Directions
              </a>
            </div>

            {/* Timing */}
            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <div>
                <p className={LABEL_CLASS}>When</p>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setTiming("asap")}
                    className={`rounded-none border py-2.5 text-xs font-bold uppercase tracking-wider transition-colors ${
                      timing === "asap"
                        ? "border-queen-pink bg-queen-pink text-white"
                        : "border-queen-rose/50 bg-white text-queen-dark hover:border-queen-pink"
                    }`}
                  >
                    ASAP
                  </button>
                  <button
                    type="button"
                    onClick={() => setTiming("scheduled")}
                    className={`rounded-none border py-2.5 text-xs font-bold uppercase tracking-wider transition-colors ${
                      timing === "scheduled"
                        ? "border-queen-pink bg-queen-pink text-white"
                        : "border-queen-rose/50 bg-white text-queen-dark hover:border-queen-pink"
                    }`}
                  >
                    Schedule
                  </button>
                </div>
              </div>

              {timing === "scheduled" && (
                <div>
                  <label htmlFor="checkout-slot" className={LABEL_CLASS}>
                    Select Time (Today)
                  </label>
                  <select
                    id="checkout-slot"
                    value={scheduledSlot}
                    onChange={(e) => setScheduledSlot(e.target.value)}
                    className={INPUT_CLASS}
                  >
                    {SCHEDULE_SLOTS.map((slot) => (
                      <option key={slot} value={slot}>
                        {slot}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            {/* Kitchen Instructions */}
            <div className="mt-5">
              <label htmlFor="checkout-notes" className={LABEL_CLASS}>
                Special Instructions (Optional)
              </label>
              <textarea
                id="checkout-notes"
                rows={3}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Extra salsa verde, no onion on birria, extra limes..."
                className={INPUT_CLASS}
              />
            </div>
          </section>

          {/* 3. Kitchen Tip & Payment */}
          <section className="rounded-none border border-queen-rose/35 bg-white p-6 sm:p-8">
            <h2 className="font-display text-xl font-extrabold text-queen-dark">
              3. Tip &amp; Payment
            </h2>

            {/* Tip Selector */}
            <div className="mt-5">
              <p className={LABEL_CLASS}>Add a Tip for Our Kitchen</p>
              <div className="grid grid-cols-5 gap-2">
                {([0, 10, 15, 20] as const).map((pct) => (
                  <button
                    key={pct}
                    type="button"
                    onClick={() => setTipChoice(pct)}
                    className={`rounded-none border py-2.5 text-xs font-bold uppercase transition-colors ${
                      tipChoice === pct
                        ? "border-queen-pink bg-queen-pink text-white"
                        : "border-queen-rose/50 bg-white text-queen-dark hover:border-queen-pink"
                    }`}
                  >
                    {pct === 0 ? "None" : `${pct}%`}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setTipChoice("custom")}
                  className={`rounded-none border py-2.5 text-xs font-bold uppercase transition-colors ${
                    tipChoice === "custom"
                      ? "border-queen-pink bg-queen-pink text-white"
                      : "border-queen-rose/50 bg-white text-queen-dark hover:border-queen-pink"
                  }`}
                >
                  Custom
                </button>
              </div>
              {tipChoice === "custom" && (
                <div className="mt-3 max-w-xs">
                  <label htmlFor="custom-tip" className="sr-only">
                    Custom Tip Amount
                  </label>
                  <input
                    id="custom-tip"
                    type="number"
                    min="0"
                    step="0.50"
                    value={customTip}
                    onChange={(e) => setCustomTip(e.target.value)}
                    placeholder="Enter dollar amount (e.g. 5.00)"
                    className={INPUT_CLASS}
                  />
                </div>
              )}
            </div>

            {/* Payment Method */}
            <div className="mt-6 border-t border-queen-rose/25 pt-6">
              <p className={LABEL_CLASS}>Payment Method</p>
              <div className="grid gap-3 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => setPaymentMethod("counter")}
                  className={`rounded-none border p-4 text-left transition-colors ${
                    paymentMethod === "counter"
                      ? "border-queen-pink bg-queen-blush"
                      : "border-queen-rose/40 bg-white hover:border-queen-pink/60"
                  }`}
                >
                  <p className="font-display text-sm font-bold uppercase tracking-wider text-queen-dark">
                    Pay at Pickup
                  </p>
                  <p className="mt-1 text-xs text-queen-muted">
                    Cash, Card, Apple Pay, or Google Pay at the counter
                  </p>
                </button>
                <button
                  type="button"
                  disabled={squareConfig.loaded && !squareConfig.enabled}
                  onClick={() => {
                    if (squareConfig.enabled) {
                      setErrorMessage(null);
                      setPaymentMethod("card");
                    }
                  }}
                  className={`rounded-none border p-4 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-55 ${
                    paymentMethod === "card"
                      ? "border-queen-pink bg-queen-blush"
                      : "border-queen-rose/40 bg-white hover:border-queen-pink/60"
                  }`}
                >
                  <p className="font-display text-sm font-bold uppercase tracking-wider text-queen-dark">
                    Pay Online (Card / Wallet)
                  </p>
                  {squareConfig.loaded && !squareConfig.enabled ? (
                    <p className="mt-1 text-xs text-queen-muted">
                      Online card checkout is currently unavailable — please use
                      Pay at Pickup
                    </p>
                  ) : (
                    <div className="mt-2 flex items-center gap-1.5">
                      {PAYMENT_BADGES.map((pm) => (
                        <div
                          key={pm.alt}
                          className="flex h-6 w-11 items-center justify-center rounded-none border border-neutral-200 bg-white px-1.5"
                        >
                          <Image
                            src={pm.src}
                            alt={pm.alt}
                            width={pm.width}
                            height={pm.height}
                            className="max-h-3.5 max-w-full object-contain"
                          />
                        </div>
                      ))}
                    </div>
                  )}
                </button>
              </div>

              {paymentMethod === "card" && squareConfig.enabled && (
                <SquareCardForm
                  ref={squareCardRef}
                  applicationId={squareConfig.applicationId}
                  locationId={squareConfig.locationId}
                  sdkUrl={squareConfig.sdkUrl}
                  totalAmount={grandTotal}
                  disabled={submitting}
                  onWalletToken={(token) => void submitSquarePayment(token)}
                  onWalletError={(msg) => setErrorMessage(msg)}
                />
              )}
            </div>
          </section>
        </div>

        {/* Right Column: Sticky Order Summary */}
        <aside className="lg:sticky lg:top-28 lg:col-span-5">
          <div className="rounded-none border border-queen-rose/40 bg-white p-6 shadow-sm sm:p-8">
            <h2 className="font-display text-xl font-extrabold text-queen-dark">
              Order Summary
            </h2>

            <ul className="mt-5 divide-y divide-queen-rose/25">
              {entries.map((entry) => (
                <li key={entry.key} className="flex items-center gap-3 py-3.5">
                  <div className="relative h-14 w-14 shrink-0 overflow-hidden bg-queen-blush">
                    <Image
                      src={entry.item.image}
                      alt={entry.displayName}
                      fill
                      sizes="56px"
                      className="object-cover"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-display text-sm font-bold text-queen-dark">
                      {entry.item.name}
                    </p>
                    {entry.selectedOption && (
                      <p className="text-xs font-semibold text-queen-pink-dark">
                        Meat: {entry.selectedOption.label}
                      </p>
                    )}
                    <div className="mt-1 flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => updateQuantity(entry.key, -1)}
                        aria-label={`Remove one ${entry.displayName}`}
                        className="flex h-6 w-6 items-center justify-center rounded-none border border-queen-rose/70 text-xs font-bold text-queen-dark hover:border-queen-pink hover:text-queen-pink"
                      >
                        −
                      </button>
                      <span className="w-5 text-center text-xs font-semibold text-queen-dark">
                        {entry.quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() => updateQuantity(entry.key, 1)}
                        aria-label={`Add one ${entry.displayName}`}
                        className="flex h-6 w-6 items-center justify-center rounded-none bg-queen-pink text-xs font-bold text-white hover:bg-queen-pink-dark"
                      >
                        +
                      </button>
                    </div>
                  </div>
                  <span className="font-display text-sm font-bold text-queen-dark">
                    {formatPrice(entry.unitPrice * entry.quantity)}
                  </span>
                </li>
              ))}
            </ul>

            <div className="mt-5 space-y-2.5 border-t border-queen-rose/30 pt-5 text-sm">
              <div className="flex justify-between text-queen-muted">
                <span>Subtotal</span>
                <span>{formatPrice(subtotal)}</span>
              </div>
              <div className="flex justify-between text-queen-muted">
                <span>Estimated Tax (8.25%)</span>
                <span>{formatPrice(tax)}</span>
              </div>
              <div className="flex justify-between text-queen-muted">
                <span>Kitchen Tip</span>
                <span>{formatPrice(tip)}</span>
              </div>
              <div className="flex justify-between border-t border-queen-rose/30 pt-3 font-display text-lg font-extrabold text-queen-dark">
                <span>Total</span>
                <span className="text-queen-pink">
                  {formatPrice(grandTotal)}
                </span>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="mt-6 w-full rounded-none bg-queen-pink px-6 py-4 font-display text-sm font-bold uppercase tracking-wider text-white transition-colors hover:bg-queen-pink-dark disabled:cursor-not-allowed disabled:opacity-60"
            >
              {submitting
                ? paymentMethod === "card"
                  ? "Processing Payment..."
                  : "Placing Order..."
                : paymentMethod === "card"
                  ? `Pay & Place Order · ${formatPrice(grandTotal)}`
                  : `Place Order · ${formatPrice(grandTotal)}`}
            </button>

            <p className="mt-3 text-center text-xs text-queen-muted">
              By placing your order you agree to our{" "}
              <Link
                href="/refunds-and-returns"
                className="underline underline-offset-2 hover:text-queen-pink"
              >
                Refunds &amp; Returns Policy
              </Link>
              .
            </p>
          </div>
        </aside>
      </form>
    </div>
  );
}
