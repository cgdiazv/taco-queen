import crypto from "node:crypto";
import { FieldValue, Timestamp } from "firebase-admin/firestore";
import { getAdminDb } from "@/lib/firebase-admin";
import {
  getSquareBaseUrl,
  getValidSquareConnection,
  type SquareConnectionRecord,
} from "@/lib/square-store";

export type CustomerSource = "website" | "square_pos" | "both";

export interface UpsertOrderCustomerInput {
  name: string;
  email?: string;
  phone?: string;
  userId?: string;
  orderTotal: number;
}

interface SquareCustomerPayload {
  id: string;
  given_name?: string;
  family_name?: string;
  company_name?: string;
  email_address?: string;
  phone_number?: string;
  reference_id?: string;
  note?: string;
  created_at?: string;
}

interface SquareErrorResponse {
  errors?: Array<{ code?: string; detail?: string; category?: string }>;
}

const CUSTOMERS_COLLECTION = "customers";
const SQUARE_API_VERSION = "2025-01-23";

export function normalizeEmail(email?: string): string {
  return (email ?? "").trim().toLowerCase();
}

export function normalizePhone(phone?: string): string {
  const digits = (phone ?? "").replace(/\D/g, "");
  if (!digits) return "";
  if (digits.length === 10) return `+1${digits}`;
  if (digits.length === 11 && digits.startsWith("1")) return `+${digits}`;
  return `+${digits}`;
}

function splitFullName(fullName: string): {
  givenName: string;
  familyName: string;
} {
  const trimmed = fullName.trim();
  if (!trimmed) return { givenName: "Guest", familyName: "" };
  const parts = trimmed.split(/\s+/);
  if (parts.length === 1) return { givenName: parts[0], familyName: "" };
  return {
    givenName: parts[0],
    familyName: parts.slice(1).join(" "),
  };
}

function formatSquareCustomerName(c: SquareCustomerPayload): string {
  const full = [c.given_name, c.family_name]
    .map((p) => (p ?? "").trim())
    .filter(Boolean)
    .join(" ");
  if (full) return full;
  if (c.company_name?.trim()) return c.company_name.trim();
  if (c.email_address?.trim()) return c.email_address.trim();
  if (c.phone_number?.trim()) return c.phone_number.trim();
  return "Square Customer";
}

function mergeSources(
  existing: string | undefined,
  incoming: "website" | "square_pos"
): CustomerSource {
  if (existing === "both") return "both";
  if (existing === "website" && incoming === "square_pos") return "both";
  if (existing === "square_pos" && incoming === "website") return "both";
  return incoming;
}

async function squareFetch(
  conn: SquareConnectionRecord,
  path: string,
  init: RequestInit = {}
): Promise<Response> {
  return fetch(`${getSquareBaseUrl(conn.environment)}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${conn.accessToken}`,
      "Square-Version": SQUARE_API_VERSION,
      "Content-Type": "application/json",
      ...(init.headers ?? {}),
    },
  });
}

async function findSquareCustomerId(
  conn: SquareConnectionRecord,
  email: string,
  phoneNormalized: string
): Promise<string | null> {
  if (email) {
    const res = await squareFetch(conn, "/v2/customers/search", {
      method: "POST",
      body: JSON.stringify({
        limit: 1,
        query: {
          filter: {
            email_address: { exact: email },
          },
        },
      }),
    });
    if (res.ok) {
      const data = (await res.json()) as {
        customers?: SquareCustomerPayload[];
      };
      if (data.customers?.[0]?.id) {
        return data.customers[0].id;
      }
    }
  }

  if (phoneNormalized) {
    const res = await squareFetch(conn, "/v2/customers/search", {
      method: "POST",
      body: JSON.stringify({
        limit: 1,
        query: {
          filter: {
            phone_number: { exact: phoneNormalized },
          },
        },
      }),
    });
    if (res.ok) {
      const data = (await res.json()) as {
        customers?: SquareCustomerPayload[];
      };
      if (data.customers?.[0]?.id) {
        return data.customers[0].id;
      }
    }
  }

  return null;
}

export async function findOrCreateSquareCustomer(
  conn: SquareConnectionRecord,
  input: {
    name: string;
    email?: string;
    phone?: string;
    referenceId?: string;
  }
): Promise<{ squareCustomerId: string | null; error?: string }> {
  const email = normalizeEmail(input.email);
  const phoneNormalized = normalizePhone(input.phone);

  if (!email && !phoneNormalized) {
    return { squareCustomerId: null };
  }

  try {
    const existingId = await findSquareCustomerId(conn, email, phoneNormalized);
    if (existingId) {
      return { squareCustomerId: existingId };
    }

    const { givenName, familyName } = splitFullName(input.name);
    const body: Record<string, string> = {
      idempotency_key: crypto.randomUUID(),
      given_name: givenName,
    };
    if (familyName) body.family_name = familyName;
    if (email) body.email_address = email;
    if (phoneNormalized) body.phone_number = phoneNormalized;
    if (input.referenceId) body.reference_id = input.referenceId;

    const createRes = await squareFetch(conn, "/v2/customers", {
      method: "POST",
      body: JSON.stringify(body),
    });

    const payload = (await createRes.json()) as {
      customer?: SquareCustomerPayload;
    } & SquareErrorResponse;

    if (!createRes.ok || !payload.customer?.id) {
      const detail =
        payload.errors?.[0]?.detail ||
        `Square Customers API returned HTTP ${createRes.status}.`;
      return { squareCustomerId: null, error: detail };
    }

    return { squareCustomerId: payload.customer.id };
  } catch (err) {
    return {
      squareCustomerId: null,
      error:
        err instanceof Error
          ? err.message
          : "Failed to reach Square Customers API.",
    };
  }
}

async function findExistingCustomerDoc(params: {
  squareCustomerId?: string;
  email?: string;
  phoneNormalized?: string;
}) {
  const adminDb = getAdminDb();
  if (!adminDb) return null;
  const col = adminDb.collection(CUSTOMERS_COLLECTION);

  if (params.squareCustomerId) {
    const snap = await col
      .where("squareCustomerId", "==", params.squareCustomerId)
      .limit(1)
      .get();
    if (!snap.empty) return snap.docs[0];
  }

  if (params.email) {
    const snap = await col.where("email", "==", params.email).limit(1).get();
    if (!snap.empty) return snap.docs[0];
  }

  if (params.phoneNormalized) {
    const snap = await col
      .where("phoneNormalized", "==", params.phoneNormalized)
      .limit(1)
      .get();
    if (!snap.empty) return snap.docs[0];
  }

  return null;
}

export async function upsertCustomerFromOrder(
  input: UpsertOrderCustomerInput
): Promise<{ customerId: string | null; squareCustomerId: string | null }> {
  const adminDb = getAdminDb();
  if (!adminDb) {
    return { customerId: null, squareCustomerId: null };
  }

  const name = input.name.trim() || "Guest";
  const email = normalizeEmail(input.email);
  const phone = (input.phone ?? "").trim();
  const phoneNormalized = normalizePhone(phone);
  const userId = (input.userId ?? "").trim();
  const orderTotal =
    typeof input.orderTotal === "number" && Number.isFinite(input.orderTotal)
      ? Math.max(0, input.orderTotal)
      : 0;

  if (!email && !phoneNormalized) {
    return { customerId: null, squareCustomerId: null };
  }

  try {
    const existingDoc = await findExistingCustomerDoc({
      email,
      phoneNormalized,
    });
    const existingData = existingDoc?.data();

    let squareCustomerId =
      typeof existingData?.squareCustomerId === "string"
        ? existingData.squareCustomerId
        : "";

    // Sync to Square POS Customers API if Square is connected
    if (!squareCustomerId) {
      const squareConn = await getValidSquareConnection();
      if (squareConn) {
        const result = await findOrCreateSquareCustomer(squareConn, {
          name,
          email,
          phone,
          referenceId: userId || email || phoneNormalized,
        });
        if (result.squareCustomerId) {
          squareCustomerId = result.squareCustomerId;
        }
      }
    }

    const nextSource = mergeSources(
      typeof existingData?.source === "string"
        ? existingData.source
        : undefined,
      "website"
    );

    if (existingDoc) {
      const updatePayload: Record<string, unknown> = {
        name: name || existingData?.name || "Guest",
        email: email || existingData?.email || "",
        phone: phone || existingData?.phone || "",
        phoneNormalized:
          phoneNormalized || existingData?.phoneNormalized || "",
        source: nextSource,
        orderCount: FieldValue.increment(1),
        totalSpent: FieldValue.increment(orderTotal),
        lastOrderAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      };
      if (userId) updatePayload.userId = userId;
      if (squareCustomerId) updatePayload.squareCustomerId = squareCustomerId;

      await existingDoc.ref.set(updatePayload, { merge: true });
      return {
        customerId: existingDoc.id,
        squareCustomerId: squareCustomerId || null,
      };
    }

    const newRef = adminDb.collection(CUSTOMERS_COLLECTION).doc();
    await newRef.set({
      name,
      email,
      phone,
      phoneNormalized,
      userId,
      squareCustomerId,
      source: "website",
      orderCount: 1,
      totalSpent: orderTotal,
      notes: "",
      lastOrderAt: FieldValue.serverTimestamp(),
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    });

    return {
      customerId: newRef.id,
      squareCustomerId: squareCustomerId || null,
    };
  } catch (err) {
    console.error("Failed to upsert customer record:", err);
    return { customerId: null, squareCustomerId: null };
  }
}

export interface BackfillResult {
  ordersScanned: number;
  customersCreated: number;
  customersUpdated: number;
}

export async function backfillCustomersFromOrders(): Promise<BackfillResult> {
  const adminDb = getAdminDb();
  if (!adminDb) {
    throw new Error("Firebase Admin SDK is not configured on this server.");
  }

  const ordersSnap = await adminDb.collection("orders").get();

  interface AggregatedOrderCustomer {
    name: string;
    email: string;
    phone: string;
    phoneNormalized: string;
    userId: string;
    orderCount: number;
    totalSpent: number;
    lastOrderAt: Timestamp | null;
  }

  const grouped = new Map<string, AggregatedOrderCustomer>();

  for (const docSnap of ordersSnap.docs) {
    const d = docSnap.data();
    const email = normalizeEmail(
      typeof d.customerEmail === "string" ? d.customerEmail : ""
    );
    const phone =
      typeof d.customerPhone === "string" ? d.customerPhone.trim() : "";
    const phoneNormalized = normalizePhone(phone);
    const key = email || phoneNormalized;
    if (!key) continue;

    const name =
      typeof d.customerName === "string" && d.customerName.trim()
        ? d.customerName.trim()
        : "Guest";
    const userId = typeof d.userId === "string" ? d.userId.trim() : "";
    const isCancelled = d.status === "Cancelled";
    const total =
      !isCancelled && typeof d.total === "number" && Number.isFinite(d.total)
        ? d.total
        : 0;
    const createdAt = d.createdAt instanceof Timestamp ? d.createdAt : null;

    const existing = grouped.get(key);
    if (!existing) {
      grouped.set(key, {
        name,
        email,
        phone,
        phoneNormalized,
        userId,
        orderCount: 1,
        totalSpent: total,
        lastOrderAt: createdAt,
      });
    } else {
      existing.orderCount += 1;
      existing.totalSpent = Number((existing.totalSpent + total).toFixed(2));
      if (!existing.phone && phone) {
        existing.phone = phone;
        existing.phoneNormalized = phoneNormalized;
      }
      if (!existing.userId && userId) existing.userId = userId;
      if (
        createdAt &&
        (!existing.lastOrderAt ||
          createdAt.toMillis() > existing.lastOrderAt.toMillis())
      ) {
        existing.lastOrderAt = createdAt;
        if (name && name !== "Guest") existing.name = name;
      }
    }
  }

  let customersCreated = 0;
  let customersUpdated = 0;

  for (const agg of grouped.values()) {
    const existingDoc = await findExistingCustomerDoc({
      email: agg.email,
      phoneNormalized: agg.phoneNormalized,
    });

    if (existingDoc) {
      const existingData = existingDoc.data();
      await existingDoc.ref.set(
        {
          name: agg.name || existingData?.name || "Guest",
          email: agg.email || existingData?.email || "",
          phone: agg.phone || existingData?.phone || "",
          phoneNormalized:
            agg.phoneNormalized || existingData?.phoneNormalized || "",
          userId: agg.userId || existingData?.userId || "",
          source: mergeSources(
            typeof existingData?.source === "string"
              ? existingData.source
              : undefined,
            "website"
          ),
          orderCount: agg.orderCount,
          totalSpent: agg.totalSpent,
          ...(agg.lastOrderAt ? { lastOrderAt: agg.lastOrderAt } : {}),
          updatedAt: FieldValue.serverTimestamp(),
        },
        { merge: true }
      );
      customersUpdated += 1;
    } else {
      const ref = adminDb.collection(CUSTOMERS_COLLECTION).doc();
      await ref.set({
        name: agg.name,
        email: agg.email,
        phone: agg.phone,
        phoneNormalized: agg.phoneNormalized,
        userId: agg.userId,
        squareCustomerId: "",
        source: "website",
        orderCount: agg.orderCount,
        totalSpent: agg.totalSpent,
        notes: "",
        lastOrderAt: agg.lastOrderAt ?? FieldValue.serverTimestamp(),
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      });
      customersCreated += 1;
    }
  }

  return {
    ordersScanned: ordersSnap.size,
    customersCreated,
    customersUpdated,
  };
}

export interface SquareCustomerSyncResult {
  pulledFromSquare: number;
  createdInFirestore: number;
  updatedInFirestore: number;
  pushedToSquare: number;
  pushFailures: number;
}

export async function syncCustomersWithSquare(): Promise<SquareCustomerSyncResult> {
  const adminDb = getAdminDb();
  if (!adminDb) {
    throw new Error("Firebase Admin SDK is not configured on this server.");
  }

  const conn = await getValidSquareConnection();
  if (!conn) {
    throw new Error(
      "Square is not connected yet. Connect your Square account first in the Square Connection tab."
    );
  }

  // 1. Pull customers from Square POS Customer Directory into Firestore
  let cursor = "";
  let pages = 0;
  let pulledFromSquare = 0;
  let createdInFirestore = 0;
  let updatedInFirestore = 0;

  do {
    const queryStr = cursor
      ? `?limit=100&cursor=${encodeURIComponent(cursor)}`
      : "?limit=100";
    const res = await squareFetch(conn, `/v2/customers${queryStr}`, {
      method: "GET",
    });

    const payload = (await res.json()) as {
      customers?: SquareCustomerPayload[];
      cursor?: string;
    } & SquareErrorResponse;

    if (!res.ok) {
      const code = payload.errors?.[0]?.code || "";
      const detail =
        payload.errors?.[0]?.detail ||
        `Square Customers API responded with HTTP ${res.status}.`;
      if (
        res.status === 403 ||
        code === "INSUFFICIENT_SCOPES" ||
        code === "UNAUTHORIZED"
      ) {
        throw new Error(
          "Your Square connection does not have customer permissions yet. Go to Square Connection and click 'Reconnect Square Account' to approve customer sync."
        );
      }
      throw new Error(detail);
    }

    const batch = payload.customers ?? [];
    for (const sq of batch) {
      if (!sq.id) continue;
      pulledFromSquare += 1;

      const email = normalizeEmail(sq.email_address);
      const phone = (sq.phone_number ?? "").trim();
      const phoneNormalized = normalizePhone(phone);
      const name = formatSquareCustomerName(sq);

      const existingDoc = await findExistingCustomerDoc({
        squareCustomerId: sq.id,
        email,
        phoneNormalized,
      });

      if (existingDoc) {
        const d = existingDoc.data();
        await existingDoc.ref.set(
          {
            name:
              typeof d?.name === "string" && d.name && d.name !== "Guest"
                ? d.name
                : name,
            email:
              typeof d?.email === "string" && d.email ? d.email : email,
            phone:
              typeof d?.phone === "string" && d.phone ? d.phone : phone,
            phoneNormalized:
              typeof d?.phoneNormalized === "string" && d.phoneNormalized
                ? d.phoneNormalized
                : phoneNormalized,
            squareCustomerId: sq.id,
            source: mergeSources(
              typeof d?.source === "string" ? d.source : undefined,
              "square_pos"
            ),
            ...(sq.note && !d?.notes ? { notes: sq.note } : {}),
            updatedAt: FieldValue.serverTimestamp(),
          },
          { merge: true }
        );
        updatedInFirestore += 1;
      } else {
        const ref = adminDb.collection(CUSTOMERS_COLLECTION).doc();
        await ref.set({
          name,
          email,
          phone,
          phoneNormalized,
          userId: "",
          squareCustomerId: sq.id,
          source: "square_pos",
          orderCount: 0,
          totalSpent: 0,
          notes: sq.note?.trim() ?? "",
          lastOrderAt: null,
          createdAt: FieldValue.serverTimestamp(),
          updatedAt: FieldValue.serverTimestamp(),
        });
        createdInFirestore += 1;
      }
    }

    cursor = payload.cursor ?? "";
    pages += 1;
  } while (cursor && pages < 20);

  // 2. Push unsynced website customers from Firestore to Square POS
  const unsyncedSnap = await adminDb
    .collection(CUSTOMERS_COLLECTION)
    .where("squareCustomerId", "==", "")
    .limit(200)
    .get();

  let pushedToSquare = 0;
  let pushFailures = 0;

  for (const docSnap of unsyncedSnap.docs) {
    const d = docSnap.data();
    const email = typeof d.email === "string" ? d.email : "";
    const phone = typeof d.phone === "string" ? d.phone : "";
    if (!email && !phone) continue;

    const result = await findOrCreateSquareCustomer(conn, {
      name: typeof d.name === "string" && d.name ? d.name : "Guest",
      email,
      phone,
      referenceId:
        (typeof d.userId === "string" && d.userId) || email || docSnap.id,
    });

    if (result.squareCustomerId) {
      await docSnap.ref.set(
        {
          squareCustomerId: result.squareCustomerId,
          updatedAt: FieldValue.serverTimestamp(),
        },
        { merge: true }
      );
      pushedToSquare += 1;
    } else {
      pushFailures += 1;
    }
  }

  return {
    pulledFromSquare,
    createdInFirestore,
    updatedInFirestore,
    pushedToSquare,
    pushFailures,
  };
}
