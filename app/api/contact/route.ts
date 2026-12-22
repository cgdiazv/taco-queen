import { MENU_CATEGORIES, MENU_ITEMS } from "@/data/menu";
import { siteConfig } from "@/data/site";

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
  notes?: string;
  items?: OrderItemPayload[];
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

    return Response.json(
      {
        ok: true,
        reference,
        message: `Thank you, ${name}! Pickup request ${reference} has been received. We'll reach out to ${phone} when your food is hot and ready.`,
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
