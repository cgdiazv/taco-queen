export const maxDuration = 30;

export async function GET() {
  try {
    const { getSquareCheckoutConfig } = await import("@/lib/square-store");
    const config = await getSquareCheckoutConfig();

    return Response.json(
      {
        enabled: config.enabled,
        environment: config.environment,
        applicationId: config.applicationId,
        locationId: config.locationId,
        sdkUrl: config.sdkUrl,
      },
      {
        headers: {
          "Cache-Control": "no-store, max-age=0",
        },
      }
    );
  } catch (err) {
    return Response.json(
      {
        enabled: false,
        error:
          err instanceof Error
            ? err.message
            : "Unable to load Square checkout configuration.",
      },
      { status: 500 }
    );
  }
}
