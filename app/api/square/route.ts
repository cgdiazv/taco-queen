import { NextRequest, NextResponse } from "next/server";
import { isFirebaseAdminConfigured } from "@/lib/firebase-admin";
import {
  clearSquareConnection,
  getSquareAppCredentials,
  getSquareBaseUrl,
  getValidSquareConnection,
  type SquareEnvironment,
} from "@/lib/square-store";

interface SquareLocation {
  id: string;
  name?: string;
  status?: string;
  business_name?: string;
  address?: {
    locality?: string;
    administrative_district_level_1?: string;
  };
}

interface FallbackOAuthCookie {
  accessToken?: string;
  refreshToken?: string;
  expiresAt?: string;
  merchantId?: string;
  locationId?: string;
  merchantName?: string;
  environment?: SquareEnvironment;
}

function readFallbackCookie(request: NextRequest): FallbackOAuthCookie | null {
  const raw = request.cookies.get("square_oauth_connection")?.value;
  if (!raw) return null;
  try {
    return JSON.parse(raw) as FallbackOAuthCookie;
  } catch {
    return null;
  }
}

export async function GET(request: NextRequest) {
  const { appId, appSecret, oauthReady } = getSquareAppCredentials();
  const hasAdminSdk = isFirebaseAdminConfigured();
  const firestoreConn = await getValidSquareConnection();
  const cookieConn = firestoreConn ? null : readFallbackCookie(request);

  const activeConn = firestoreConn ?? cookieConn;
  const storageMode = firestoreConn
    ? "firestore"
    : cookieConn?.accessToken
      ? "cookie"
      : "none";

  const environment: SquareEnvironment =
    activeConn?.environment ??
    (process.env.SQUARE_ENVIRONMENT?.trim().toLowerCase() === "production"
      ? "production"
      : "sandbox");

  const redirectUri =
    process.env.SQUARE_REDIRECT_URI?.trim() ||
    `${request.nextUrl.origin}/api/square/callback`;

  return Response.json({
    oauthReady,
    hasAppId: Boolean(appId),
    hasAppSecret: Boolean(appSecret),
    hasAdminSdk,
    storageMode,
    hasServerToken: Boolean(activeConn?.accessToken),
    environment,
    merchantId: activeConn?.merchantId || "",
    merchantName: activeConn?.merchantName || "",
    locationId: activeConn?.locationId || "",
    redirectUri,
  });
}

export async function POST(request: NextRequest) {
  let body: { environment?: string } = {};
  try {
    body = (await request.json()) as { environment?: string };
  } catch {
    body = {};
  }

  const firestoreConn = await getValidSquareConnection();
  const cookieConn = firestoreConn ? null : readFallbackCookie(request);
  const accessToken =
    firestoreConn?.accessToken || cookieConn?.accessToken || "";

  const environment: SquareEnvironment =
    firestoreConn?.environment ||
    cookieConn?.environment ||
    (body.environment === "production" ? "production" : "sandbox");

  if (!accessToken) {
    return Response.json(
      {
        connected: false,
        environment,
        error:
          "No Square account is connected yet. Click 'Connect with Square' to sign in and authorize.",
      },
      { status: 400 }
    );
  }

  try {
    const res = await fetch(`${getSquareBaseUrl(environment)}/v2/locations`, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Square-Version": "2025-01-23",
        "Content-Type": "application/json",
      },
    });

    const payload = (await res.json()) as {
      locations?: SquareLocation[];
      errors?: Array<{ detail?: string; code?: string }>;
    };

    if (!res.ok) {
      const detail =
        payload.errors?.[0]?.detail ||
        `Square API responded with HTTP ${res.status}.`;
      return Response.json(
        { connected: false, environment, error: detail },
        { status: res.status }
      );
    }

    const locations = (payload.locations ?? []).map((loc) => ({
      id: loc.id,
      name: loc.business_name || loc.name || "Taco Queen",
      status: loc.status || "ACTIVE",
      city: loc.address?.locality || "",
      state: loc.address?.administrative_district_level_1 || "",
    }));

    return Response.json({
      connected: true,
      environment,
      locations,
      message: `Verified Square connection (${environment}) — found ${locations.length} location${locations.length === 1 ? "" : "s"}.`,
    });
  } catch (err) {
    return Response.json(
      {
        connected: false,
        environment,
        error:
          err instanceof Error
            ? `Failed to reach Square API: ${err.message}`
            : "Failed to reach Square API.",
      },
      { status: 502 }
    );
  }
}

export async function DELETE(request: NextRequest) {
  const cookieConn = readFallbackCookie(request);
  await clearSquareConnection(cookieConn?.accessToken, cookieConn?.environment);

  const response = NextResponse.json({ disconnected: true });
  response.cookies.delete("square_oauth_connection");
  response.cookies.delete("square_oauth_state");
  response.cookies.delete("square_oauth_env");
  return response;
}
