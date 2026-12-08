export type ExitAnalysisRequest = {
  mintAddress: string;
  amountToSell: string;
};

export type TokenMarketData = {
  address: string;
  name: string | null;
  symbol: string | null;
  decimals: number | null;
  priceUsd: number | null;
  totalTokenReservesUsd: number | null;
  volume24hUsd: number | null;
  lastTradeAt: string | null;
};

export type TokenPoolData = {
  address: string;
  name: string | null;
  dex: string | null;
  reserveUsd: number | null;
  volume24hUsd: number | null;
  buys24h: number | null;
  sells24h: number | null;
  priceChange24hPct: number | null;
};

export type JupiterQuoteData = {
  outputAmount: string;
  outputSymbol: "USDC";
  priceImpactPct: number | null;
  feeBps: number | null;
  router: string | null;
};

export type ExitAnalysisReport = {
  token: TokenMarketData;
  pools: TokenPoolData[];
  quote: JupiterQuoteData | null;
  quoteError: string | null;
  reserveSharePct: number | null;
  checkedAt: string;
};