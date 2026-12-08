import { EXIT_QUOTE_ASSET } from "@/lib/constants";
import { getJupiterApiKey } from "@/lib/config";
import { readJupiterPriceImpact } from "@/lib/analysis";
import {
  readJupiterTokenPrices,
  type JupiterTokenPrices,
} from "@/lib/jupiter-prices";
import { UpstreamApiError, fetchJson } from "@/lib/utils";
import type { JupiterQuoteData } from "@/types";

type JsonRecord = Record<string, unknown>;

function asRecord(value: unknown): JsonRecord | null {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as JsonRecord)
    : null;
}

function getString(value: JsonRecord, key: string): string | null {
  const field = value[key];
  return typeof field === "string" && field.trim() !== "" ? field : null;
}

function getNumber(value: JsonRecord, key: string): number | null {
  const field = value[key];
  if (typeof field !== "number" && typeof field !== "string") {
    return null;
  }

  if (typeof field === "string" && field.trim() === "") {
    return null;
  }

  const parsed = Number(field);
  return Number.isFinite(parsed) ? parsed : null;
}

export async function getJupiterTokenPrices(
  mintAddresses: string[],
): Promise<JupiterTokenPrices> {
  if (mintAddresses.length === 0 || mintAddresses.length > 50) {
    throw new RangeError("Request between 1 and 50 Solana token mints.");
  }

  const params = new URLSearchParams({ ids: mintAddresses.join(",") });
  const headers: HeadersInit = {};
  const apiKey = getJupiterApiKey();
  if (apiKey) {
    headers["x-api-key"] = apiKey;
  }

  const payload = await fetchJson(
    `https://api.jup.ag/price/v3?${params}`,
    "Jupiter",
    headers,
  );
  return readJupiterTokenPrices(payload, mintAddresses);
}

export async function getJupiterSellQuote(
  inputMint: string,
  inputAmountBaseUnits: string,
): Promise<JupiterQuoteData> {
  const params = new URLSearchParams({
    inputMint,
    outputMint: EXIT_QUOTE_ASSET.mint,
    amount: inputAmountBaseUnits,
  });
  const headers: HeadersInit = {};
  const apiKey = getJupiterApiKey();
  if (apiKey) {
    headers["x-api-key"] = apiKey;
  }

  const payload = asRecord(
    await fetchJson(
      `https://api.jup.ag/swap/v2/order?${params}`,
      "Jupiter",
      headers,
    ),
  );
  const outputAmount = payload ? getString(payload, "outAmount") : null;

  if (!outputAmount || !/^\d+$/.test(outputAmount)) {
    throw new UpstreamApiError(
      "Jupiter",
      502,
      "Jupiter returned no usable quote for this mint and amount.",
    );
  }

  return {
    outputAmount,
    outputSymbol: EXIT_QUOTE_ASSET.symbol,
    priceImpactPct: payload
      ? readJupiterPriceImpact(
          payload.priceImpact,
          payload.priceImpactPct,
        )
      : null,
    feeBps: payload ? getNumber(payload, "feeBps") : null,
    router: payload ? getString(payload, "router") : null,
  };
}