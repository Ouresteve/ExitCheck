"use client";

import { useState, type FormEvent } from "react";
import type { ExitAnalysisRequest } from "@/types";
import { isPositiveTokenAmount, isSolanaMintAddress } from "@/lib/validation";

type ExitFormProps = {
  onAnalyze: (request: ExitAnalysisRequest) => void;
  isLoading: boolean;
  prefill?: (ExitAnalysisRequest & { symbol?: string }) | null;
};

export default function ExitForm({
  onAnalyze,
  isLoading,
  prefill,
}: ExitFormProps) {
  const [mintAddress, setMintAddress] = useState(prefill?.mintAddress ?? "");
  const [amountToSell, setAmountToSell] = useState(
    prefill?.amountToSell ?? "",
  );
  const [mintError, setMintError] = useState<string | null>(null);
  const [amountError, setAmountError] = useState<string | null>(null);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const normalizedAddress = mintAddress.trim();
    const normalizedAmount = amountToSell.trim();

    const invalidAddress = !isSolanaMintAddress(normalizedAddress);
    const invalidAmount = !isPositiveTokenAmount(normalizedAmount);

    setMintError(
      invalidAddress
        ? "Enter a Solana mint address using 32–44 Base58 characters."
        : null,
    );
    setAmountError(
      invalidAmount ? "Enter a token amount greater than zero." : null,
    );

    if (invalidAddress || invalidAmount) {
      return;
    }

    onAnalyze({
      mintAddress: normalizedAddress,
      amountToSell: normalizedAmount,
    });
  }

  return (
    <form className="exit-form" onSubmit={handleSubmit} noValidate>
      <div className="field">
        <label className="field-label" htmlFor="mint-address">
          Solana mint address
          <span className="field-hint">Required</span>
        </label>
        <div className="input-wrap">
          <svg
            aria-hidden="true"
            fill="none"
            viewBox="0 0 20 20"
            xmlns="http://www.w3.org/2000/svg"
          >
            <circle cx="8.75" cy="8.75" r="5.75" stroke="currentColor" />
            <path
              d="m13 13 4 4"
              stroke="currentColor"
              strokeLinecap="round"
            />
          </svg>
          <input
            autoComplete="off"
            autoCapitalize="off"
            id="mint-address"
            maxLength={44}
            onChange={(event) => {
              setMintAddress(event.target.value);
              if (mintError) setMintError(null);
            }}
            placeholder="Paste a token mint address"
            spellCheck={false}
            value={mintAddress}
            aria-describedby={
              mintError ? "mint-address-hint mint-address-error" : "mint-address-hint"
            }
            aria-invalid={Boolean(mintError)}
          />
        </div>
        <p className="field-note" id="mint-address-hint">
          We&apos;ll look up available pools and market data for this token.
        </p>
        {mintError && (
          <p className="field-error" id="mint-address-error" role="alert">
            {mintError}
          </p>
        )}
      </div>

      <div className="field">
        <label className="field-label" htmlFor="amount-to-sell">
          Amount you may sell
          <span className="field-hint">Hypothetical</span>
        </label>
        <div className="input-wrap">
          <input
            id="amount-to-sell"
            inputMode="decimal"
            onChange={(event) => {
              setAmountToSell(event.target.value);
              if (amountError) setAmountError(null);
            }}
            placeholder="0.00"
            type="number"
            min="0"
            step="any"
            value={amountToSell}
            aria-describedby={amountError ? "amount-to-sell-error" : undefined}
            aria-invalid={Boolean(amountError)}
          />
          <span className="input-suffix">
            {prefill?.mintAddress === mintAddress && prefill.symbol
              ? prefill.symbol
              : "TOKENS"}
          </span>
        </div>
        {amountError && (
          <p className="field-error" id="amount-to-sell-error" role="alert">
            {amountError}
          </p>
        )}
      </div>

      <button className="primary-button" type="submit" disabled={isLoading}>
        {isLoading ? "Checking live data…" : "Check exit conditions"}
        <svg
          aria-hidden="true"
          fill="none"
          viewBox="0 0 20 20"
          xmlns="http://www.w3.org/2000/svg"
        >
          <path
            opacity={isLoading ? 0 : 1}
            d="M4.5 10h10m-4-4 4 4-4 4"
            stroke="currentColor"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="1.5"
          />
        </svg>
      </button>
    </form>
  );
}