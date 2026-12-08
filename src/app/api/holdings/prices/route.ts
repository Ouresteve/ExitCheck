import { getJupiterTokenPrices } from "@/lib/jupiter";
import { UpstreamApiError } from "@/lib/utils";
import { isSolanaMintAddress } from "@/lib/validation";

export async function POST(request: Request) {
  let body: unknown;

  try {
    body = await request.json();
  } catch {
    return Response.json(
      { error: "Request body must be valid JSON." },
      { status: 400 },
    );
  }

  if (
    typeof body !== "object" ||
    body === null ||
    Array.isArray(body) ||
    !("mints" in body) ||
    !Array.isArray(body.mints) ||
    body.mints.length === 0 ||
    body.mints.length > 50 ||
    !body.mints.every(
      (mint): mint is string =>
        typeof mint === "string" && isSolanaMintAddress(mint),
    )
  ) {
    return Response.json(
      { error: "Provide between 1 and 50 valid Solana mint addresses." },
      { status: 400 },
    );
  }

  const mints = [...new Set(body.mints.map((mint) => mint.trim()))];

  try {
    const prices = await getJupiterTokenPrices(mints);
    return Response.json(
      { prices },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    if (error instanceof UpstreamApiError) {
      return Response.json(
        { error: error.message },
        { status: error.statusCode },
      );
    }

    throw error;
  }
}
