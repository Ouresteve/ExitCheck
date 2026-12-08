import { getCoinGeckoApiKey } from "@/lib/config";
import { UpstreamApiError, fetchJson } from "@/lib/utils";
import type { TokenMarketData, TokenPoolData } from "@/types";

type JsonRecord = Record<string, unknown>;

export type CoinGeckoMarketData = {
  token: TokenMarketData;
  pools: TokenPoolData[];
};

const ONCHAIN_API =
  "https://pro-api.coingecko.com/api/v3/onchain/networks/solana";

function asRecord(value: unknown): JsonRecord | null {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as JsonRecord)
    : null;
}

function getRecord(
  value: JsonRecord | null,
  key: string,
): JsonRecord | null {
  return asRecord(value?.[key]);
}

function getString(value: JsonRecord | null, key: string): string | null {
  const field = value?.[key];
  return typeof field === "string" && field.trim() !== "" ? field : null;
}

function getNumber(value: JsonRecord | null, key: string): number | null {
  const field = value?.[key];
  if (typeof field !== "number" && typeof field !== "string") {
    return null;
  }

  if (typeof field === "string" && field.trim() === "") {
    return null;
  }

  const parsed = Number(field);
  return Number.isFinite(parsed) ? parsed : null;
}

function getInteger(value: JsonRecord | null, key: string): number | null {
  const number = getNumber(value, key);
  return number !== null && Number.isInteger(number) ? number : null;
}

function getRelationshipId(
  value: JsonRecord | null,
  relationship: string,
): string | null {
  const relationshipData = getRecord(getRecord(value, "relationships"), relationship);
  const related = getRecord(relationshipData, "data");
  return getString(related, "id");
}

function getTradeTime(value: JsonRecord | null): string | null {
  const timestamp = getNumber(value, "last_trade_timestamp");
  if (timestamp === null || timestamp <= 0) {
    return null;
  }

  const date = new Date(timestamp * 1000);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function normalizePools(payload: JsonRecord, tokenData: JsonRecord): TokenPoolData[] {
  const included = Array.isArray(payload.included)
    ? payload.included.map(asRecord).filter((item) => item !== null)
    : [];
  const includedPools = included.filter((item) => item.type === "pool");
  const includedDexes = new Map(
    included
      .filter((item) => item.type === "dex")
      .map((item) => [
        getString(item, "id"),
        getString(getRecord(item, "attributes"), "name"),
      ]),
  );

  const topPoolRelationship = getRecord(
    getRecord(tokenData, "relationships"),
    "top_pools",
  );
  const topPoolLinks = Array.isArray(topPoolRelationship?.data)
    ? topPoolRelationship.data
        .map(asRecord)
        .filter((item) => item !== null)
        .map((item) => getString(item, "id"))
        .filter((id) => id !== null)
    : [];

  const orderedPools =
    topPoolLinks.length > 0
      ? topPoolLinks
          .map((id) => includedPools.find((pool) => pool.id === id))
          .filter((pool) => pool !== undefined)
      : includedPools;

  return orderedPools.flatMap((pool) => {
    const attributes = getRecord(pool, "attributes");
    const address = getString(attributes, "address");
    if (address === null) {
      return [];
    }

    const transactionWindows = getRecord(attributes, "transactions");
    const transactions24h = getRecord(transactionWindows, "h24");
    const dexId = getRelationshipId(pool, "dex");

    return [
      {
        address,
        name:
          getString(attributes, "name") ??
          getString(attributes, "pool_name"),
        dex: dexId ? (includedDexes.get(dexId) ?? dexId) : null,
        reserveUsd: getNumber(attributes, "reserve_in_usd"),
        volume24hUsd: getNumber(
          getRecord(attributes, "volume_usd"),
          "h24",
        ),
        buys24h: getInteger(transactions24h, "buys"),
        sells24h: getInteger(transactions24h, "sells"),
        priceChange24hPct: getNumber(
          getRecord(attributes, "price_change_percentage"),
          "h24",
        ),
      },
    ];
  });
}

export async function getSolanaTokenMarketData(
  mintAddress: string,
): Promise<CoinGeckoMarketData> {
  const apiKey = getCoinGeckoApiKey();
  const params = new URLSearchParams({
    include: "top_pools",
    include_composition: "true",
  });
  const url = `${ONCHAIN_API}/tokens/${encodeURIComponent(mintAddress)}?${params}`;
  const payload = asRecord(
    await fetchJson(url, "CoinGecko", {
      "x-cg-pro-api-key": apiKey,
    }),
  );
  const tokenData = getRecord(payload, "data");
  const attributes = getRecord(tokenData, "attributes");

  if (!payload || !tokenData || !attributes) {
    throw new UpstreamApiError(
      "CoinGecko",
      404,
      "CoinGecko did not return indexed token data for this Solana mint.",
    );
  }

  const address = getString(attributes, "address");
  if (!address) {
    throw new UpstreamApiError(
      "CoinGecko",
      502,
      "CoinGecko returned token data without a mint address.",
    );
  }

  return {
    token: {
      address,
      name: getString(attributes, "name"),
      symbol: getString(attributes, "symbol"),
      decimals: getInteger(attributes, "decimals"),
      priceUsd: getNumber(attributes, "price_usd"),
      totalTokenReservesUsd: getNumber(
        attributes,
        "total_reserve_in_usd",
      ),
      volume24hUsd: getNumber(getRecord(attributes, "volume_usd"), "h24"),
      lastTradeAt: getTradeTime(attributes),
    },
    pools: normalizePools(payload, tokenData),
  };
}