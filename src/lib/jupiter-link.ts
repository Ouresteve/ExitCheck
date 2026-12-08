export function createJupiterSwapUrl(
  inputMint: string,
  outputMint: string,
  amount: string,
): string {
  const url = new URL("https://jup.ag/swap");
  url.searchParams.set("buy", outputMint);
  url.searchParams.set("sell", inputMint);
  url.searchParams.set("inAmount", amount);
  return url.toString();
}
