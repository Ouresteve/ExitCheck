export class UpstreamApiError extends Error {
  constructor(
    readonly provider: string,
    readonly statusCode: number,
    message: string,
  ) {
    super(message);
    this.name = "UpstreamApiError";
  }
}

export async function fetchJson(
  url: string,
  provider: string,
  headers: HeadersInit = {},
): Promise<unknown> {
  let response: Response;

  try {
    response = await fetch(url, {
      headers,
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
  } catch (error) {
    if (error instanceof Error && error.name === "TimeoutError") {
      throw new UpstreamApiError(
        provider,
        504,
        `${provider} did not respond before the request timed out.`,
      );
    }

    if (error instanceof TypeError) {
      throw new UpstreamApiError(
        provider,
        502,
        `Could not connect to ${provider}. Try again shortly.`,
      );
    }

    throw error;
  }

  if (!response.ok) {
    if (response.status === 401 || response.status === 403) {
      const credentialName =
        provider === "CoinGecko" ? "COINGECKO_API_KEY" : "JUPITER_API_KEY";
      throw new UpstreamApiError(
        provider,
        502,
        `${provider} rejected its credentials. Check ${credentialName}.`,
      );
    }

    if (response.status === 429) {
      throw new UpstreamApiError(
        provider,
        503,
        `${provider} rate limit reached. Try again shortly.`,
      );
    }

    if (response.status === 400 && provider === "Jupiter") {
      throw new UpstreamApiError(
        provider,
        422,
        "Jupiter could not find a quote for this mint and amount.",
      );
    }

    if (response.status === 404 && provider === "CoinGecko") {
      throw new UpstreamApiError(
        provider,
        404,
        "CoinGecko did not find indexed data for this Solana mint.",
      );
    }

    throw new UpstreamApiError(
      provider,
      502,
      `${provider} returned an unexpected response (HTTP ${response.status}).`,
    );
  }

  try {
    return await response.json();
  } catch {
    throw new UpstreamApiError(
      provider,
      502,
      `${provider} returned an unreadable response.`,
    );
  }
}