import type { ExitAnalysisRequest } from "@/types";

type ExitResultProps = {
  request: ExitAnalysisRequest | null;
};

export default function ExitResult({ request }: ExitResultProps) {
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
          Awaiting data
        </span>
      </div>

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
          <h4>{request ? "Request captured" : "No report yet"}</h4>
          <p>
            {request
              ? "Live token and pool data are not connected yet. No liquidity estimate or risk verdict has been generated."
              : "Enter a mint address and a hypothetical sale amount to prepare an exit check. Live market data will be required for a report."}
          </p>
        </div>
      </div>

      <div className="report-main-metric">
        <div>
          <p>Indicative proceeds</p>
          <strong aria-label="Not available">—</strong>
        </div>
        <span>Requires a live swap route quote</span>
      </div>

      <div className="report-metrics" aria-label="Market data">
        <div className="report-metric">
          <span className="metric-label">Pool liquidity</span>
          <span className="metric-value">—</span>
          <span className="metric-note">Not fetched</span>
        </div>
        <div className="report-metric">
          <span className="metric-label">24h volume</span>
          <span className="metric-value">—</span>
          <span className="metric-note">Not fetched</span>
        </div>
        <div className="report-metric">
          <span className="metric-label">Price impact</span>
          <span className="metric-value">—</span>
          <span className="metric-note">No route quote</span>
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
          <strong>No risk assessment yet</strong>
          <p>
            Liquidity ratios alone are not swap quotes. ExitCheck will explain
            its evidence and assumptions when live data is available.
          </p>
        </div>
      </div>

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
          <span>Data timestamp</span>
          <time className="mono">Not available</time>
        </div>
      </div>
    </section>
  );
}