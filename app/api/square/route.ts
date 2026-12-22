import { NextRequest, NextResponse } from "next/server";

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

interface StoredOAuthConnection {
  accessToken?: string;
  refreshToken?: string;
  expiresAt?: string;
  merchantId?: string;
  locationId?: string;
  merchantName?: string;
  environment?: "sandbox" | "production";
}

function getSquareBaseUrl(environment: string): string {
  return environment === "production"
    ? "https://connect.squareup.com"
    : "https://connect.squareupsandbox.com";
}

function readOAuthCookie(request: NextRequest): StoredOAuthConnection | null {
  const raw = request.cookies.get("square_oauth_connection")?.value;
  if (!raw) return null;
  try {
    return JSON.parse(raw) as StoredOAuthConnection;
  } catch {
    return null;
  }
}

export async function GET(request: NextRequest) {
  const oauth = readOAuthCookie(request);
  const appId =
    process.env.SQUARE_APP_ID?.trim() ||
    process.env.NEXT_PUBLIC_SQUARE_APP_ID?.trim() ||
    "";
  const appSecret = process.env.SQUARE_APP_SECRET?.trim() || "";
  const staticToken = process.env.SQUARE_ACCESS_TOKEN?.trim() || "";

  const environment =
    oauth?.environment ??
    (process.env.SQUARE_ENVIRONMENT?.trim().toLowerCase() === "production"
      ? "production"
      : "sandbox");

  const redirectUri =
    process.env.SQUARE_REDIRECT_URI?.trim() ||
    `${request.nextUrl.origin}/api/square/callback`;

  return Response.json({
    oauthReady: Boolean(appId && appSecret),
    hasAppId: Boolean(appId),
    hasAppSecret: Boolean(appSecret),
    hasServerToken: Boolean(oauth?.accessToken || staticToken),
    oauthConnected: Boolean(oauth?.accessToken),
    environment,
    merchantId: oauth?.merchantId || "",
    merchantName: oauth?.merchantName || "",
    locationId: oauth?.locationId || process.env.SQUARE_LOCATION_ID?.trim() || "",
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

  const oauth = readOAuthCookie(request);
  const accessToken =
    oauth?.accessToken?.trim() || process.env.SQUARE_ACCESS_TOKEN?.trim() || "";

  const environment =
    oauth?.environment ||
    (body.environment === "production" ||
    (!body.environment &&
      process.env.SQUARE_ENVIRONMENT?.trim().toLowerCase() === "production")
      ? "production"
      : "sandbox");

  if (!accessToken) {
    return Response.json(
      {
        connected: false,
        environment,
        error:
          "No Square connection token found yet. Click 'Connect with Square' to authorize your Square account.",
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
      message: `Connected to Square (${environment}) — found ${locations.length} location${locations.length === 1 ? "" : "s"}.`,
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
  const oauth = readOAuthCookie(request);
  const appId =
    process.env.SQUARE_APP_ID?.trim() ||
    process.env.NEXT_PUBLIC_SQUARE_APP_ID?.trim() ||
    "";
  const appSecret = process.env.SQUARE_APP_SECRET?.trim() || "";

  if (oauth?.accessToken && appId && appSecret) {
    const baseUrl = getSquareBaseUrl(oauth.environment || "sandbox");
    try {
      await fetch(`${baseUrl}/oauth2/revoke`, {
        method: "POST",
        headers: {
          Authorization: `Client ${appSecret}`,
          "Content-Type": "application/json",
          "Square-Version": "2025-01-23",
        },
        body: JSON.stringify({
          client_id: appId,
          access_token: oauth.accessToken,
        }),
      });
    } catch {
      // Clear local cookie even if remote revoke fails
    }
  }

  const response = NextResponse.json({ disconnected: true });
  response.cookies.delete("square_oauth_connection");
  response.cookies.delete("square_oauth_state");
  response.cookies.delete("square_oauth_env");
  return response;
}
