import { NextRequest } from "next/server";
import { verifyAdminRequest } from "@/lib/admin-auth";

export const maxDuration = 60;

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const authCheck = await verifyAdminRequest(request);
    if (!authCheck.ok) {
      return Response.json(
        { error: authCheck.error },
        { status: authCheck.status }
      );
    }

    const { id } = await context.params;
    const customerId = (id ?? "").trim();
    if (!customerId) {
      return Response.json(
        { error: "Customer ID is required." },
        { status: 400 }
      );
    }

    const { getCustomerByIdForAdmin } = await import("@/lib/customer-store");
    const result = await getCustomerByIdForAdmin(customerId);
    if (!result) {
      return Response.json({ error: "Customer not found." }, { status: 404 });
    }

    return Response.json({ ok: true, ...result });
  } catch (err) {
    return Response.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Failed to load customer details.",
      },
      { status: 500 }
    );
  }
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const authCheck = await verifyAdminRequest(request);
    if (!authCheck.ok) {
      return Response.json(
        { error: authCheck.error },
        { status: authCheck.status }
      );
    }

    const { id } = await context.params;
    const customerId = (id ?? "").trim();
    if (!customerId) {
      return Response.json(
        { error: "Customer ID is required." },
        { status: 400 }
      );
    }

    let body: {
      name?: string;
      email?: string;
      phone?: string;
      company?: string;
      address?: string;
      city?: string;
      state?: string;
      postcode?: string;
      country?: string;
      source?: "website" | "square_pos" | "both";
      notes?: string;
      syncToSquare?: boolean;
    } = {};

    try {
      body = (await request.json()) as typeof body;
    } catch {
      return Response.json(
        { error: "Invalid JSON payload." },
        { status: 400 }
      );
    }

    const name = (body.name ?? "").trim();
    if (!name) {
      return Response.json(
        { error: "Customer name is required." },
        { status: 400 }
      );
    }

    const { updateCustomerForAdmin } = await import("@/lib/customer-store");
    const result = await updateCustomerForAdmin(customerId, {
      name,
      email: body.email ?? "",
      phone: body.phone ?? "",
      company: body.company ?? "",
      address: body.address ?? "",
      city: body.city ?? "",
      state: body.state ?? "",
      postcode: body.postcode ?? "",
      country: body.country ?? "",
      source: body.source,
      notes: body.notes ?? "",
      syncToSquare: Boolean(body.syncToSquare),
    });

    return Response.json({ ok: true, ...result });
  } catch (err) {
    return Response.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Failed to update customer details.",
      },
      { status: 500 }
    );
  }
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const authCheck = await verifyAdminRequest(request);
    if (!authCheck.ok) {
      return Response.json(
        { error: authCheck.error },
        { status: authCheck.status }
      );
    }

    const { id } = await context.params;
    const customerId = (id ?? "").trim();
    if (!customerId) {
      return Response.json(
        { error: "Customer ID is required." },
        { status: 400 }
      );
    }

    const { deleteCustomerForAdmin } = await import("@/lib/customer-store");
    await deleteCustomerForAdmin(customerId);
    return Response.json({ ok: true, deleted: true });
  } catch (err) {
    return Response.json(
      {
        error:
          err instanceof Error ? err.message : "Failed to delete customer.",
      },
      { status: 500 }
    );
  }
}
