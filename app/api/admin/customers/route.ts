import { FieldValue } from "firebase-admin/firestore";
import { NextRequest } from "next/server";
import {
  backfillCustomersFromOrders,
  listCustomersForAdmin,
  syncCustomersWithSquare,
} from "@/lib/customer-store";
import { getAdminAuth, getAdminDb } from "@/lib/firebase-admin";

export const runtime = "nodejs";
export const maxDuration = 60;

const ADMIN_EMAILS = new Set(["info@tacoqueens.com", "cgdiazv@gmail.com"]);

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

  const adminAuth = getAdminAuth();
  if (!adminAuth) {
    return {
      ok: false,
      status: 500,
      error:
        "Firebase Admin SDK is not configured on this server. Add FIREBASE_SERVICE_ACCOUNT_KEY to your environment variables.",
    };
  }

  try {
    const decoded = await adminAuth.verifyIdToken(idToken);
    const email = (decoded.email ?? "").toLowerCase();
    const isAdmin =
      decoded.admin === true ||
      (decoded.email_verified === true && ADMIN_EMAILS.has(email));

    if (!isAdmin) {
      return { ok: false, status: 403, error: "Admin access required." };
    }

    return { ok: true, uid: decoded.uid };
  } catch {
    return {
      ok: false,
      status: 401,
      error:
        "Invalid or expired admin session. Please refresh and sign in again.",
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

      const adminDb = getAdminDb();
      if (!adminDb) {
        return Response.json(
          {
            error:
              "Firebase Admin SDK is not configured on this server. Add FIREBASE_SERVICE_ACCOUNT_KEY to your environment variables.",
          },
          { status: 500 }
        );
      }

      await adminDb.collection("customers").doc(customerId).set(
        {
          notes,
          updatedAt: FieldValue.serverTimestamp(),
        },
        { merge: true }
      );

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
