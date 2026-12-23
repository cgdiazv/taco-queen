import crypto from "node:crypto";
import { FieldValue } from "firebase-admin/firestore";
import { getAdminDb } from "@/lib/firebase-admin";

export type SquareEnvironment = "sandbox" | "production";

export interface SquareConnectionRecord {
  accessToken: string;
  refreshToken: string;
  expiresAt: string;
  merchantId: string;
  locationId: string;
  merchantName: string;
  applicationId: string;
  environment: SquareEnvironment;
}

const PRIVATE_COLLECTION = "private_integrations";
const SQUARE_DOC_ID = "square";

export function getSquareBaseUrl(environment: SquareEnvironment): string {
  return environment === "production"
    ? "https://connect.squareup.com"
    : "https://connect.squareupsandbox.com";
}

export function getSquareAppCredentials() {
  const appId =
    process.env.SQUARE_APP_ID?.trim() ||
    process.env.NEXT_PUBLIC_SQUARE_APP_ID?.trim() ||
    "";
  const appSecret = process.env.SQUARE_APP_SECRET?.trim() || "";
  return { appId, appSecret, oauthReady: Boolean(appId && appSecret) };
}

function getEncryptionKey(): Buffer | null {
  const secret =
    process.env.SQUARE_TOKEN_ENCRYPTION_KEY?.trim() ||
    process.env.SQUARE_APP_SECRET?.trim() ||
    "";
  if (!secret) return null;
  return crypto.createHash("sha256").update(secret).digest();
}

function encryptSecret(plaintext: string): string {
  const key = getEncryptionKey();
  if (!key || !plaintext) return plaintext;
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([
    cipher.update(plaintext, "utf8"),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();
  return `enc:v1:${iv.toString("base64")}:${tag.toString("base64")}:${encrypted.toString("base64")}`;
}

function decryptSecret(value: string): string {
  if (!value || !value.startsWith("enc:v1:")) return value;
  const key = getEncryptionKey();
  if (!key) return "";
  const parts = value.split(":");
  if (parts.length !== 5) return "";
  try {
    const iv = Buffer.from(parts[2], "base64");
    const tag = Buffer.from(parts[3], "base64");
    const encrypted = Buffer.from(parts[4], "base64");
    const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([
      decipher.update(encrypted),
      decipher.final(),
    ]).toString("utf8");
  } catch {
    return "";
  }
}

export async function saveSquareConnection(
  record: SquareConnectionRecord
): Promise<"firestore" | "none"> {
  const adminDb = getAdminDb();
  if (!adminDb) return "none";

  await adminDb
    .collection(PRIVATE_COLLECTION)
    .doc(SQUARE_DOC_ID)
    .set({
      accessToken: encryptSecret(record.accessToken),
      refreshToken: encryptSecret(record.refreshToken),
      expiresAt: record.expiresAt,
      merchantId: record.merchantId,
      locationId: record.locationId,
      merchantName: record.merchantName,
      applicationId: record.applicationId,
      environment: record.environment,
      updatedAt: FieldValue.serverTimestamp(),
    });

  // Sync non-secret summary to settings/square for the Admin UI
  await adminDb
    .collection("settings")
    .doc("square")
    .set(
      {
        connected: true,
        environment: record.environment,
        applicationId: record.applicationId,
        locationId: record.locationId,
        merchantName: record.merchantName || "Taco Queen",
        syncOrders: true,
        acceptOnlinePayments: true,
        updatedAt: FieldValue.serverTimestamp(),
      },
      { merge: true }
    );

  return "firestore";
}

export async function readSquareConnection(): Promise<SquareConnectionRecord | null> {
  const adminDb = getAdminDb();
  if (!adminDb) return null;

  const snap = await adminDb
    .collection(PRIVATE_COLLECTION)
    .doc(SQUARE_DOC_ID)
    .get();

  if (!snap.exists) return null;
  const data = snap.data();
  if (!data) return null;

  const accessToken = decryptSecret(String(data.accessToken ?? ""));
  const refreshToken = decryptSecret(String(data.refreshToken ?? ""));
  if (!accessToken) return null;

  return {
    accessToken,
    refreshToken,
    expiresAt: String(data.expiresAt ?? ""),
    merchantId: String(data.merchantId ?? ""),
    locationId: String(data.locationId ?? ""),
    merchantName: String(data.merchantName ?? "Taco Queen"),
    applicationId: String(data.applicationId ?? ""),
    environment: data.environment === "production" ? "production" : "sandbox",
  };
}

function needsRefresh(expiresAt: string): boolean {
  if (!expiresAt) return false;
  const expiryMs = Date.parse(expiresAt);
  if (Number.isNaN(expiryMs)) return false;
  // Refresh proactively within 24 hours of expiry
  return expiryMs - Date.now() < 24 * 60 * 60 * 1000;
}

export async function getValidSquareConnection(): Promise<SquareConnectionRecord | null> {
  const existing = await readSquareConnection();
  if (!existing) return null;

  if (!needsRefresh(existing.expiresAt) || !existing.refreshToken) {
    return existing;
  }

  const { appId, appSecret } = getSquareAppCredentials();
  if (!appId || !appSecret) {
    return existing;
  }

  try {
    const res = await fetch(
      `${getSquareBaseUrl(existing.environment)}/oauth2/token`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Square-Version": "2025-01-23",
        },
        body: JSON.stringify({
          client_id: appId,
          client_secret: appSecret,
          refresh_token: existing.refreshToken,
          grant_type: "refresh_token",
        }),
      }
    );

    if (!res.ok) return existing;

    const refreshed = (await res.json()) as {
      access_token?: string;
      refresh_token?: string;
      expires_at?: string;
    };

    if (!refreshed.access_token) return existing;

    const nextRecord: SquareConnectionRecord = {
      ...existing,
      accessToken: refreshed.access_token,
      refreshToken: refreshed.refresh_token || existing.refreshToken,
      expiresAt: refreshed.expires_at || existing.expiresAt,
    };

    await saveSquareConnection(nextRecord);
    return nextRecord;
  } catch {
    return existing;
  }
}

export interface SquareCheckoutConfig {
  enabled: boolean;
  environment: SquareEnvironment;
  applicationId: string;
  locationId: string;
  sdkUrl: string;
  syncOrders: boolean;
  acceptOnlinePayments: boolean;
}

export async function getSquareCheckoutConfig(): Promise<SquareCheckoutConfig> {
  const conn = await getValidSquareConnection();
  const { appId: envAppId } = getSquareAppCredentials();
  const adminDb = getAdminDb();

  let acceptOnlinePayments = true;
  let syncOrders = true;
  let settingsLocationId = "";
  let settingsAppId = "";

  if (adminDb) {
    try {
      const settingsSnap = await adminDb
        .collection("settings")
        .doc("square")
        .get();
      if (settingsSnap.exists) {
        const s = settingsSnap.data();
        if (typeof s?.acceptOnlinePayments === "boolean") {
          acceptOnlinePayments = s.acceptOnlinePayments;
        }
        if (typeof s?.syncOrders === "boolean") {
          syncOrders = s.syncOrders;
        }
        if (typeof s?.locationId === "string" && s.locationId.trim()) {
          settingsLocationId = s.locationId.trim();
        }
        if (typeof s?.applicationId === "string" && s.applicationId.trim()) {
          settingsAppId = s.applicationId.trim();
        }
      }
    } catch {
      // Fall back to connection record defaults
    }
  }

  const environment: SquareEnvironment =
    conn?.environment ??
    (process.env.SQUARE_ENVIRONMENT?.trim().toLowerCase() === "production"
      ? "production"
      : "sandbox");

  const applicationId = conn?.applicationId || settingsAppId || envAppId || "";
  const locationId = settingsLocationId || conn?.locationId || "";
  const sdkUrl =
    environment === "production"
      ? "https://web.squarecdn.com/v1/square.js"
      : "https://sandbox.web.squarecdn.com/v1/square.js";

  const enabled = Boolean(
    conn?.accessToken && applicationId && locationId && acceptOnlinePayments
  );

  return {
    enabled,
    environment,
    applicationId: enabled ? applicationId : "",
    locationId: enabled ? locationId : "",
    sdkUrl,
    syncOrders,
    acceptOnlinePayments,
  };
}

export async function clearSquareConnection(
  fallbackAccessToken?: string,
  fallbackEnvironment?: SquareEnvironment
): Promise<void> {
  const existing = await readSquareConnection();
  const tokenToRevoke = existing?.accessToken || fallbackAccessToken;
  const envToRevoke = existing?.environment || fallbackEnvironment || "sandbox";

  const { appId, appSecret } = getSquareAppCredentials();
  if (tokenToRevoke && appId && appSecret) {
    try {
      await fetch(`${getSquareBaseUrl(envToRevoke)}/oauth2/revoke`, {
        method: "POST",
        headers: {
          Authorization: `Client ${appSecret}`,
          "Content-Type": "application/json",
          "Square-Version": "2025-01-23",
        },
        body: JSON.stringify({
          client_id: appId,
          access_token: tokenToRevoke,
        }),
      });
    } catch {
      // Proceed with clearing local stored tokens even if revoke fails
    }
  }

  const adminDb = getAdminDb();
  if (adminDb) {
    await adminDb
      .collection(PRIVATE_COLLECTION)
      .doc(SQUARE_DOC_ID)
      .delete()
      .catch(() => {});

    await adminDb
      .collection("settings")
      .doc("square")
      .set(
        {
          connected: false,
          environment: envToRevoke,
          applicationId: "",
          locationId: "",
          merchantName: "Taco Queen",
          syncOrders: false,
          acceptOnlinePayments: false,
          updatedAt: FieldValue.serverTimestamp(),
        },
        { merge: true }
      )
      .catch(() => {});
  }
}
