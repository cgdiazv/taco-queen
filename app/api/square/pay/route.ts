import crypto from "node:crypto";
import { NextRequest } from "next/server";

export const maxDuration = 60;

const SQUARE_API_VERSION = "2025-01-23";
const HOUSTON_TAX_RATE = 0.0825;

interface PayItemPayload {
  id: string;
  name: string;
  quantity: number;
  price: number;
}

interface SquarePayRequestPayload {
  sourceId?: string;
  verificationToken?: string;
  idempotencyKey?: string;
  name?: string;
  email?: string;
  phone?: string;
  userId?: string;
  fulfillment?: "pickup" | "delivery";
  timing?: string;
  deliveryAddress?: string;
  kitchenNotes?: string;
  notes?: string;
  items?: PayItemPayload[];
  tip?: number;
}

interface SquareErrorItem {
  category?: string;
  code?: string;
  detail?: string;
}

interface SquareOrderResponse {
  order?: {
    id?: string;
    total_money?: { amount?: number; currency?: string };
    total_tax_money?: { amount?: number; currency?: string };
  };
  errors?: SquareErrorItem[];
}

interface SquarePaymentResponse {
  payment?: {
    id?: string;
    status?: string;
    order_id?: string;
    receipt_url?: string;
    total_money?: { amount?: number; currency?: string };
    amount_money?: { amount?: number; currency?: string };
    tip_money?: { amount?: number; currency?: string };
    card_details?: {
      card?: {
        card_brand?: string;
        last_4?: string;
      };
    };
    wallet_details?: {
      brand?: string;
    };
  };
  errors?: SquareErrorItem[];
}

function formatFriendlySquareError(
  errors: SquareErrorItem[] | undefined,
  fallback: string
): string {
  const first = errors?.[0];
  if (!first) return fallback;

  switch (first.code) {
    case "CARD_DECLINED":
    case "GENERIC_DECLINE":
      return "Your card was declined. Please check your card details or try another payment method.";
    case "CVV_FAILURE":
      return "The security code (CVV) did not match. Please double-check and try again.";
    case "ADDRESS_VERIFICATION_FAILURE":
      return "The billing ZIP/postal code did not match your card. Please verify and try again.";
    case "INVALID_EXPIRATION":
    case "CARD_EXPIRED":
      return "Your card appears to be expired. Please check the expiration date or use another card.";
    case "INSUFFICIENT_FUNDS":
      return "Insufficient funds on this card. Please try another payment method.";
    case "INVALID_CARD":
    case "PAN_FAILURE":
      return "Invalid card number. Please double-check your card details.";
    case "INSUFFICIENT_SCOPES":
      return "Square online payments permissions need to be reconnected by the store owner.";
    default:
      return first.detail || fallback;
  }
}

function formatPaymentTitle(
  cardBrand?: string,
  cardLast4?: string,
  walletBrand?: string
): string {
  if (walletBrand) {
    const cleanWallet = walletBrand
      .replace(/_/g, " ")
      .toLowerCase()
      .replace(/\b\w/g, (ch) => ch.toUpperCase());
    if (cardLast4) return `${cleanWallet} (•••• ${cardLast4})`;
    return cleanWallet;
  }
  if (cardBrand && cardLast4) {
    const cleanBrand = cardBrand
      .replace(/_/g, " ")
      .toLowerCase()
      .replace(/\b\w/g, (ch) => ch.toUpperCase());
    return `${cleanBrand} •••• ${cardLast4}`;
  }
  return "Credit Card (Square)";
}

export async function POST(request: NextRequest) {
  try {
    let payload: SquarePayRequestPayload;
    try {
      payload = (await request.json()) as SquarePayRequestPayload;
    } catch {
      return Response.json(
        { error: "Invalid JSON payload." },
        { status: 400 }
      );
    }

    const sourceId = payload.sourceId?.trim() || "";
    const name = payload.name?.trim() || "";
    const email = payload.email?.trim() || "";
    const phone = payload.phone?.trim() || "";
    const items = Array.isArray(payload.items) ? payload.items : [];

    if (!sourceId) {
      return Response.json(
        { error: "Missing Square payment token. Please enter your card details." },
        { status: 400 }
      );
    }
    if (name.length < 2) {
      return Response.json(
        { error: "Please provide your full name." },
        { status: 400 }
      );
    }
    if (!phone) {
      return Response.json(
        { error: "Please provide a phone number for pickup updates." },
        { status: 400 }
      );
    }
    if (items.length === 0) {
      return Response.json(
        { error: "Your cart is empty." },
        { status: 400 }
      );
    }

    // Validate line items
    const cleanItems = items.slice(0, 50).map((item) => ({
      id: String(item.id || "item").slice(0, 100),
      name: String(item.name || "Menu Item").slice(0, 160),
      quantity: Math.max(1, Math.min(100, Math.round(Number(item.quantity) || 1))),
      price: Number(item.price),
    }));

    if (
      cleanItems.some(
        (item) => !Number.isFinite(item.price) || item.price <= 0 || item.price > 1000
      )
    ) {
      return Response.json(
        { error: "One or more cart items has an invalid price." },
        { status: 400 }
      );
    }

    const [
      { getSquareBaseUrl, getSquareCheckoutConfig, getValidSquareConnection },
      { findOrCreateSquareCustomer, upsertCustomerFromOrder },
      { createFirestoreOrder },
      { sendOrderEmails },
      { getNextOrderNumber },
    ] = await Promise.all([
      import("@/lib/square-store"),
      import("@/lib/customer-store"),
      import("@/lib/firestore-rest"),
      import("@/lib/order-email"),
      import("@/lib/order-sequence"),
    ]);

    const [conn, checkoutConfig] = await Promise.all([
      getValidSquareConnection(),
      getSquareCheckoutConfig(),
    ]);

    if (!conn || !checkoutConfig.enabled || !checkoutConfig.locationId) {
      return Response.json(
        {
          error:
            "Online card payments are currently unavailable. Please choose Pay at Pickup.",
        },
        { status: 503 }
      );
    }

    const baseUrl = getSquareBaseUrl(conn.environment);
    const locationId = checkoutConfig.locationId;
    const fulfillment = payload.fulfillment === "delivery" ? "delivery" : "pickup";
    const timing = payload.timing?.trim() || "ASAP (15–20 mins)";
    const kitchenNotes = payload.kitchenNotes?.trim() || "";
    const tipDollars =
      typeof payload.tip === "number" && Number.isFinite(payload.tip) && payload.tip > 0
        ? Number(Math.min(payload.tip, 500).toFixed(2))
        : 0;
    const tipCents = Math.round(tipDollars * 100);

    // Authoritative subtotal & fallback tax in cents
    const subtotalCents = cleanItems.reduce(
      (sum, item) => sum + Math.round(item.price * 100) * item.quantity,
      0
    );
    let taxCents = Math.round(subtotalCents * HOUSTON_TAX_RATE);
    let orderAmountCents = subtotalCents + taxCents;

    // 1. Best-effort link/create Square Customer so POS shows buyer profile
    let squareCustomerId = "";
    try {
      const custRes = await findOrCreateSquareCustomer(conn, {
        name,
        email,
        phone,
        referenceId: payload.userId?.trim() || email || phone,
      });
      if (custRes.squareCustomerId) {
        squareCustomerId = custRes.squareCustomerId;
      }
    } catch {
      // Non-fatal; payment can proceed without Square customer ID
    }

    // 2. Create Square POS Order (so line items, tax, and pickup fulfillment show in Square POS)
    let squareOrderId = "";
    const paymentKey =
      payload.idempotencyKey?.trim().slice(0, 45) || crypto.randomUUID();

    if (checkoutConfig.syncOrders) {
      const pickupNote = [
        `Pickup: ${timing}`,
        kitchenNotes ? `Kitchen Notes: ${kitchenNotes}` : "",
      ]
        .filter(Boolean)
        .join(" | ")
        .slice(0, 500);

      const orderBody: Record<string, unknown> = {
        idempotency_key: crypto.randomUUID(),
        order: {
          location_id: locationId,
          source: { name: "Taco Queen Website" },
          ...(squareCustomerId ? { customer_id: squareCustomerId } : {}),
          line_items: cleanItems.map((item) => ({
            name: item.name,
            quantity: String(item.quantity),
            base_price_money: {
              amount: Math.round(item.price * 100),
              currency: "USD",
            },
          })),
          taxes: [
            {
              uid: "tx-sales-tax",
              name: "Houston Sales Tax",
              percentage: "8.25",
              scope: "ORDER",
            },
          ],
          fulfillments: [
            {
              type: "PICKUP",
              state: "PROPOSED",
              pickup_details: {
                schedule_type: "ASAP",
                note: pickupNote,
                recipient: {
                  display_name: name,
                  ...(email ? { email_address: email } : {}),
                  ...(phone ? { phone_number: phone } : {}),
                },
              },
            },
          ],
        },
      };

      const orderRes = await fetch(`${baseUrl}/v2/orders`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${conn.accessToken}`,
          "Square-Version": SQUARE_API_VERSION,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(orderBody),
      });

      const orderData = (await orderRes.json()) as SquareOrderResponse;
      if (orderRes.ok && orderData.order?.id) {
        squareOrderId = orderData.order.id;
        if (typeof orderData.order.total_money?.amount === "number") {
          orderAmountCents = orderData.order.total_money.amount;
        }
        if (typeof orderData.order.total_tax_money?.amount === "number") {
          taxCents = orderData.order.total_tax_money.amount;
        }
      } else {
        console.error(
          "[Square Pay] Order creation warning (continuing with direct payment):",
          orderData.errors
        );
      }
    }

    // 3. Charge the card / digital wallet via Square Payments API
    const paymentBody: Record<string, unknown> = {
      idempotency_key: paymentKey,
      source_id: sourceId,
      autocomplete: true,
      location_id: locationId,
      amount_money: {
        amount: orderAmountCents,
        currency: "USD",
      },
      ...(tipCents > 0
        ? {
            tip_money: {
              amount: tipCents,
              currency: "USD",
            },
          }
        : {}),
      ...(squareOrderId ? { order_id: squareOrderId } : {}),
      ...(squareCustomerId ? { customer_id: squareCustomerId } : {}),
      ...(email ? { buyer_email_address: email } : {}),
      ...(payload.verificationToken?.trim()
        ? { verification_token: payload.verificationToken.trim() }
        : {}),
      note: `Taco Queen Online Order — ${name} (${timing})`.slice(0, 500),
    };

    const payRes = await fetch(`${baseUrl}/v2/payments`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${conn.accessToken}`,
        "Square-Version": SQUARE_API_VERSION,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(paymentBody),
    });

    const payData = (await payRes.json()) as SquarePaymentResponse;
    const payment = payData.payment;

    if (
      !payRes.ok ||
      !payment?.id ||
      (payment.status !== "COMPLETED" && payment.status !== "APPROVED")
    ) {
      const friendly = formatFriendlySquareError(
        payData.errors,
        "Payment could not be completed. Please check your card and try again."
      );
      return Response.json(
        { error: friendly, squareErrors: payData.errors },
        { status: payRes.status >= 400 && payRes.status < 500 ? payRes.status : 402 }
      );
    }

    // 4. Payment succeeded! Reserve correlative order number & persist everything
    const reference = await getNextOrderNumber();
    const cardBrand = payment.card_details?.card?.card_brand || "";
    const cardLast4 = payment.card_details?.card?.last_4 || "";
    const walletBrand = payment.wallet_details?.brand || "";
    const paymentMethodTitle = formatPaymentTitle(
      cardBrand,
      cardLast4,
      walletBrand
    );
    const receiptUrl = payment.receipt_url || "";

    const finalSubtotal = Number((subtotalCents / 100).toFixed(2));
    const finalTax = Number((taxCents / 100).toFixed(2));
    const finalTip = Number((tipCents / 100).toFixed(2));
    const finalTotal = Number(
      ((orderAmountCents + tipCents) / 100).toFixed(2)
    );

    const authHeader = request.headers.get("authorization") ?? "";
    const bearerToken = authHeader.startsWith("Bearer ")
      ? authHeader.slice(7).trim()
      : undefined;

    const combinedNotes = [
      `Fulfillment: Pickup (${timing})`,
      `Payment: Paid Online via ${paymentMethodTitle}`,
      kitchenNotes ? `Kitchen Notes: ${kitchenNotes}` : "",
    ]
      .filter(Boolean)
      .join(" | ");

    const [orderSaved, customerResult, emailResults] = await Promise.all([
      createFirestoreOrder(
        {
          reference,
          orderNumber: reference,
          source: "website",
          customerName: name,
          customerEmail: email,
          customerPhone: phone,
          fulfillment,
          timing,
          deliveryAddress: payload.deliveryAddress?.trim() || "",
          paymentMethod: "card",
          paymentMethodTitle,
          paymentStatus: "paid",
          squareOrderId: squareOrderId || payment.order_id || "",
          squarePaymentId: payment.id,
          receiptUrl,
          cardBrand,
          cardLast4,
          shippingMethodTitle:
            fulfillment === "pickup"
              ? "Local Pickup (Taco Queen)"
              : "Local Delivery (Taco Queen)",
          items: cleanItems,
          subtotal: finalSubtotal,
          tax: finalTax,
          deliveryFee: 0,
          tip: finalTip,
          total: finalTotal,
          notes: combinedNotes,
          userId: payload.userId?.trim() || "",
        },
        bearerToken
      ),
      upsertCustomerFromOrder({
        name,
        email,
        phone,
        userId: payload.userId?.trim() || "",
        orderTotal: finalTotal,
      }),
      sendOrderEmails({
        reference,
        customerName: name,
        customerEmail: email || undefined,
        customerPhone: phone,
        fulfillment,
        timing,
        deliveryAddress: payload.deliveryAddress?.trim() || undefined,
        paymentMethod: "card",
        items: cleanItems,
        subtotal: finalSubtotal,
        tax: finalTax,
        deliveryFee: 0,
        tip: finalTip,
        total: finalTotal,
        kitchenNotes: kitchenNotes || undefined,
        notes: combinedNotes,
      }),
    ]);

    return Response.json(
      {
        ok: true,
        reference,
        orderSaved,
        customerSynced: Boolean(customerResult.customerId),
        squarePaymentId: payment.id,
        squareOrderId: squareOrderId || payment.order_id || "",
        receiptUrl,
        paymentMethodTitle,
        cardBrand,
        cardLast4,
        subtotal: finalSubtotal,
        tax: finalTax,
        tip: finalTip,
        total: finalTotal,
        emailSent: emailResults.admin.sent,
        customerEmailSent: emailResults.customer.sent,
      },
      { status: 201 }
    );
  } catch (err) {
    return Response.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "An unexpected error occurred while processing your payment.",
      },
      { status: 500 }
    );
  }
}
