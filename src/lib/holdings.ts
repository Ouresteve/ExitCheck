export type TokenMetadata = {
  name: string | null;
  symbol: string | null;
};

export type TokenBalance = {
  mintAddress: string;
  amount: string;
  decimals: number;
};

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

export function aggregateParsedTokenAccounts(
  accountData: unknown[],
): TokenBalance[] {
  const balances = new Map<string, { amount: bigint; decimals: number }>();

  for (const data of accountData) {
    const parsed = asRecord(asRecord(data)?.parsed);
    const info = asRecord(parsed?.info);
    const tokenAmount = asRecord(info?.tokenAmount);
    const mintAddress = info?.mint;
    const amount = tokenAmount?.amount;
    const decimals = tokenAmount?.decimals;

    if (
      typeof mintAddress !== "string" ||
      !/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(mintAddress) ||
      typeof amount !== "string" ||
      !/^\d+$/.test(amount) ||
      typeof decimals !== "number" ||
      !Number.isInteger(decimals) ||
      decimals < 0 ||
      decimals > 255
    ) {
      continue;
    }

    const rawAmount = BigInt(amount);
    if (rawAmount === BigInt(0)) {
      continue;
    }

    const current = balances.get(mintAddress);
    if (current && current.decimals !== decimals) {
      throw new Error("One token mint returned inconsistent decimal counts.");
    }

    balances.set(mintAddress, {
      amount: (current?.amount ?? BigInt(0)) + rawAmount,
      decimals,
    });
  }

  return [...balances].map(([mintAddress, balance]) => ({
    mintAddress,
    amount: balance.amount.toString(),
    decimals: balance.decimals,
  }));
}

function readBorshString(
  data: Uint8Array,
  offset: number,
): { value: string; nextOffset: number } | null {
  if (offset + 4 > data.length) {
    return null;
  }

  const length =
    data[offset] |
    (data[offset + 1] << 8) |
    (data[offset + 2] << 16) |
    (data[offset + 3] << 24);
  const start = offset + 4;
  const end = start + length;
  if (length < 0 || end > data.length) {
    return null;
  }

  return {
    value: new TextDecoder()
      .decode(data.subarray(start, end))
      .replace(/\0+$/g, "")
      .trim(),
    nextOffset: end,
  };
}

export function readMetaplexTokenMetadata(
  data: Uint8Array,
): TokenMetadata | null {
  if (data.length < 65 || data[0] !== 4) {
    return null;
  }

  const name = readBorshString(data, 65);
  if (!name) {
    return null;
  }

  const symbol = readBorshString(data, name.nextOffset);
  if (!symbol) {
    return null;
  }

  return {
    name: name.value || null,
    symbol: symbol.value || null,
  };
}
