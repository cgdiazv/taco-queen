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

export interface AdminCustomerDTO {
  id: string;
  name: string;
  email: string;
  phone: string;
  company: string;
  address: string;
  city: string;
  state: string;
  postcode: string;
  country: string;
  userId: string;
  squareCustomerId: string;
  source: CustomerSource;
  orderCount: number;
  totalSpent: number;
  notes: string;
  lastOrderAtIso: string | null;
  updatedAtIso: string | null;
}

export interface CustomerOrderSummaryDTO {
  id: string;
  reference: string;
  status: string;
  total: number;
  itemCount: number;
  dateIso: string | null;
}

function docToCustomerDTO(
  id: string,
  d: Record<string, unknown>
): AdminCustomerDTO & { sortMs: number } {
  const rawSource = String(d.source ?? "website");
  const source: CustomerSource =
    rawSource === "square_pos" || rawSource === "both" ? rawSource : "website";

  const lastOrderTs = d.lastOrderAt instanceof Timestamp ? d.lastOrderAt : null;
  const updatedTs = d.updatedAt instanceof Timestamp ? d.updatedAt : null;

  return {
    id,
    name: typeof d.name === "string" && d.name.trim() ? d.name.trim() : "Guest",
    email: typeof d.email === "string" ? d.email : "",
    phone: typeof d.phone === "string" ? d.phone : "",
    company: typeof d.company === "string" ? d.company : "",
    address: typeof d.address === "string" ? d.address : "",
    city: typeof d.city === "string" ? d.city : "",
    state: typeof d.state === "string" ? d.state : "",
    postcode: typeof d.postcode === "string" ? d.postcode : "",
    country: typeof d.country === "string" ? d.country : "",
    userId: typeof d.userId === "string" ? d.userId : "",
    squareCustomerId:
      typeof d.squareCustomerId === "string" ? d.squareCustomerId : "",
    source,
    orderCount:
      typeof d.orderCount === "number" && Number.isFinite(d.orderCount)
        ? d.orderCount
        : 0,
    totalSpent:
      typeof d.totalSpent === "number" && Number.isFinite(d.totalSpent)
        ? d.totalSpent
        : 0,
    notes: typeof d.notes === "string" ? d.notes : "",
    lastOrderAtIso: lastOrderTs ? lastOrderTs.toDate().toISOString() : null,
    updatedAtIso: updatedTs ? updatedTs.toDate().toISOString() : null,
    sortMs: lastOrderTs?.toMillis() ?? updatedTs?.toMillis() ?? 0,
  };
}

function stripSortMs(
  row: AdminCustomerDTO & { sortMs: number }
): AdminCustomerDTO {
  const { sortMs: _unused, ...dto } = row;
  void _unused;
  return dto;
}

export async function listCustomersForAdmin(): Promise<AdminCustomerDTO[]> {
  const adminDb = getAdminDb();
  if (!adminDb) {
    throw new Error(
      "Firebase Admin SDK is not configured on this server. Add FIREBASE_SERVICE_ACCOUNT_KEY to your environment variables."
    );
  }

  const snap = await adminDb.collection(CUSTOMERS_COLLECTION).get();
  const rows = snap.docs.map((docSnap) =>
    docToCustomerDTO(docSnap.id, docSnap.data())
  );
  rows.sort((a, b) => b.sortMs - a.sortMs);
  return rows.map(stripSortMs);
}

export async function getCustomerByIdForAdmin(customerId: string): Promise<{
  customer: AdminCustomerDTO;
  orders: CustomerOrderSummaryDTO[];
} | null> {
  const adminDb = getAdminDb();
  if (!adminDb) {
    throw new Error(
      "Firebase Admin SDK is not configured on this server. Add FIREBASE_SERVICE_ACCOUNT_KEY to your environment variables."
    );
  }

  const snap = await adminDb
    .collection(CUSTOMERS_COLLECTION)
    .doc(customerId)
    .get();
  if (!snap.exists) return null;

  const data = snap.data() ?? {};
  const customer = stripSortMs(docToCustomerDTO(snap.id, data));

  // Fetch matching orders for this customer (and fall back address if blank)
  const ordersSnap = await adminDb.collection("orders").get();
  const targetEmail = normalizeEmail(customer.email);
  const targetPhone = normalizePhone(customer.phone);

  const matched: Array<CustomerOrderSummaryDTO & { sortMs: number }> = [];
  for (const orderDoc of ordersSnap.docs) {
    const od = orderDoc.data();
    const orderEmail = normalizeEmail(
      typeof od.customerEmail === "string" ? od.customerEmail : ""
    );
    const orderPhone = normalizePhone(
      typeof od.customerPhone === "string" ? od.customerPhone : ""
    );

    const isMatch =
      (targetEmail && orderEmail === targetEmail) ||
      (targetPhone && orderPhone === targetPhone);
    if (!isMatch) continue;

    const createdAt =
      od.createdAt instanceof Timestamp ? od.createdAt : null;
    const items = Array.isArray(od.items)
      ? (od.items as Array<{ quantity?: number }>)
      : [];
    const itemCount = items.reduce(
      (sum, item) =>
        sum + (typeof item.quantity === "number" ? item.quantity : 1),
      0
    );

    matched.push({
      id: orderDoc.id,
      reference: String(od.reference ?? orderDoc.id),
      status: String(od.status ?? "Preparing"),
      total: typeof od.total === "number" ? od.total : 0,
      itemCount,
      dateIso: createdAt ? createdAt.toDate().toISOString() : null,
      sortMs: createdAt?.toMillis() ?? 0,
    });

    // Populate address fields for preview if customer record hasn't stored them yet
    if (!customer.address && typeof od.billingAddress === "string" && od.billingAddress) {
      customer.address = od.billingAddress;
      customer.city = typeof od.billingCity === "string" ? od.billingCity : customer.city;
      customer.state = typeof od.billingState === "string" ? od.billingState : customer.state;
      customer.postcode = typeof od.billingPostcode === "string" ? od.billingPostcode : customer.postcode;
      customer.country = typeof od.billingCountry === "string" ? od.billingCountry : customer.country;
      if (!customer.company && typeof od.billingCompany === "string") {
        customer.company = od.billingCompany;
      }
    }
  }

  matched.sort((a, b) => b.sortMs - a.sortMs);
  return {
    customer,
    orders: matched.map(({ sortMs: _s, ...rest }) => {
      void _s;
      return rest;
    }),
  };
}

export interface UpdateAdminCustomerInput {
  name: string;
  email: string;
  phone: string;
  company?: string;
  address?: string;
  city?: string;
  state?: string;
  postcode?: string;
  country?: string;
  source?: CustomerSource;
  notes?: string;
  syncToSquare?: boolean;
}

export async function updateCustomerForAdmin(
  customerId: string,
  input: UpdateAdminCustomerInput
): Promise<{
  customer: AdminCustomerDTO;
  squareSynced: boolean;
  squareMessage?: string;
}> {
  const adminDb = getAdminDb();
  if (!adminDb) {
    throw new Error(
      "Firebase Admin SDK is not configured on this server. Add FIREBASE_SERVICE_ACCOUNT_KEY to your environment variables."
    );
  }

  const ref = adminDb.collection(CUSTOMERS_COLLECTION).doc(customerId);
  const existingSnap = await ref.get();
  if (!existingSnap.exists) {
    throw new Error("Customer not found.");
  }

  const existing = existingSnap.data() ?? {};
  const name = input.name.trim() || "Guest";
  const email = normalizeEmail(input.email);
  const phone = input.phone.trim();
  const phoneNormalized = normalizePhone(phone);
  const company = (input.company ?? "").trim().slice(0, 120);
  const address = (input.address ?? "").trim().slice(0, 200);
  const city = (input.city ?? "").trim().slice(0, 100);
  const state = (input.state ?? "").trim().slice(0, 50);
  const postcode = (input.postcode ?? "").trim().slice(0, 30);
  const country = (input.country ?? "").trim().slice(0, 20);
  const notes = (input.notes ?? "").trim().slice(0, 1000);
  const source: CustomerSource =
    input.source === "square_pos" || input.source === "both"
      ? input.source
      : "website";

  let squareCustomerId =
    typeof existing.squareCustomerId === "string"
      ? existing.squareCustomerId
      : "";
  let squareSynced = false;
  let squareMessage: string | undefined;

  if (input.syncToSquare) {
    const conn = await getValidSquareConnection();
    if (conn) {
      const { givenName, familyName } = splitFullName(name);
      const squareBody: Record<string, unknown> = {
        given_name: givenName,
        family_name: familyName,
        company_name: company,
        note: notes,
      };
      if (email) squareBody.email_address = email;
      if (phoneNormalized) squareBody.phone_number = phoneNormalized;
      if (address || city || state || postcode) {
        squareBody.address = {
          address_line_1: address,
          locality: city,
          administrative_district_level_1: state,
          postal_code: postcode,
          country: country || "US",
        };
      }

      if (squareCustomerId) {
        const res = await squareFetch(
          conn,
          `/v2/customers/${encodeURIComponent(squareCustomerId)}`,
          {
            method: "PUT",
            body: JSON.stringify(squareBody),
          }
        );
        if (res.ok) {
          squareSynced = true;
        } else {
          const errPayload = (await res.json().catch(() => ({}))) as SquareErrorResponse;
          squareMessage =
            errPayload.errors?.[0]?.detail ||
            `Square update returned HTTP ${res.status}.`;
        }
      } else if (email || phoneNormalized) {
        const created = await findOrCreateSquareCustomer(conn, {
          name,
          email,
          phone,
          referenceId:
            (typeof existing.userId === "string" && existing.userId) ||
            email ||
            customerId,
        });
        if (created.squareCustomerId) {
          squareCustomerId = created.squareCustomerId;
          squareSynced = true;
        } else if (created.error) {
          squareMessage = created.error;
        }
      }
    } else {
      squareMessage = "Square is not connected yet; saved to Firestore only.";
    }
  }

  await ref.set(
    {
      name,
      email,
      phone,
      phoneNormalized,
      company,
      address,
      city,
      state,
      postcode,
      country,
      source,
      notes,
      squareCustomerId,
      updatedAt: FieldValue.serverTimestamp(),
    },
    { merge: true }
  );

  const updatedSnap = await ref.get();
  return {
    customer: stripSortMs(
      docToCustomerDTO(updatedSnap.id, updatedSnap.data() ?? {})
    ),
    squareSynced,
    squareMessage,
  };
}

export async function deleteCustomerForAdmin(
  customerId: string
): Promise<void> {
  const adminDb = getAdminDb();
  if (!adminDb) {
    throw new Error(
      "Firebase Admin SDK is not configured on this server. Add FIREBASE_SERVICE_ACCOUNT_KEY to your environment variables."
    );
  }

  await adminDb.collection(CUSTOMERS_COLLECTION).doc(customerId).delete();
}

export interface BackfillResult {
  ordersScanned: number;
  customersCreated: number;
  customersUpdated: number;
}

export async function backfillCustomersFromOrders(): Promise<BackfillResult> {
  const adminDb = getAdminDb();
  if (!adminDb) {
    throw new Error(
      "Firebase Admin SDK is not configured on this server. Add FIREBASE_SERVICE_ACCOUNT_KEY to your environment variables."
    );
  }

  const [ordersSnap, existingCustomersSnap] = await Promise.all([
    adminDb.collection("orders").get(),
    adminDb.collection(CUSTOMERS_COLLECTION).get(),
  ]);

  const byEmail = new Map<
    string,
    FirebaseFirestore.QueryDocumentSnapshot
  >();
  const byPhone = new Map<
    string,
    FirebaseFirestore.QueryDocumentSnapshot
  >();

  for (const docSnap of existingCustomersSnap.docs) {
    const d = docSnap.data();
    const em = normalizeEmail(typeof d.email === "string" ? d.email : "");
    const ph =
      typeof d.phoneNormalized === "string"
        ? d.phoneNormalized
        : normalizePhone(typeof d.phone === "string" ? d.phone : "");
    if (em && !byEmail.has(em)) byEmail.set(em, docSnap);
    if (ph && !byPhone.has(ph)) byPhone.set(ph, docSnap);
  }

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
  let batch = adminDb.batch();
  let opsInBatch = 0;

  async function flushBatch() {
    if (opsInBatch === 0) return;
    await batch.commit();
    batch = adminDb!.batch();
    opsInBatch = 0;
  }

  for (const agg of grouped.values()) {
    const existingDoc =
      (agg.email ? byEmail.get(agg.email) : undefined) ??
      (agg.phoneNormalized ? byPhone.get(agg.phoneNormalized) : undefined);

    if (existingDoc) {
      const existingData = existingDoc.data();
      batch.set(
        existingDoc.ref,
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
      batch.set(ref, {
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

    opsInBatch += 1;
    if (opsInBatch >= 400) {
      await flushBatch();
    }
  }

  await flushBatch();

  return {
    ordersScanned: ordersSnap.size,
    customersCreated,
    customersUpdated,
  };
}

export async function updateCustomerNotes(
  customerId: string,
  notes: string
): Promise<void> {
  const adminDb = getAdminDb();
  if (!adminDb) {
    throw new Error(
      "Firebase Admin SDK is not configured on this server. Add FIREBASE_SERVICE_ACCOUNT_KEY to your environment variables."
    );
  }

  await adminDb.collection(CUSTOMERS_COLLECTION).doc(customerId).set(
    {
      notes,
      updatedAt: FieldValue.serverTimestamp(),
    },
    { merge: true }
  );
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
