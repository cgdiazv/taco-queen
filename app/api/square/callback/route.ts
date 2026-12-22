import { NextRequest, NextResponse } from "next/server";
import {
  getSquareAppCredentials,
  getSquareBaseUrl,
  saveSquareConnection,
  type SquareEnvironment,
} from "@/lib/square-store";

interface SquareTokenResponse {
  access_token?: string;
  refresh_token?: string;
  expires_at?: string;
  merchant_id?: string;
  message?: string;
  errors?: Array<{ detail?: string }>;
}

interface SquareLocation {
  id: string;
  name?: string;
  business_name?: string;
  status?: string;
}

function redirectToAdminWithError(origin: string, message: string) {
  const url = new URL("/admin", origin);
  url.searchParams.set("section", "square");
  url.searchParams.set("square", "error");
  url.searchParams.set("message", message);
  const res = NextResponse.redirect(url);
  res.cookies.delete("square_oauth_state");
  res.cookies.delete("square_oauth_env");
  return res;
}

export async function GET(request: NextRequest) {
  const origin = request.nextUrl.origin;
  const searchParams = request.nextUrl.searchParams;

  const oauthError = searchParams.get("error");
  if (oauthError) {
    const desc =
      searchParams.get("error_description") ||
      "Square authorization was cancelled.";
    return redirectToAdminWithError(origin, desc);
  }

  const code = searchParams.get("code");
  const returnedState = searchParams.get("state");
  const expectedState = request.cookies.get("square_oauth_state")?.value;
  const environment: SquareEnvironment =
    request.cookies.get("square_oauth_env")?.value === "production"
      ? "production"
      : "sandbox";

  if (
    !code ||
    !returnedState ||
    !expectedState ||
    returnedState !== expectedState
  ) {
    return redirectToAdminWithError(
      origin,
      "Invalid or expired Square OAuth state. Please try connecting again."
    );
  }

  const { appId, appSecret } = getSquareAppCredentials();
  if (!appId || !appSecret) {
    return redirectToAdminWithError(
      origin,
      "Server is missing SQUARE_APP_ID or SQUARE_APP_SECRET."
    );
  }

  const redirectUri =
    process.env.SQUARE_REDIRECT_URI?.trim() || `${origin}/api/square/callback`;
  const squareBaseUrl = getSquareBaseUrl(environment);

  try {
    // 1. Exchange authorization code for OAuth tokens
    const tokenRes = await fetch(`${squareBaseUrl}/oauth2/token`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Square-Version": "2025-01-23",
      },
      body: JSON.stringify({
        client_id: appId,
        client_secret: appSecret,
        code,
        grant_type: "authorization_code",
        redirect_uri: redirectUri,
      }),
    });

    const tokenData = (await tokenRes.json()) as SquareTokenResponse;
    if (!tokenRes.ok || !tokenData.access_token) {
      const msg =
        tokenData.errors?.[0]?.detail ||
        tokenData.message ||
        "Failed to exchange Square authorization code.";
      return redirectToAdminWithError(origin, msg);
    }

    // 2. Fetch primary Square location & merchant name
    let locationId = "";
    let merchantName = "Taco Queen";

    try {
      const locRes = await fetch(`${squareBaseUrl}/v2/locations`, {
        method: "GET",
        headers: {
          Authorization: `Bearer ${tokenData.access_token}`,
          "Square-Version": "2025-01-23",
          "Content-Type": "application/json",
        },
      });

      if (locRes.ok) {
        const locPayload = (await locRes.json()) as {
          locations?: SquareLocation[];
        };
        const activeLoc =
          locPayload.locations?.find((l) => l.status === "ACTIVE") ??
          locPayload.locations?.[0];
        if (activeLoc) {
          locationId = activeLoc.id;
          merchantName =
            activeLoc.business_name || activeLoc.name || "Taco Queen";
        }
      }
    } catch {
      // Non-fatal: admin can still pick a location later
    }

    // 3. Persist encrypted tokens server-side in Firestore (via Firebase Admin SDK)
    const savedMode = await saveSquareConnection({
      accessToken: tokenData.access_token,
      refreshToken: tokenData.refresh_token ?? "",
      expiresAt: tokenData.expires_at ?? "",
      merchantId: tokenData.merchant_id ?? "",
      locationId,
      merchantName,
      applicationId: appId,
      environment,
    });

    const successUrl = new URL("/admin", origin);
    successUrl.searchParams.set("section", "square");
    successUrl.searchParams.set("square", "connected");
    successUrl.searchParams.set("env", environment);
    successUrl.searchParams.set("appId", appId);
    if (locationId) successUrl.searchParams.set("locationId", locationId);
    if (merchantName) successUrl.searchParams.set("merchant", merchantName);

    const response = NextResponse.redirect(successUrl);
    const isSecure = request.nextUrl.protocol === "https:";

    // Fallback HttpOnly cookie ONLY if Firebase Admin SDK isn't configured in local dev yet
    if (savedMode === "none") {
      response.cookies.set(
        "square_oauth_connection",
        JSON.stringify({
          accessToken: tokenData.access_token,
          refreshToken: tokenData.refresh_token ?? "",
          expiresAt: tokenData.expires_at ?? "",
          merchantId: tokenData.merchant_id ?? "",
          locationId,
          merchantName,
          environment,
        }),
        {
          httpOnly: true,
          sameSite: "lax",
          secure: isSecure,
          path: "/",
          maxAge: 60 * 60 * 24 * 30,
        }
      );
    } else {
      response.cookies.delete("square_oauth_connection");
    }

    response.cookies.delete("square_oauth_state");
    response.cookies.delete("square_oauth_env");

    return response;
  } catch (err) {
    return redirectToAdminWithError(
      origin,
      err instanceof Error
        ? `Square OAuth failed: ${err.message}`
        : "Square OAuth failed."
    );
  }
}
