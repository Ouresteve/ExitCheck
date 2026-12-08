type JsonRecord = Record<string, unknown>;

export type JupiterTokenPrices = Record<string, number>;

function asRecord(value: unknown): JsonRecord | null {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as JsonRecord)
    : null;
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

export function readJupiterTokenPrices(
  payload: unknown,
  mintAddresses: string[],
): JupiterTokenPrices {
  const prices = asRecord(payload);
  if (!prices) {
    return {};
  }

  return Object.fromEntries(
    mintAddresses.flatMap((mintAddress) => {
      const price = getNumber(asRecord(prices[mintAddress]) ?? {}, "usdPrice");
      return price !== null && price > 0 ? [[mintAddress, price]] : [];
    }),
  );
}
