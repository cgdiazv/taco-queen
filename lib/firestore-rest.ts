import { FieldValue } from "firebase-admin/firestore";
import {
  ALLOWED_MEDIA_FOLDERS,
  toMediaDocId,
  type MediaAsset,
  type MediaFolder,
  type MediaStorageType,
} from "@/data/media-manifest";
import { getAdminDb } from "@/lib/firebase-admin";

type FirestoreValue =
  | { stringValue: string }
  | { integerValue: string }
  | { doubleValue: number }
  | { booleanValue: boolean }
  | { timestampValue: string }
  | { arrayValue: { values?: FirestoreValue[] } }
  | { mapValue: { fields: Record<string, FirestoreValue> } };

function getProjectId(): string {
  return (
    process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID?.trim() || "taco-queen-htx"
  );
}

function getDocumentsBaseUrl(): string {
  return `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(getProjectId())}/databases/(default)/documents`;
}

function getDatabasePath(): string {
  return `projects/${getProjectId()}/databases/(default)`;
}

function toFirestoreValue(value: unknown): FirestoreValue {
  if (typeof value === "string") {
    return { stringValue: value };
  }
  if (typeof value === "boolean") {
    return { booleanValue: value };
  }
  if (typeof value === "number") {
    if (Number.isInteger(value)) {
      return { integerValue: String(value) };
    }
    return { doubleValue: value };
  }
  if (Array.isArray(value)) {
    return {
      arrayValue: {
        values: value.map((item) => toFirestoreValue(item)),
      },
    };
  }
  if (value && typeof value === "object") {
    const fields: Record<string, FirestoreValue> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        fields[k] = toFirestoreValue(v);
      }
    }
    return { mapValue: { fields } };
  }
  return { stringValue: "" };
}

function readString(
  fields: Record<string, FirestoreValue> | undefined,
  key: string
): string {
  const val = fields?.[key];
  if (val && "stringValue" in val) return val.stringValue;
  return "";
}

function readInt(
  fields: Record<string, FirestoreValue> | undefined,
  key: string
): number {
  const val = fields?.[key];
  if (!val) return 0;
  if ("integerValue" in val) return Number.parseInt(val.integerValue, 10) || 0;
  if ("doubleValue" in val) return Math.round(val.doubleValue) || 0;
  return 0;
}

export async function listFirestoreMedia(): Promise<MediaAsset[] | null> {
  try {
    const allDocs: Array<{
      name: string;
      fields?: Record<string, FirestoreValue>;
    }> = [];
    let pageToken = "";

    do {
      const url = new URL(`${getDocumentsBaseUrl()}/media`);
      url.searchParams.set("pageSize", "200");
      if (pageToken) {
        url.searchParams.set("pageToken", pageToken);
      }

      const res = await fetch(url.toString(), { cache: "no-store" });
      if (!res.ok) {
        return null;
      }

      const data = (await res.json()) as {
        documents?: Array<{
          name: string;
          fields?: Record<string, FirestoreValue>;
        }>;
        nextPageToken?: string;
      };

      if (Array.isArray(data.documents)) {
        allDocs.push(...data.documents);
      }
      pageToken = data.nextPageToken ?? "";
    } while (pageToken);

    const assets: MediaAsset[] = [];
    for (const docItem of allDocs) {
      const fields = docItem.fields;
      const docId = docItem.name.split("/").pop() ?? "";
      const id = readString(fields, "id") || docId;
      const url = readString(fields, "url");
      const name = readString(fields, "name");
      const rawFolder = readString(fields, "folder");
      const rawStorage = readString(fields, "storage");
      const modifiedAt =
        readString(fields, "modifiedAt") || new Date().toISOString();
      const size = readInt(fields, "size");

      if (!url || !name) continue;
      const folder: MediaFolder = (
        ALLOWED_MEDIA_FOLDERS as readonly string[]
      ).includes(rawFolder)
        ? (rawFolder as MediaFolder)
        : "products";
      const storage: MediaStorageType =
        rawStorage === "vercel-blob" ||
        rawStorage === "local" ||
        rawStorage === "static"
          ? rawStorage
          : url.startsWith("http")
            ? "vercel-blob"
            : "static";

      assets.push({
        id,
        docId,
        url,
        name,
        folder,
        size,
        storage,
        modifiedAt,
      });
    }

    assets.sort((a, b) => b.modifiedAt.localeCompare(a.modifiedAt));
    return assets;
  } catch {
    return null;
  }
}

export async function upsertFirestoreMedia(
  asset: MediaAsset,
  idToken: string
): Promise<boolean> {
  const docId = asset.docId || toMediaDocId(asset.id);
  const docName = `${getDatabasePath()}/documents/media/${docId}`;

  const fields: Record<string, FirestoreValue> = {
    id: { stringValue: asset.id },
    url: { stringValue: asset.url },
    name: { stringValue: asset.name },
    folder: { stringValue: asset.folder },
    size: { integerValue: String(Math.max(0, Math.round(asset.size))) },
    storage: { stringValue: asset.storage ?? "vercel-blob" },
    modifiedAt: { stringValue: asset.modifiedAt },
  };

  try {
    const res = await fetch(`${getDocumentsBaseUrl()}:commit`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({
        writes: [
          {
            update: {
              name: docName,
              fields,
            },
            updateTransforms: [
              {
                fieldPath: "updatedAt",
                setToServerValue: "REQUEST_TIME",
              },
            ],
          },
        ],
      }),
      cache: "no-store",
    });

    if (!res.ok) {
      const text = await res.text().catch(() => "");
      console.error("[Firestore REST] Failed to upsert media:", res.status, text);
      return false;
    }

    return true;
  } catch (err) {
    console.error("[Firestore REST] Exception upserting media:", err);
    return false;
  }
}

export async function deleteFirestoreMedia(
  docId: string,
  idToken: string
): Promise<boolean> {
  try {
    const res = await fetch(
      `${getDocumentsBaseUrl()}/media/${encodeURIComponent(docId)}`,
      {
        method: "DELETE",
        headers: {
          Authorization: `Bearer ${idToken}`,
        },
        cache: "no-store",
      }
    );

    if (!res.ok && res.status !== 404) {
      const text = await res.text().catch(() => "");
      console.error("[Firestore REST] Failed to delete media:", res.status, text);
      return false;
    }

    return true;
  } catch (err) {
    console.error("[Firestore REST] Exception deleting media:", err);
    return false;
  }
}

export interface StoreOrderRestInput {
  reference: string;
  orderNumber?: string;
  source?: "website" | "woocommerce" | "square_pos";
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  fulfillment: "pickup" | "delivery";
  timing: string;
  deliveryAddress?: string;
  paymentMethod: "counter" | "card";
  paymentMethodTitle?: string;
  paymentStatus?: "pending" | "paid" | "failed" | "refunded";
  squareOrderId?: string;
  squarePaymentId?: string;
  receiptUrl?: string;
  cardBrand?: string;
  cardLast4?: string;
  shippingMethodTitle?: string;
  items: Array<{
    id: string;
    name: string;
    quantity: number;
    price: number;
  }>;
  subtotal: number;
  tax: number;
  deliveryFee: number;
  tip: number;
  total: number;
  notes?: string;
  userId?: string;
}

export async function createFirestoreOrder(
  order: StoreOrderRestInput,
  idToken?: string
): Promise<boolean> {
  const adminDb = getAdminDb();
  if (adminDb) {
    try {
      const refId = order.reference.slice(0, 40);
      await adminDb.collection("orders").doc(refId).set({
        reference: refId,
        orderNumber: (order.orderNumber ?? order.reference).slice(0, 40),
        source: order.source ?? "website",
        customerName: order.customerName.trim().slice(0, 120),
        customerEmail: order.customerEmail.trim().toLowerCase().slice(0, 254),
        customerPhone: order.customerPhone.trim().slice(0, 30),
        fulfillment: order.fulfillment,
        timing: order.timing.trim().slice(0, 60),
        deliveryAddress: (order.deliveryAddress ?? "").trim().slice(0, 300),
        paymentMethod: order.paymentMethod,
        paymentMethodTitle: (
          order.paymentMethodTitle ??
          (order.paymentMethod === "card" ? "Credit Card" : "Pay at Pickup")
        ).slice(0, 100),
        ...(order.paymentStatus ? { paymentStatus: order.paymentStatus } : {}),
        ...(order.squareOrderId
          ? { squareOrderId: order.squareOrderId.slice(0, 120) }
          : {}),
        ...(order.squarePaymentId
          ? { squarePaymentId: order.squarePaymentId.slice(0, 120) }
          : {}),
        ...(order.receiptUrl
          ? { receiptUrl: order.receiptUrl.slice(0, 500) }
          : {}),
        ...(order.cardBrand ? { cardBrand: order.cardBrand.slice(0, 40) } : {}),
        ...(order.cardLast4 ? { cardLast4: order.cardLast4.slice(0, 10) } : {}),
        shippingMethodTitle: (
          order.shippingMethodTitle ??
          (order.fulfillment === "pickup"
            ? "Local Pickup (Taco Queen)"
            : "Local Delivery (Taco Queen)")
        ).slice(0, 120),
        status: "Preparing",
        items: order.items.slice(0, 50).map((item, idx) => ({
          id: String(item.id).slice(0, 100),
          name: String(item.name).slice(0, 160),
          quantity: Math.max(1, Math.min(100, Math.round(item.quantity))),
          price: Number(item.price),
          itemNumber: idx + 1,
        })),
        subtotal: Number(order.subtotal.toFixed(2)),
        tax: Number(order.tax.toFixed(2)),
        deliveryFee: Number(order.deliveryFee.toFixed(2)),
        tip: Number(order.tip.toFixed(2)),
        total: Number(order.total.toFixed(2)),
        notes: (order.notes ?? "").trim().slice(0, 500),
        userId: idToken && order.userId ? order.userId : "",
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      });
      return true;
    } catch (err) {
      console.error(
        "[Firebase Admin] Failed to create order, falling back to REST:",
        err
      );
    }
  }

  const docName = `${getDatabasePath()}/documents/orders/${order.reference}`;

  const fields: Record<string, FirestoreValue> = {
    reference: { stringValue: order.reference.slice(0, 40) },
    orderNumber: {
      stringValue: (order.orderNumber ?? order.reference).slice(0, 40),
    },
    source: { stringValue: order.source ?? "website" },
    customerName: { stringValue: order.customerName.trim().slice(0, 120) },
    customerEmail: {
      stringValue: order.customerEmail.trim().toLowerCase().slice(0, 254),
    },
    customerPhone: { stringValue: order.customerPhone.trim().slice(0, 30) },
    fulfillment: { stringValue: order.fulfillment },
    timing: { stringValue: order.timing.trim().slice(0, 60) },
    deliveryAddress: {
      stringValue: (order.deliveryAddress ?? "").trim().slice(0, 300),
    },
    paymentMethod: { stringValue: order.paymentMethod },
    paymentMethodTitle: {
      stringValue: (
        order.paymentMethodTitle ??
        (order.paymentMethod === "card" ? "Credit Card" : "Pay at Pickup")
      ).slice(0, 100),
    },
    shippingMethodTitle: {
      stringValue: (
        order.shippingMethodTitle ??
        (order.fulfillment === "pickup"
          ? "Local Pickup (Taco Queen)"
          : "Local Delivery (Taco Queen)")
      ).slice(0, 120),
    },
    status: { stringValue: "Preparing" },
    items: toFirestoreValue(
      order.items.slice(0, 50).map((item) => ({
        id: String(item.id).slice(0, 100),
        name: String(item.name).slice(0, 160),
        quantity: Math.max(1, Math.min(100, Math.round(item.quantity))),
        price: Number(item.price),
      }))
    ),
    subtotal: toFirestoreValue(Number(order.subtotal.toFixed(2))),
    tax: toFirestoreValue(Number(order.tax.toFixed(2))),
    deliveryFee: toFirestoreValue(Number(order.deliveryFee.toFixed(2))),
    tip: toFirestoreValue(Number(order.tip.toFixed(2))),
    total: toFirestoreValue(Number(order.total.toFixed(2))),
    notes: { stringValue: (order.notes ?? "").trim().slice(0, 500) },
    userId: { stringValue: idToken && order.userId ? order.userId : "" },
  };

  try {
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
    };
    if (idToken) {
      headers.Authorization = `Bearer ${idToken}`;
    }

    const res = await fetch(`${getDocumentsBaseUrl()}:commit`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        writes: [
          {
            currentDocument: { exists: false },
            update: {
              name: docName,
              fields,
            },
            updateTransforms: [
              {
                fieldPath: "createdAt",
                setToServerValue: "REQUEST_TIME",
              },
              {
                fieldPath: "updatedAt",
                setToServerValue: "REQUEST_TIME",
              },
            ],
          },
        ],
      }),
      cache: "no-store",
    });

    if (!res.ok) {
      const text = await res.text().catch(() => "");
      console.error(
        "[Firestore REST] Failed to create order:",
        res.status,
        text
      );
      return false;
    }

    return true;
  } catch (err) {
    console.error("[Firestore REST] Exception creating order:", err);
    return false;
  }
}
