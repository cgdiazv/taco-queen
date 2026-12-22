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

function getSquareBaseUrl(environment: string): string {
  return environment === "production"
    ? "https://connect.squareup.com"
    : "https://connect.squareupsandbox.com";
}

export async function GET() {
  const accessToken = process.env.SQUARE_ACCESS_TOKEN?.trim();
  const environment =
    process.env.SQUARE_ENVIRONMENT?.trim().toLowerCase() === "production"
      ? "production"
      : "sandbox";
  const configuredLocationId = process.env.SQUARE_LOCATION_ID?.trim() || "";
  const configuredAppId = process.env.NEXT_PUBLIC_SQUARE_APP_ID?.trim() || "";

  return Response.json({
    hasServerToken: Boolean(accessToken),
    environment,
    configuredLocationId,
    configuredAppId,
  });
}

export async function POST(request: Request) {
  let body: { environment?: string } = {};
  try {
    body = (await request.json()) as { environment?: string };
  } catch {
    body = {};
  }

  const accessToken = process.env.SQUARE_ACCESS_TOKEN?.trim();
  const environment =
    body.environment === "production" ||
    (!body.environment &&
      process.env.SQUARE_ENVIRONMENT?.trim().toLowerCase() === "production")
      ? "production"
      : "sandbox";

  if (!accessToken) {
    return Response.json(
      {
        connected: false,
        environment,
        error:
          "SQUARE_ACCESS_TOKEN is not set in .env.local yet. Add your Square Access Token to .env.local and restart the server to test live API connectivity.",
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
