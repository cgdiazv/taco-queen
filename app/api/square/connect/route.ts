import { NextRequest, NextResponse } from "next/server";

const SQUARE_SCOPES = [
  "MERCHANT_PROFILE_READ",
  "CUSTOMERS_READ",
  "CUSTOMERS_WRITE",
  "ITEMS_READ",
  "ITEMS_WRITE",
  "ORDERS_READ",
  "ORDERS_WRITE",
  "PAYMENTS_READ",
  "PAYMENTS_WRITE",
].join(" ");

export async function GET(request: NextRequest) {
  const requestedEnv = request.nextUrl.searchParams.get("env");
  const environment =
    requestedEnv === "production" ||
    (!requestedEnv &&
      process.env.SQUARE_ENVIRONMENT?.trim().toLowerCase() === "production")
      ? "production"
      : "sandbox";

  const appId =
    process.env.SQUARE_APP_ID?.trim() ||
    process.env.NEXT_PUBLIC_SQUARE_APP_ID?.trim() ||
    "";
  const appSecret = process.env.SQUARE_APP_SECRET?.trim() || "";

  const origin = request.nextUrl.origin;

  if (!appId || !appSecret) {
    const errorUrl = new URL("/admin", origin);
    errorUrl.searchParams.set("section", "square");
    errorUrl.searchParams.set("square", "error");
    errorUrl.searchParams.set(
      "message",
      "Add SQUARE_APP_ID and SQUARE_APP_SECRET to .env.local (from Square Developer Console → OAuth) and restart the server before connecting."
    );
    return NextResponse.redirect(errorUrl);
  }

  const redirectUri =
    process.env.SQUARE_REDIRECT_URI?.trim() ||
    `${origin}/api/square/callback`;

  const state = crypto.randomUUID();
  const squareBaseUrl =
    environment === "production"
      ? "https://connect.squareup.com"
      : "https://connect.squareupsandbox.com";

  const authorizeUrl = new URL(`${squareBaseUrl}/oauth2/authorize`);
  authorizeUrl.searchParams.set("client_id", appId);
  authorizeUrl.searchParams.set("scope", SQUARE_SCOPES);
  authorizeUrl.searchParams.set("session", "false");
  authorizeUrl.searchParams.set("state", state);
  authorizeUrl.searchParams.set("redirect_uri", redirectUri);

  const response = NextResponse.redirect(authorizeUrl);
  const isSecure = request.nextUrl.protocol === "https:";

  response.cookies.set("square_oauth_state", state, {
    httpOnly: true,
    sameSite: "lax",
    secure: isSecure,
    path: "/",
    maxAge: 60 * 10,
  });

  response.cookies.set("square_oauth_env", environment, {
    httpOnly: true,
    sameSite: "lax",
    secure: isSecure,
    path: "/",
    maxAge: 60 * 10,
  });

  return response;
}
