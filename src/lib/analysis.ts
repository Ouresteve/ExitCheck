export function toBaseUnits(amount: string, decimals: number): string {
  if (!Number.isInteger(decimals) || decimals < 0 || decimals > 18) {
    throw new RangeError("Token decimals are unavailable or unsupported.");
  }

  const match = /^(?:(\d+)(?:\.(\d*))?|\.(\d+))$/.exec(amount);
  if (!match) {
    throw new RangeError("Enter a valid decimal token amount.");
  }

  const whole = match[1] ?? "0";
  const fraction = match[2] ?? match[3] ?? "";

  if (fraction.length > decimals) {
    throw new RangeError(
      `This token supports at most ${decimals} decimal places.`,
    );
  }

  const baseUnits = BigInt(`${whole}${fraction.padEnd(decimals, "0")}`);
  if (baseUnits <= BigInt(0)) {
    throw new RangeError("Enter a token amount greater than zero.");
  }

  return baseUnits.toString();
}

export function formatBaseUnits(
  amount: string,
  decimals: number,
  maximumFractionDigits = decimals,
): string {
  if (!/^\d+$/.test(amount) || !Number.isInteger(decimals) || decimals < 0) {
    throw new RangeError("Cannot format the supplied token amount.");
  }

  const value = BigInt(amount);
  if (decimals === 0) {
    return value.toString();
  }

  const divisor = BigInt(10) ** BigInt(decimals);
  const whole = value / divisor;
  const fraction = (value % divisor)
    .toString()
    .padStart(decimals, "0")
    .slice(0, Math.max(0, maximumFractionDigits))
    .replace(/0+$/, "");

  return fraction ? `${whole}.${fraction}` : whole.toString();
}

export type ExitSplitSuggestion = {
  orderCount: number;
  amountPerOrder: string | null;
  remainder: string | null;
};

const SPLIT_COUNTS = [2, 3, 4] as const;

export function getExitSplitSuggestions(
  amountToSell: string,
  decimals: number | null,
): ExitSplitSuggestion[] | null {
  if (decimals === null) {
    return null;
  }

  let totalBaseUnits: bigint;
  try {
    totalBaseUnits = BigInt(toBaseUnits(amountToSell, decimals));
  } catch (error) {
    if (error instanceof RangeError) {
      return null;
    }
    throw error;
  }

  return SPLIT_COUNTS.map((orderCount) => {
    const divisor = BigInt(orderCount);
    const amountBaseUnits = totalBaseUnits / divisor;

    if (amountBaseUnits === BigInt(0)) {
      return {
        orderCount,
        amountPerOrder: null,
        remainder: null,
      };
    }

    return {
      orderCount,
      amountPerOrder: formatBaseUnits(amountBaseUnits.toString(), decimals),
      remainder: formatBaseUnits(
        (totalBaseUnits % divisor).toString(),
        decimals,
      ),
    };
  });
}

export function calculateReserveSharePct(
  amountToSell: string,
  tokenPriceUsd: number | null,
  totalTokenReservesUsd: number | null,
): number | null {
  if (
    tokenPriceUsd === null ||
    totalTokenReservesUsd === null ||
    !Number.isFinite(tokenPriceUsd) ||
    !Number.isFinite(totalTokenReservesUsd) ||
    totalTokenReservesUsd <= 0
  ) {
    return null;
  }

  const amount = Number(amountToSell);
  if (!Number.isFinite(amount) || amount <= 0) {
    return null;
  }

  const sharePct = (amount * tokenPriceUsd * 100) / totalTokenReservesUsd;
  return Number.isFinite(sharePct) ? sharePct : null;
}

export function readJupiterPriceImpact(
  priceImpact: unknown,
  deprecatedPriceImpactPct: unknown,
): number | null {
  if (typeof priceImpact === "number" && Number.isFinite(priceImpact)) {
    return priceImpact;
  }

  if (
    typeof deprecatedPriceImpactPct === "string" &&
    deprecatedPriceImpactPct.trim() !== ""
  ) {
    const ratio = Number(deprecatedPriceImpactPct);
    return Number.isFinite(ratio) ? ratio * 100 : null;
  }

  return null;
}