import { NextRequest } from "next/server";

export const maxDuration = 60;

const ADMIN_EMAILS = new Set(["info@tacoqueens.com", "cgdiazv@gmail.com"]);

interface IdentityToolkitUser {
  localId?: string;
  email?: string;
  emailVerified?: boolean;
  customAttributes?: string;
  disabled?: boolean;
}

async function verifyAdminRequest(
  request: NextRequest
): Promise<
  { ok: true; uid: string } | { ok: false; status: number; error: string }
> {
  const authHeader = request.headers.get("authorization") ?? "";
  const idToken = authHeader.startsWith("Bearer ")
    ? authHeader.slice(7).trim()
    : "";

  if (!idToken) {
    return { ok: false, status: 401, error: "Missing authorization token." };
  }

  const apiKey = process.env.NEXT_PUBLIC_FIREBASE_API_KEY?.trim();
  if (!apiKey) {
    return {
      ok: false,
      status: 500,
      error: "Server is missing NEXT_PUBLIC_FIREBASE_API_KEY.",
    };
  }

  try {
    const res = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idToken }),
        cache: "no-store",
      }
    );

    if (!res.ok) {
      return {
        ok: false,
        status: 401,
        error:
          "Invalid or expired admin session. Please refresh and sign in again.",
      };
    }

    const payload = (await res.json()) as { users?: IdentityToolkitUser[] };
    const user = payload.users?.[0];
    if (!user?.localId || user.disabled) {
      return {
        ok: false,
        status: 401,
        error: "Invalid or disabled admin account.",
      };
    }

    let hasAdminClaim = false;
    if (user.customAttributes) {
      try {
        const claims = JSON.parse(user.customAttributes) as {
          admin?: boolean;
        };
        hasAdminClaim = claims.admin === true;
      } catch {
        hasAdminClaim = false;
      }
    }

    const email = (user.email ?? "").toLowerCase();
    const isAdmin =
      hasAdminClaim || (user.emailVerified === true && ADMIN_EMAILS.has(email));

    if (!isAdmin) {
      return { ok: false, status: 403, error: "Admin access required." };
    }

    return { ok: true, uid: user.localId };
  } catch (err) {
    return {
      ok: false,
      status: 500,
      error:
        err instanceof Error
          ? `Failed to verify admin session: ${err.message}`
          : "Failed to verify admin session.",
    };
  }
}

export async function GET(request: NextRequest) {
  try {
    const authCheck = await verifyAdminRequest(request);
    if (!authCheck.ok) {
      return Response.json(
        { error: authCheck.error },
        { status: authCheck.status }
      );
    }

    const { listCustomersForAdmin } = await import("@/lib/customer-store");
    const customers = await listCustomersForAdmin();
    return Response.json({ ok: true, customers });
  } catch (err) {
    return Response.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Failed to load customers from Firestore.",
      },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const authCheck = await verifyAdminRequest(request);
    if (!authCheck.ok) {
      return Response.json(
        { error: authCheck.error },
        { status: authCheck.status }
      );
    }

    let body: {
      action?: string;
      customerId?: string;
      notes?: string;
    } = {};

    try {
      body = (await request.json()) as typeof body;
    } catch {
      return Response.json(
        { error: "Invalid JSON payload." },
        { status: 400 }
      );
    }

    const {
      backfillCustomersFromOrders,
      listCustomersForAdmin,
      syncCustomersWithSquare,
      updateCustomerNotes,
    } = await import("@/lib/customer-store");

    if (body.action === "sync-square") {
      try {
        const result = await syncCustomersWithSquare();
        const customers = await listCustomersForAdmin();
        const parts = [
          `Pulled ${result.pulledFromSquare} from Square (${result.createdInFirestore} new, ${result.updatedInFirestore} updated)`,
          `pushed ${result.pushedToSquare} website ${result.pushedToSquare === 1 ? "customer" : "customers"} to Square`,
        ];
        if (result.pushFailures > 0) {
          parts.push(`${result.pushFailures} skipped`);
        }
        return Response.json({
          ok: true,
          ...result,
          customers,
          message: `Square customer sync complete: ${parts.join(" · ")}.`,
        });
      } catch (err) {
        return Response.json(
          {
            error:
              err instanceof Error
                ? err.message
                : "Failed to sync customers with Square.",
          },
          { status: 400 }
        );
      }
    }

    if (body.action === "backfill-orders") {
      try {
        const result = await backfillCustomersFromOrders();
        const customers = await listCustomersForAdmin();
        return Response.json({
          ok: true,
          ...result,
          customers,
          message: `Imported from ${result.ordersScanned} orders (${result.customersCreated} new ${result.customersCreated === 1 ? "customer" : "customers"}, ${result.customersUpdated} updated).`,
        });
      } catch (err) {
        return Response.json(
          {
            error:
              err instanceof Error
                ? err.message
                : "Failed to import customers from orders.",
          },
          { status: 500 }
        );
      }
    }

    if (body.action === "update-notes") {
      const customerId = (body.customerId ?? "").trim();
      const notes =
        typeof body.notes === "string" ? body.notes.trim().slice(0, 1000) : "";
      if (!customerId) {
        return Response.json(
          { error: "Customer ID is required." },
          { status: 400 }
        );
      }

      await updateCustomerNotes(customerId, notes);
      return Response.json({ ok: true, customerId, notes });
    }

    return Response.json({ error: "Unsupported action." }, { status: 400 });
  } catch (err) {
    return Response.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Unexpected server error handling customers request.",
      },
      { status: 500 }
    );
  }
}
