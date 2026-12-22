import { MENU_CATEGORIES, MENU_ITEMS } from "@/data/menu";
import { siteConfig } from "@/data/site";
import { sendCateringEmails, sendOrderEmails } from "@/lib/order-email";

interface OrderItemPayload {
  id: string;
  name: string;
  quantity: number;
  price: number;
}

interface ContactOrOrderPayload {
  type?: "order" | "contact" | "catering";
  name?: string;
  phone?: string;
  email?: string;
  fulfillment?: "pickup" | "delivery";
  timing?: string;
  deliveryAddress?: string;
  paymentMethod?: "counter" | "card";
  address?: string;
  apt?: string;
  city?: string;
  state?: string;
  zipCode?: string;
  eventDate?: string;
  attendees?: number;
  kitchenNotes?: string;
  notes?: string;
  items?: OrderItemPayload[];
  subtotal?: number;
  tax?: number;
  deliveryFee?: number;
  tip?: number;
  total?: number;
}

export async function GET() {
  return Response.json({
    restaurant: siteConfig.name,
    tagline: siteConfig.tagline,
    categories: MENU_CATEGORIES.length,
    menuItems: MENU_ITEMS.length,
    status: "open",
  });
}

export async function POST(request: Request) {
  let payload: ContactOrOrderPayload;

  try {
    payload = (await request.json()) as ContactOrOrderPayload;
  } catch {
    return Response.json(
      { error: "Invalid JSON payload." },
      { status: 400 }
    );
  }

  const name = payload.name?.trim();
  const phone = payload.phone?.trim();
  const type = payload.type ?? "contact";

  if (!name || name.length < 2) {
    return Response.json(
      { error: "Please provide your name." },
      { status: 400 }
    );
  }

  if (type === "order") {
    if (!phone) {
      return Response.json(
        { error: "Please provide a phone number for pickup updates." },
        { status: 400 }
      );
    }
    if (!Array.isArray(payload.items) || payload.items.length === 0) {
      return Response.json(
        { error: "Please add at least one menu item to your order." },
        { status: 400 }
      );
    }

    const reference = `TQ-${Date.now().toString(36).toUpperCase().slice(-6)}`;
    const items = payload.items;
    const computedSubtotal = items.reduce(
      (sum, item) => sum + item.price * item.quantity,
      0
    );
    const total =
      typeof payload.total === "number" && Number.isFinite(payload.total)
        ? payload.total
        : computedSubtotal;

    const emailResults = await sendOrderEmails({
      reference,
      customerName: name,
      customerEmail: payload.email?.trim() || undefined,
      customerPhone: phone,
      fulfillment: payload.fulfillment === "delivery" ? "delivery" : "pickup",
      timing: payload.timing?.trim() || undefined,
      deliveryAddress: payload.deliveryAddress?.trim() || undefined,
      paymentMethod: payload.paymentMethod === "card" ? "card" : "counter",
      items,
      subtotal:
        typeof payload.subtotal === "number"
          ? payload.subtotal
          : computedSubtotal,
      tax: typeof payload.tax === "number" ? payload.tax : undefined,
      deliveryFee:
        typeof payload.deliveryFee === "number"
          ? payload.deliveryFee
          : undefined,
      tip: typeof payload.tip === "number" ? payload.tip : undefined,
      total,
      kitchenNotes: payload.kitchenNotes?.trim() || undefined,
      notes: payload.notes?.trim() || undefined,
    });

    return Response.json(
      {
        ok: true,
        reference,
        emailSent: emailResults.admin.sent,
        customerEmailSent: emailResults.customer.sent,
        message: `Thank you, ${name}! Pickup request ${reference} has been received. We'll reach out to ${phone} when your food is hot and ready.`,
      },
      { status: 201 }
    );
  }

  if (type === "catering") {
    const email = payload.email?.trim();
    if (!email || !phone) {
      return Response.json(
        { error: "Please provide both your email and phone number." },
        { status: 400 }
      );
    }

    const reference = `TQ-CAT-${Date.now().toString(36).toUpperCase().slice(-5)}`;
    const dateNote = payload.eventDate ? ` for ${payload.eventDate}` : "";

    const emailResults = await sendCateringEmails({
      reference,
      customerName: name,
      customerEmail: email,
      customerPhone: phone,
      address: payload.address?.trim() || undefined,
      apt: payload.apt?.trim() || undefined,
      city: payload.city?.trim() || undefined,
      state: payload.state?.trim() || undefined,
      zipCode: payload.zipCode?.trim() || undefined,
      eventDate: payload.eventDate?.trim() || undefined,
      attendees:
        typeof payload.attendees === "number" && Number.isFinite(payload.attendees)
          ? payload.attendees
          : undefined,
      notes: payload.notes?.trim() || undefined,
    });

    return Response.json(
      {
        ok: true,
        reference,
        emailSent: emailResults.admin.sent,
        customerEmailSent: emailResults.customer.sent,
        message: `Thank you, ${name}! Catering request ${reference}${dateNote} has been received. A confirmation email is on its way to ${email}, and our team will reach out to ${phone} soon.`,
      },
      { status: 201 }
    );
  }

  return Response.json(
    {
      ok: true,
      message: `Thank you, ${name}! We received your message and our Taco Queen team will get back to you soon.`,
    },
    { status: 201 }
  );
}
