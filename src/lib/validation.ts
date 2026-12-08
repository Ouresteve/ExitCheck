import type { ExitAnalysisRequest } from "@/types";

const SOLANA_MINT_PATTERN = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const TOKEN_AMOUNT_PATTERN = /^(?:\d+(?:\.\d*)?|\.\d+)$/;
const BASE58_ALPHABET =
  "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";

export function isSolanaMintAddress(value: string): boolean {
  const address = value.trim();
  if (!SOLANA_MINT_PATTERN.test(address)) {
    return false;
  }

  const leadingZeroBytes = address.match(/^1+/)?.[0].length ?? 0;
  let decodedValue = BigInt(0);
  for (const character of address) {
    decodedValue =
      decodedValue * BigInt(58) + BigInt(BASE58_ALPHABET.indexOf(character));
  }

  let significantBytes = 0;
  while (decodedValue > BigInt(0)) {
    decodedValue >>= BigInt(8);
    significantBytes += 1;
  }

  return leadingZeroBytes + significantBytes === 32;
}

export function isPositiveTokenAmount(value: string): boolean {
  const normalized = value.trim();
  return (
    normalized.length <= 80 &&
    TOKEN_AMOUNT_PATTERN.test(normalized) &&
    Number.isFinite(Number(normalized)) &&
    /[1-9]/.test(normalized)
  );
}

export type AnalysisRequestValidation =
  | { success: true; data: ExitAnalysisRequest }
  | { success: false; error: string };

export function validateAnalysisRequest(
  value: unknown,
): AnalysisRequestValidation {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return { success: false, error: "Request body must be a JSON object." };
  }

  const body = value as Record<string, unknown>;
  const mintAddress =
    typeof body.mintAddress === "string" ? body.mintAddress.trim() : "";
  const amountToSell =
    typeof body.amountToSell === "string" ? body.amountToSell.trim() : "";

  if (!isSolanaMintAddress(mintAddress)) {
    return {
      success: false,
      error: "Enter a Solana mint address using 32–44 Base58 characters.",
    };
  }

  if (!isPositiveTokenAmount(amountToSell)) {
    return {
      success: false,
      error: "Enter a decimal token amount greater than zero.",
    };
  }

  return {
    success: true,
    data: { mintAddress, amountToSell },
  };
}