import { calculateReserveSharePct, toBaseUnits } from "@/lib/analysis";
import { getSolanaTokenMarketData } from "@/lib/coingecko";
import { getJupiterSellQuote } from "@/lib/jupiter";
import { UpstreamApiError } from "@/lib/utils";
import { validateAnalysisRequest } from "@/lib/validation";
import type { ExitAnalysisReport } from "@/types";

export async function POST(request: Request) {
  let body: unknown;

  try {
    body = await request.json();
  } catch {
    return Response.json(
      { error: "Request body must be valid JSON." },
      { status: 400 },
    );
  }

  const validation = validateAnalysisRequest(body);
  if (!validation.success) {
    return Response.json({ error: validation.error }, { status: 400 });
  }

  try {
    const market = await getSolanaTokenMarketData(
      validation.data.mintAddress,
    );
    let quote: ExitAnalysisReport["quote"] = null;
    let quoteError: string | null = null;

    if (market.token.decimals === null) {
      quoteError =
        "Token decimals are unavailable, so a Jupiter quote cannot be calculated.";
    } else {
      let inputAmountBaseUnits: string;
      try {
        inputAmountBaseUnits = toBaseUnits(
          validation.data.amountToSell,
          market.token.decimals,
        );
      } catch (error) {
        if (error instanceof RangeError) {
          return Response.json({ error: error.message }, { status: 422 });
        }
        throw error;
      }

      try {
        quote = await getJupiterSellQuote(
          validation.data.mintAddress,
          inputAmountBaseUnits,
        );
      } catch (error) {
        if (error instanceof UpstreamApiError) {
          quoteError = error.message;
        } else {
          throw error;
        }
      }
    }

    const report: ExitAnalysisReport = {
      ...market,
      quote,
      quoteError,
      reserveSharePct: calculateReserveSharePct(
        validation.data.amountToSell,
        market.token.priceUsd,
        market.token.totalTokenReservesUsd,
      ),
      checkedAt: new Date().toISOString(),
    };

    return Response.json(report, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    if (error instanceof UpstreamApiError) {
      return Response.json(
        { error: error.message },
        { status: error.statusCode },
      );
    }

    throw error;
  }
}
