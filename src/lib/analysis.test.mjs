import assert from "node:assert/strict";
import test from "node:test";
import {
  calculateReserveSharePct,
  formatBaseUnits,
  readJupiterPriceImpact,
  toBaseUnits,
} from "./analysis.ts";
import { validateAnalysisRequest } from "./validation.ts";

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
