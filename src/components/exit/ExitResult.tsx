import {
  formatBaseUnits,
  getExitSplitSuggestions,
  type ExitSplitSuggestion,
} from "@/lib/analysis";
import { EXIT_QUOTE_ASSET } from "@/lib/constants";
import { createJupiterSwapUrl } from "@/lib/jupiter-link";
import { assessExitRisk } from "@/lib/risk";
import {
  isPositiveTokenAmount,
  isSolanaMintAddress,
} from "@/lib/validation";
import type { ExitAnalysisRequest } from "@/types";
import type { ExitAnalysisReport, TokenPoolData } from "@/types";

type ExitResultProps = {
  request: ExitAnalysisRequest | null;
  report: ExitAnalysisReport | null;
  isLoading: boolean;
  error: string | null;
  isSplitSuggestion: boolean;
  onUseSplitSize: (amountToSell: string) => void;
};

function formatUsd(value: number | null, maximumFractionDigits = 2): string {
  if (value === null || !Number.isFinite(value)) {
    return "Not available";
  }

  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits,
  }).format(value);
}

function formatPercent(value: number | null): string {
  if (value === null || !Number.isFinite(value)) {
    return "Not available";
  }

  return `${value > 0 ? "+" : ""}${value.toFixed(2)}%`;
}

function formatReserveShare(value: number): string {
  if (value > 0 && value < 0.01) {
    return "<0.01%";
  }

  return `${value.toFixed(2)}%`;
}

function formatTrades(pool: TokenPoolData): string {
  if (pool.buys24h === null || pool.sells24h === null) {
    return "Not available";
  }

  return `${(pool.buys24h + pool.sells24h).toLocaleString("en-US")} swaps`;
}

function PoolRow({ pool }: { pool: TokenPoolData }) {
  return (
    <div className="pool-row">
      <div className="pool-identity">
        <strong>{pool.name ?? pool.address}</strong>
        <span>{pool.dex ?? "DEX not identified"}</span>
      </div>
      <div className="pool-stat">
        <span>Pool reserve</span>
        <strong>{formatUsd(pool.reserveUsd)}</strong>
      </div>
      <div className="pool-stat">
        <span>24h volume</span>
        <strong>{formatUsd(pool.volume24hUsd)}</strong>
      </div>
      <div className="pool-stat">
        <span>24h activity</span>
        <strong>{formatTrades(pool)}</strong>
      </div>
      <div className="pool-stat">
        <span>24h change</span>
        <strong>{formatPercent(pool.priceChange24hPct)}</strong>
      </div>
    </div>
  );
}

export default function ExitResult({
  request,
  report,
  isLoading,
  error,
  isSplitSuggestion,
  onUseSplitSize,
}: ExitResultProps) {
  const token = report?.token;
  const quote = report?.quote;
  const formattedQuote =
    quote
      ? formatBaseUnits(
          quote.outputAmount,
          EXIT_QUOTE_ASSET.decimals,
          EXIT_QUOTE_ASSET.decimals,
        )
      : null;
  const tokenTitle = token
    ? [token.name, token.symbol ? `$${token.symbol}` : null]
        .filter(Boolean)
        .join(" · ")
    : null;
  const risk = report
    ? assessExitRisk(quote?.priceImpactPct ?? null, report.reserveSharePct)
    : null;
  const riskLabel = risk
    ? `${risk.level[0].toUpperCase()}${risk.level.slice(1)}`
    : null;
  const impactPct = quote?.priceImpactPct ?? null;
  const hasMeaningfulImpact =
    impactPct !== null &&
    Number.isFinite(impactPct) &&
    Math.abs(impactPct) >= 3;
  const hasElevatedRisk = risk?.level === "high" || risk?.level === "extreme";
  const showSplitCalculator = Boolean(
    request && report && (hasMeaningfulImpact || hasElevatedRisk),
  );
  const splitSuggestions =
    showSplitCalculator && request
      ? getExitSplitSuggestions(request.amountToSell, token?.decimals ?? null)
      : null;
  const usableSplits =
    splitSuggestions?.filter(
      (
        suggestion,
      ): suggestion is ExitSplitSuggestion & { amountPerOrder: string } =>
        suggestion.amountPerOrder !== null,
    ) ?? [];
  const tokenSymbol = token?.symbol ?? "tokens";
  const hasReliableQuote =
    quote !== undefined &&
    quote !== null &&
    /^\d+$/.test(quote.outputAmount) &&
    BigInt(quote.outputAmount) > BigInt(0);
  const jupiterUrl =
    request &&
    hasReliableQuote &&
    isSolanaMintAddress(request.mintAddress) &&
    isPositiveTokenAmount(request.amountToSell)
      ? createJupiterSwapUrl(
          request.mintAddress,
          EXIT_QUOTE_ASSET.mint,
          request.amountToSell,
        )
      : null;

  return (
    <section
      className="report-panel"
      aria-labelledby="report-title"
      aria-live="polite"
    >
      <div className="report-header">
        <div className="report-title">
          <p className="eyebrow">Exit report</p>
          <h3 id="report-title">Your potential exit</h3>
        </div>
        <span className="report-state">
          <span className="state-dot" />
          {isLoading
            ? "Fetching data"
            : error
              ? "Unavailable"
              : report
                ? "Analysis ready"
                : "Awaiting input"}
        </span>
      </div>

      {risk && (
        <div
          className={`risk-assessment risk-assessment--${risk.level}`}
          role="group"
          aria-label={`Exit risk: ${riskLabel}`}
        >
          <span className="risk-level-badge">{riskLabel}</span>
          <p>{risk.summary}</p>
        </div>
      )}

      <div className="report-intro">
        <span className="report-intro-icon" aria-hidden="true">
          <svg
            fill="none"
            viewBox="0 0 20 20"
            xmlns="http://www.w3.org/2000/svg"
          >
            <path
              d="M10 2.5 3.5 5v4.3c0 3.7 2.7 6.9 6.5 8.2 3.8-1.3 6.5-4.5 6.5-8.2V5L10 2.5Z"
              stroke="currentColor"
              strokeLinejoin="round"
              strokeWidth="1.3"
            />
            <path
              d="m7.4 9.8 1.7 1.7 3.5-3.7"
              stroke="currentColor"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="1.3"
            />
          </svg>
        </span>
        <div>
          <h4>
            {isLoading
              ? "Checking current market data"
              : error
                ? "Analysis could not be completed"
                : tokenTitle ?? (request ? "Request received" : "No report yet")}
          </h4>
          <p>
            {isLoading
              ? "Fetching token pools from CoinGecko and requesting a read-only Jupiter quote to USDC."
              : error
                ? error
                : report
                  ? `Market data checked ${new Date(report.checkedAt).toLocaleString()}. A route quote is an estimate at request time, not a guaranteed execution price.`
                  : "Enter a mint address and a hypothetical sale amount to request live market data."}
          </p>
        </div>
      </div>

      <div className="report-main-metric">
        <div>
          <p>Estimated output · {EXIT_QUOTE_ASSET.symbol}</p>
          <strong aria-label={formattedQuote ?? "Not available"}>
            {formattedQuote ?? "—"}
          </strong>
        </div>
        <span>
          {quote
            ? `${quote.router ?? "Jupiter route"} · quote only${
                quote.feeBps === null ? "" : ` · ${quote.feeBps} bps total fee`
              }`
            : report?.quoteError ?? "Requires an available Jupiter route"}
        </span>
      </div>

      {jupiterUrl && (
        <div className="jupiter-action">
          <a
            className="primary-button jupiter-action-button"
            href={jupiterUrl}
            rel="noopener noreferrer"
            target="_blank"
          >
            {isSplitSuggestion
              ? "Open this size on Jupiter"
              : "Open on Jupiter"}
          </a>
          <p className="jupiter-action-note">
            Opens Jupiter in a new tab. ExitCheck only analyzes; review
            Jupiter&apos;s current terms before choosing whether to trade.
          </p>
        </div>
      )}

      <div className="report-metrics" aria-label="Market data">
        <div className="report-metric">
          <span className="metric-label">Token reserves</span>
          <span className="metric-value">
            {report ? formatUsd(token?.totalTokenReservesUsd ?? null) : "—"}
          </span>
          <span className="metric-note">Across indexed pools</span>
        </div>
        <div className="report-metric">
          <span className="metric-label">Token price</span>
          <span className="metric-value">
            {report ? formatUsd(token?.priceUsd ?? null, 8) : "—"}
          </span>
          <span className="metric-note">Latest reported price</span>
        </div>
        <div className="report-metric">
          <span className="metric-label">24h volume</span>
          <span className="metric-value">
            {report ? formatUsd(token?.volume24hUsd ?? null) : "—"}
          </span>
          <span className="metric-note">Reported token volume</span>
        </div>
        <div className="report-metric">
          <span className="metric-label">Price impact</span>
          <span className="metric-value">
            {report && quote && quote.priceImpactPct !== null
              ? formatPercent(quote.priceImpactPct)
              : "—"}
          </span>
          <span className="metric-note">Jupiter route estimate</span>
        </div>
      </div>

      <div className="risk-note">
        <svg
          aria-hidden="true"
          fill="none"
          viewBox="0 0 20 20"
          xmlns="http://www.w3.org/2000/svg"
        >
          <circle cx="10" cy="10" r="7.25" stroke="currentColor" />
          <path
            d="M10 9v4m0-6h.01"
            stroke="currentColor"
            strokeLinecap="round"
            strokeWidth="1.5"
          />
        </svg>
        <div>
          <strong>
            {report && report.reserveSharePct !== null
              ? "Reserve share — liquidity context"
              : "Interpret the figures with care"}
          </strong>
          <p>
            {report && report.reserveSharePct !== null
              ? `Your entered amount represents about ${formatReserveShare(report.reserveSharePct)} of reported token-side reserves at the current token price. This is a rough comparison, not a swap quote or a prediction of sell impact.`
              : "Reserve share is unavailable without both a token price and reported token-side reserves. Liquidity ratios are not swap quotes."}
          </p>
        </div>
      </div>

      {showSplitCalculator && (
        <section className="split-calculator" aria-labelledby="split-title">
          <div className="split-calculator-heading">
            <div>
              <p className="eyebrow">Safer exit options</p>
              <h4 id="split-title">Consider splitting this amount</h4>
            </div>
            <span className="split-calculator-tag">Not a quote</span>
          </div>
          <p className="split-calculator-copy">
            Splitting may reduce price impact. These suggested sizes are based
            on your current amount; analyze each size again to see a new quote.
            No split-specific impact is simulated or guaranteed.
          </p>

          {splitSuggestions === null ? (
            <p className="split-unavailable">
              Token precision or amount details are unavailable, so split sizes
              cannot be calculated safely.
            </p>
          ) : usableSplits.length === 0 ? (
            <p className="split-unavailable">
              This amount is too small to divide into smaller positive amounts
              at the token&apos;s supported precision.
            </p>
          ) : (
            <div className="split-options">
              {usableSplits.map((suggestion) => (
                <article
                  className="split-option"
                  key={suggestion.orderCount}
                >
                  <span className="split-option-count">
                    {suggestion.orderCount} equal orders
                  </span>
                  <strong className="split-option-amount">
                    {suggestion.amountPerOrder} {tokenSymbol}
                  </strong>
                  <span className="split-option-impact">
                    May lower per-order impact · not quoted
                  </span>
                  {suggestion.remainder !== "0" && (
                    <span className="split-option-remainder">
                      Remainder: {suggestion.remainder} {tokenSymbol}
                    </span>
                  )}
                  <button
                    className="split-use-button"
                    onClick={() => onUseSplitSize(suggestion.amountPerOrder)}
                    type="button"
                  >
                    Use this size
                  </button>
                </article>
              ))}
            </div>
          )}
        </section>
      )}

      {report && report.pools.length > 0 && (
        <div className="pools-list">
          <div className="pools-heading">
            <strong>Top pools</strong>
            <span>{report.pools.length} returned by CoinGecko</span>
          </div>
          {report.pools.slice(0, 3).map((pool) => (
            <PoolRow key={pool.address} pool={pool} />
          ))}
        </div>
      )}

      <div className="request-summary">
        <div>
          <span>Mint address</span>
          <code title={request?.mintAddress}>
            {request?.mintAddress ?? "Not entered"}
          </code>
        </div>
        <div>
          <span>Amount to sell</span>
          <code className="mono">{request?.amountToSell ?? "—"}</code>
        </div>
        <div>
          <span>Last trade</span>
          {token?.lastTradeAt ? (
            <time className="mono" dateTime={token.lastTradeAt}>
              {new Date(token.lastTradeAt).toLocaleString()}
            </time>
          ) : (
            <code className="mono">Not available</code>
          )}
        </div>
        <div>
          <span>Checked at</span>
          {report?.checkedAt ? (
            <time className="mono" dateTime={report.checkedAt}>
              {new Date(report.checkedAt).toLocaleTimeString()}
            </time>
          ) : (
            <code className="mono">Not available</code>
          )}
        </div>
      </div>
    </section>
  );
}