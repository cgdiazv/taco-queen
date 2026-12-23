import { FieldValue } from "firebase-admin/firestore";
import { getAdminDb } from "@/lib/firebase-admin";

const COUNTER_COLLECTION = "counters";
const ORDER_COUNTER_DOC_ID = "orders";
const INITIAL_LAST_ORDER_NUMBER = 976;

async function findHighestExistingOrderNumber(): Promise<number> {
  const adminDb = getAdminDb();
  if (!adminDb) return INITIAL_LAST_ORDER_NUMBER;

  let highest = INITIAL_LAST_ORDER_NUMBER;
  try {
    const snap = await adminDb
      .collection("orders")
      .select("reference", "orderNumber")
      .get();

    for (const docSnap of snap.docs) {
      const d = docSnap.data();
      const candidates = [docSnap.id, d.reference, d.orderNumber];
      for (const candidate of candidates) {
        if (typeof candidate === "string" && /^\d+$/.test(candidate.trim())) {
          const parsed = Number.parseInt(candidate.trim(), 10);
          if (Number.isSafeInteger(parsed) && parsed > highest) {
            highest = parsed;
          }
        }
      }
    }
  } catch (err) {
    console.error("Failed to scan existing order numbers:", err);
  }

  return highest;
}

/**
 * Atomically reserves and returns the next correlative numeric order number
 * (e.g. "977", "978", "979", ...) using Firestore transaction on `counters/orders`.
 */
export async function getNextOrderNumber(): Promise<string> {
  const adminDb = getAdminDb();
  if (!adminDb) {
    // Fallback when Firebase Admin SDK is not configured locally
    return String(INITIAL_LAST_ORDER_NUMBER + 1);
  }

  const counterRef = adminDb
    .collection(COUNTER_COLLECTION)
    .doc(ORDER_COUNTER_DOC_ID);

  try {
    // Pre-check outside transaction only if the counter document does not exist yet
    const preSnap = await counterRef.get();
    const fallbackSeed = preSnap.exists
      ? INITIAL_LAST_ORDER_NUMBER
      : await findHighestExistingOrderNumber();

    const nextNumber = await adminDb.runTransaction(async (tx) => {
      const snap = await tx.get(counterRef);
      const currentRaw = snap.exists ? snap.data()?.lastOrderNumber : undefined;
      const current =
        typeof currentRaw === "number" &&
        Number.isSafeInteger(currentRaw) &&
        currentRaw >= INITIAL_LAST_ORDER_NUMBER
          ? currentRaw
          : fallbackSeed;

      const next = current + 1;

      tx.set(
        counterRef,
        {
          lastOrderNumber: next,
          updatedAt: FieldValue.serverTimestamp(),
        },
        { merge: true }
      );

      return next;
    });

    return String(nextNumber);
  } catch (err) {
    console.error("Failed to increment correlative order counter:", err);
    return `TQ-${Date.now().toString(36).toUpperCase().slice(-6)}`;
  }
}
