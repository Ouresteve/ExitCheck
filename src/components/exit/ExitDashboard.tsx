"use client";

import { useState } from "react";
import ExitForm from "@/components/exit/ExitForm";
import ExitResult from "@/components/exit/ExitResult";
import HoldingsList from "@/components/portfolio/HoldingsList";
import WalletButton from "@/components/wallet/WalletButton";
import type { ExitAnalysisReport, ExitAnalysisRequest } from "@/types";

function BrandMark() {
  return (
    <span className="brand-mark" aria-hidden="true">
      <svg
        fill="none"
        viewBox="0 0 20 20"
        xmlns="http://www.w3.org/2000/svg"
      >
        <path
          d="M10 2.2 3.7 4.7v4.1c0 3.6 2.6 6.7 6.3 8 3.7-1.3 6.3-4.4 6.3-8V4.7L10 2.2Z"
          stroke="currentColor"
          strokeLinejoin="round"
          strokeWidth="1.35"
        />
        <path
          d="m7.6 9.8 1.6 1.6 3.3-3.5"
          stroke="currentColor"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth="1.35"
        />
      </svg>
    </span>
  );
}

function SignalIcon({ kind }: { kind: "pool" | "activity" | "price" }) {
  if (kind === "pool") {
    return (
      <svg
        aria-hidden="true"
        fill="none"
        viewBox="0 0 20 20"
        xmlns="http://www.w3.org/2000/svg"
      >
        <path
          d="M3 6.2h14M3 10h14m-14 3.8h14M6 4v12m8-12v12"
          stroke="currentColor"
          strokeLinecap="round"
          strokeWidth="1.25"
        />
      </svg>
    );
  }

  if (kind === "activity") {
    return (
      <svg
        aria-hidden="true"
        fill="none"
        viewBox="0 0 20 20"
        xmlns="http://www.w3.org/2000/svg"
      >
        <path
          d="M2.5 10h3l2-5 4 10 2-5h4"
          stroke="currentColor"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth="1.25"
        />
      </svg>
    );
  }

  return (
    <svg
      aria-hidden="true"
      fill="none"
      viewBox="0 0 20 20"
      xmlns="http://www.w3.org/2000/svg"
    >
      <path
        d="M3 14.5 7.2 10l3 2.4L16.8 5M12.5 5h4.3v4.3"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="1.25"
      />
    </svg>
  );
}

export default function ExitDashboard() {
  const [request, setRequest] = useState<ExitAnalysisRequest | null>(null);
  const [report, setReport] = useState<ExitAnalysisReport | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [formPrefill, setFormPrefill] = useState<
    (ExitAnalysisRequest & { symbol?: string }) | null
  >(null);
  const [formPrefillVersion, setFormPrefillVersion] = useState(0);
  const [splitPrefill, setSplitPrefill] =
    useState<ExitAnalysisRequest | null>(null);
  const [isSplitAnalysis, setIsSplitAnalysis] = useState(false);

  function prefillExitForm(
    prefill: ExitAnalysisRequest & { symbol?: string },
    isSplitSuggestion = false,
  ) {
    setFormPrefill(prefill);
    setFormPrefillVersion((current) => current + 1);
    setSplitPrefill(
      isSplitSuggestion
        ? {
            mintAddress: prefill.mintAddress,
            amountToSell: prefill.amountToSell,
          }
        : null,
    );
    setIsSplitAnalysis(false);
    setRequest(null);
    setReport(null);
    setError(null);
    document
      .getElementById("mint-address")
      ?.focus({ preventScroll: true });
    document
      .getElementById("analysis")
      ?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  async function analyzeExit(nextRequest: ExitAnalysisRequest) {
    setIsSplitAnalysis(
      splitPrefill?.mintAddress === nextRequest.mintAddress &&
        splitPrefill.amountToSell === nextRequest.amountToSell,
    );
    setSplitPrefill(null);
    setRequest(nextRequest);
    setReport(null);
    setError(null);
    setIsLoading(true);

    try {
      const response = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(nextRequest),
        cache: "no-store",
      });
      const payload: unknown = await response.json();

      if (!response.ok) {
        const message =
          typeof payload === "object" &&
          payload !== null &&
          "error" in payload &&
          typeof payload.error === "string"
            ? payload.error
            : "ExitCheck could not complete this analysis. Please try again.";
        throw new Error(message);
      }

      setReport(payload as ExitAnalysisReport);
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "ExitCheck could not complete this analysis. Please try again.",
      );
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <div className="app-shell">
      <header className="site-header">
        <a className="brand" href="#top" aria-label="ExitCheck home">
          <BrandMark />
          <span className="brand-wordmark">
            Exit<span>Check</span>
          </span>
        </a>

        <nav className="header-links" aria-label="Main navigation">
          <a href="#analysis">Analysis</a>
          <a href="#methodology">How it works</a>
          <span className="header-state">
            <span className="state-dot" />
            Live data on request
          </span>
          <WalletButton />
        </nav>
      </header>

      <main className="page-main" id="top">
        <section className="hero" aria-labelledby="page-title">
          <div>
            <p className="eyebrow">Solana exit intelligence</p>
            <h1 id="page-title">
              Know your exit
              <br />
              <span>before you enter.</span>
            </h1>
          </div>
          <p className="hero-copy">
            A clearer view of token liquidity and potential sell conditions,
            built to help you understand the trade before you make it.
          </p>
        </section>

        <HoldingsList
          onCheckExit={prefillExitForm}
        />

        <section className="workspace" id="analysis" aria-labelledby="analysis-title">
          <div className="workspace-heading">
            <div>
              <p className="eyebrow">Token analysis</p>
              <h2 id="analysis-title">Check a potential exit</h2>
            </div>
            <span className="network-label">
              <span className="network-mark" />
              Solana
            </span>
          </div>

          <div className="workspace-grid">
            <section className="input-panel" aria-labelledby="input-title">
              <div className="panel-heading">
                <span className="panel-icon" aria-hidden="true">
                  <SignalIcon kind="pool" />
                </span>
                <div>
                  <p className="eyebrow">01 / Inputs</p>
                  <h3 id="input-title">Set your scenario</h3>
                </div>
              </div>
              <p className="panel-description">
                Add a token mint and the amount you may want to sell. Wallet
                connection is optional.
              </p>

              <ExitForm
                key={formPrefillVersion}
                onAnalyze={analyzeExit}
                isLoading={isLoading}
                prefill={formPrefill}
              />

              <p className="privacy-note">
                <svg
                  aria-hidden="true"
                  fill="none"
                  viewBox="0 0 20 20"
                  xmlns="http://www.w3.org/2000/svg"
                >
                  <path
                    d="M5.2 8.5V6.8a4.8 4.8 0 0 1 9.6 0v1.7m-10.3 0h11.7v8H4.5v-8Zm5.5 3v2"
                    stroke="currentColor"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="1.25"
                  />
                </svg>
                Holdings use public Solana data. No signing or transactions.
              </p>
            </section>

            <ExitResult
              request={request}
              report={report}
              isLoading={isLoading}
              error={error}
              isSplitSuggestion={isSplitAnalysis}
              onUseSplitSize={(amountToSell) => {
                if (!request || !report) {
                  return;
                }

                prefillExitForm({
                  mintAddress: request.mintAddress,
                  amountToSell,
                  symbol: report.token.symbol ?? undefined,
                }, true);
              }}
            />
          </div>
        </section>

        <section className="signals-section" aria-labelledby="signals-title">
          <div className="section-heading">
            <div>
              <p className="eyebrow">What we evaluate</p>
              <h2 id="signals-title">Evidence before conclusions</h2>
            </div>
            <p>Metrics appear only when source data is available.</p>
          </div>

          <div className="signal-grid">
            <article className="signal-item">
              <span className="signal-icon">
                <SignalIcon kind="pool" />
              </span>
              <div>
                <h3>Pool depth</h3>
                <p>Liquidity and its distribution across available pools.</p>
              </div>
            </article>
            <article className="signal-item">
              <span className="signal-icon">
                <SignalIcon kind="activity" />
              </span>
              <div>
                <h3>Trading activity</h3>
                <p>Volume and swap activity, with missing data kept explicit.</p>
              </div>
            </article>
            <article className="signal-item">
              <span className="signal-icon">
                <SignalIcon kind="price" />
              </span>
              <div>
                <h3>Exit conditions</h3>
                <p>A route quote for your amount, not a liquidity-ratio guess.</p>
              </div>
            </article>
          </div>
        </section>

        <section className="methodology" id="methodology">
          <span className="methodology-mark" aria-hidden="true">
            <svg
              fill="none"
              viewBox="0 0 20 20"
              xmlns="http://www.w3.org/2000/svg"
            >
              <circle cx="10" cy="10" r="7.2" stroke="currentColor" />
              <path
                d="M10 9.2v4m0-6.2h.01"
                stroke="currentColor"
                strokeLinecap="round"
                strokeWidth="1.4"
              />
            </svg>
          </span>
          <div>
            <h2>Transparent by design</h2>
            <p>
              Pool reserves describe available liquidity, not a guaranteed sale
              price. ExitCheck separates live route quotes from market context,
              shows when information is missing, and explains the evidence
              behind each warning.
            </p>
          </div>
        </section>
      </main>

      <footer className="site-footer">
        <span>Know your exit before you enter.</span>
        <div className="footer-sources">
          <span>Market data by</span>
          <a
            className="source-link"
            href="https://www.coingecko.com/en/api"
            target="_blank"
            rel="noreferrer"
          >
            CoinGecko
          </a>
          <span className="source-separator">/</span>
          <a
            className="source-link"
            href="https://www.geckoterminal.com/"
            target="_blank"
            rel="noreferrer"
          >
            GeckoTerminal
          </a>
          <span className="source-separator">·</span>
          <a
            className="source-link"
            href="https://jup.ag/"
            target="_blank"
            rel="noreferrer"
          >
            Quotes by Jupiter
          </a>
        </div>
      </footer>
    </div>
  );
}
