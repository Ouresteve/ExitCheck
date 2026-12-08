import assert from "node:assert/strict";
import test from "node:test";
import {
  calculateReserveSharePct,
  formatBaseUnits,
  getExitSplitSuggestions,
  readJupiterPriceImpact,
  toBaseUnits,
} from "./analysis.ts";
import {
  aggregateParsedTokenAccounts,
  readMetaplexTokenMetadata,
} from "./holdings.ts";
import { readJupiterTokenPrices } from "./jupiter-prices.ts";
import { assessExitRisk } from "./risk.ts";
import { validateAnalysisRequest } from "./validation.ts";
import { createJupiterSwapUrl } from "./jupiter-link.ts";

test("converts decimal token amounts to exact base units", () => {
  assert.equal(toBaseUnits("12.34", 6), "12340000");
  assert.equal(toBaseUnits(".000001", 6), "1");
});

test("rejects amounts with more precision than the token supports", () => {
  assert.throws(() => toBaseUnits("1.0000001", 6), /6 decimal places/);
  assert.throws(() => toBaseUnits("0", 6), /greater than zero/);
});

test("formats quote output without floating-point rounding", () => {
  assert.equal(formatBaseUnits("1234567", 6), "1.234567");
  assert.equal(formatBaseUnits("1200000", 6, 2), "1.2");
});

test("calculates reserve share as context and preserves missing values", () => {
  assert.equal(calculateReserveSharePct("5", 2, 100), 10);
  assert.equal(calculateReserveSharePct("5", null, 100), null);
  assert.equal(calculateReserveSharePct("5", 2, 0), null);
});

test("keeps a real zero price impact distinct from missing data", () => {
  assert.equal(readJupiterPriceImpact(0, "0.12"), 0);
  assert.equal(readJupiterPriceImpact(null, "0.0012"), 0.12);
  assert.equal(readJupiterPriceImpact(undefined, undefined), null);
});

test("reads supported Jupiter prices and leaves omitted or invalid prices missing", () => {
  const firstMint = "11111111111111111111111111111111";
  const secondMint = "So11111111111111111111111111111111111111112";

  assert.deepEqual(
    readJupiterTokenPrices(
      {
        [firstMint]: { usdPrice: 1.25 },
        [secondMint]: { usdPrice: 0 },
        ignored: { usdPrice: 9 },
      },
      [firstMint, secondMint],
    ),
    { [firstMint]: 1.25 },
  );
  assert.deepEqual(readJupiterTokenPrices(null, [firstMint]), {});
});

test("reads Metaplex token names and rejects malformed metadata", () => {
  const metadata = new Uint8Array([
    4,
    ...new Uint8Array(64),
    4, 0, 0, 0, ...new TextEncoder().encode("TEST"),
    2, 0, 0, 0, ...new TextEncoder().encode("T1"),
  ]);
  const malformed = new Uint8Array([4, ...new Uint8Array(64), 100, 0, 0, 0]);

  assert.deepEqual(readMetaplexTokenMetadata(metadata), {
    name: "TEST",
    symbol: "T1",
  });
  assert.equal(readMetaplexTokenMetadata(malformed), null);
});

test("aggregates non-zero token accounts without rounding raw balances", () => {
  const mint = "11111111111111111111111111111111";
  const account = (amount) => ({
    parsed: {
      info: {
        mint,
        tokenAmount: { amount, decimals: 6 },
      },
    },
  });

  assert.deepEqual(
    aggregateParsedTokenAccounts([
      account("9007199254740993"),
      account("7"),
      account("0"),
      { parsed: { info: { mint, tokenAmount: { amount: "-1", decimals: 6 } } } },
    ]),
    [{ mintAddress: mint, amount: "9007199254741000", decimals: 6 }],
  );
});

test("classifies price impact at the specified risk thresholds", () => {
  assert.equal(assessExitRisk(0.99, null).level, "low");
  assert.equal(assessExitRisk(1, null).level, "medium");
  assert.equal(assessExitRisk(4.99, null).level, "medium");
  assert.equal(assessExitRisk(5, null).level, "high");
  assert.equal(assessExitRisk(14.99, null).level, "high");
  assert.equal(assessExitRisk(15, null).level, "extreme");
});

test("classifies reserve share at the specified risk thresholds", () => {
  assert.equal(assessExitRisk(null, 1.99).level, "low");
  assert.equal(assessExitRisk(null, 2).level, "medium");
  assert.equal(assessExitRisk(null, 7.99).level, "medium");
  assert.equal(assessExitRisk(null, 8).level, "high");
  assert.equal(assessExitRisk(null, 24.99).level, "high");
  assert.equal(assessExitRisk(null, 25).level, "extreme");
});

test("uses the most severe available signal and leaves missing data unrated", () => {
  assert.equal(assessExitRisk(2, 9).level, "high");
  assert.equal(assessExitRisk(null, 26).level, "extreme");
  assert.equal(assessExitRisk(-15, null).level, "extreme");
  assert.equal(assessExitRisk(null, null).level, "unknown");
  assert.equal(assessExitRisk(Number.NaN, -1).level, "unknown");
  assert.match(assessExitRisk(null, null).summary, /cannot be rated/);
});

test("calculates precise 2, 3, and 4 order split sizes with remainders", () => {
  assert.deepEqual(getExitSplitSuggestions("12.34", 2), [
    { orderCount: 2, amountPerOrder: "6.17", remainder: "0" },
    { orderCount: 3, amountPerOrder: "4.11", remainder: "0.01" },
    { orderCount: 4, amountPerOrder: "3.08", remainder: "0.02" },
  ]);
});

test("does not suggest zero-sized orders or assume unavailable token precision", () => {
  assert.deepEqual(getExitSplitSuggestions("0.01", 2), [
    { orderCount: 2, amountPerOrder: null, remainder: null },
    { orderCount: 3, amountPerOrder: null, remainder: null },
    { orderCount: 4, amountPerOrder: null, remainder: null },
  ]);
  assert.equal(getExitSplitSuggestions("1", null), null);
});

test("builds a Jupiter swap link with the analyzed sell and buy mints and amount", () => {
  const url = new URL(
    createJupiterSwapUrl("input-mint", "output-mint", "1.23"),
  );

  assert.equal(url.origin, "https://jup.ag");
  assert.equal(url.pathname, "/swap");
  assert.equal(url.searchParams.get("sell"), "input-mint");
  assert.equal(url.searchParams.get("buy"), "output-mint");
  assert.equal(url.searchParams.get("inAmount"), "1.23");
});

test("validates analysis payload shape and values", () => {
  assert.deepEqual(validateAnalysisRequest(null), {
    success: false,
    error: "Request body must be a JSON object.",
  });
  assert.equal(
    validateAnalysisRequest({
      mintAddress: "11111111111111111111111111111111",
      amountToSell: "1.25",
    }).success,
    true,
  );
  assert.equal(
    validateAnalysisRequest({
      mintAddress: "11111111111111111111111111111111",
      amountToSell: "1e100",
    }).success,
    false,
  );
  assert.equal(
    validateAnalysisRequest({
      mintAddress: "22222222222222222222222222222222",
      amountToSell: "1",
    }).success,
    false,
  );
});
