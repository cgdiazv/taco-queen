import { NextRequest } from "next/server";
import { verifyAdminRequest } from "@/lib/admin-auth";

export const maxDuration = 60;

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
