import { NextRequest } from "next/server";

const ADMIN_EMAILS = new Set(["info@tacoqueens.com", "cgdiazv@gmail.com"]);

interface IdentityToolkitUser {
  localId?: string;
  email?: string;
  emailVerified?: boolean;
  customAttributes?: string;
  disabled?: boolean;
}

export async function verifyAdminRequest(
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

  const apiKey = process.env.NEXT_PUBLIC_FIREBASE_API_KEY?.trim();
  if (!apiKey) {
    return {
      ok: false,
      status: 500,
      error: "Server is missing NEXT_PUBLIC_FIREBASE_API_KEY.",
    };
  }

  try {
    const res = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idToken }),
        cache: "no-store",
      }
    );

    if (!res.ok) {
      return {
        ok: false,
        status: 401,
        error:
          "Invalid or expired admin session. Please refresh and sign in again.",
      };
    }

    const payload = (await res.json()) as { users?: IdentityToolkitUser[] };
    const user = payload.users?.[0];
    if (!user?.localId || user.disabled) {
      return {
        ok: false,
        status: 401,
        error: "Invalid or disabled admin account.",
      };
    }

    let hasAdminClaim = false;
    if (user.customAttributes) {
      try {
        const claims = JSON.parse(user.customAttributes) as {
          admin?: boolean;
        };
        hasAdminClaim = claims.admin === true;
      } catch {
        hasAdminClaim = false;
      }
    }

    const email = (user.email ?? "").toLowerCase();
    const isAdmin =
      hasAdminClaim || (user.emailVerified === true && ADMIN_EMAILS.has(email));

    if (!isAdmin) {
      return { ok: false, status: 403, error: "Admin access required." };
    }

    return { ok: true, uid: user.localId };
  } catch (err) {
    return {
      ok: false,
      status: 500,
      error:
        err instanceof Error
          ? `Failed to verify admin session: ${err.message}`
          : "Failed to verify admin session.",
    };
  }
}
