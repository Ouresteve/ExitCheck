import { UpstreamApiError } from "@/lib/utils";

export function getCoinGeckoApiKey(): string {
  const apiKey = process.env.COINGECKO_API_KEY?.trim();

  if (!apiKey) {
    throw new UpstreamApiError(
      "CoinGecko",
      503,
      "CoinGecko is not configured. Add COINGECKO_API_KEY to the server environment.",
    );
  }

  return apiKey;
}

export function getJupiterApiKey(): string | null {
  const apiKey = process.env.JUPITER_API_KEY?.trim();
  return apiKey || null;
}