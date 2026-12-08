"use client";

import { useWallet } from "@solana/wallet-adapter-react";
import type { PublicKey } from "@solana/web3.js";
import { useEffect, useState } from "react";
import { formatBaseUnits } from "@/lib/analysis";
import type { TokenBalance, TokenMetadata } from "@/lib/holdings";

const MAX_PRICE_MINTS = 50;

type Holding = {
  mintAddress: string;
  amount: string;
  decimals: number;
  name: string;
  symbol: string;
  priceUsd: number | null;
};

type HoldingPrefill = {
  mintAddress: string;
  amountToSell: string;
  symbol?: string;
};

type HoldingsListProps = {
  onCheckExit: (prefill: HoldingPrefill) => void;
};

type RecordValue = Record<string, unknown>;

function asRecord(value: unknown): RecordValue | null {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as RecordValue)
    : null;
}

function formatUsdValue(amount: string, decimals: number, price: number) {
  const value = Number(formatBaseUnits(amount, decimals)) * price;
  if (!Number.isFinite(value)) {
    return null;
  }

  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: value > 0 && value < 0.01 ? 6 : 2,
  }).format(value);
}

function getErrorMessage(payload: unknown): string | null {
  const error = asRecord(payload)?.error;
  return typeof error === "string" ? error : null;
}

function isTokenBalance(value: unknown): value is TokenBalance {
  const balance = asRecord(value);
  return (
    typeof balance?.mintAddress === "string" &&
    typeof balance.amount === "string" &&
    /^\d+$/.test(balance.amount) &&
    typeof balance.decimals === "number" &&
    Number.isInteger(balance.decimals) &&
    balance.decimals >= 0 &&
    balance.decimals <= 255
  );
}

function parseHoldingsResponse(payload: unknown): {
  balances: TokenBalance[];
  metadata: Map<string, TokenMetadata>;
  metadataError: string | null;
} {
  const response = asRecord(payload);
  if (
    !Array.isArray(response?.balances) ||
    !response.balances.every(isTokenBalance)
  ) {
    throw new Error("The wallet service returned invalid balance data.");
  }

  const rawMetadata = asRecord(response.metadata);
  if (!rawMetadata) {
    throw new Error("The wallet service returned invalid token metadata.");
  }

  const metadata = new Map<string, TokenMetadata>();
  for (const [mintAddress, value] of Object.entries(rawMetadata)) {
    const item = asRecord(value);
    if (
      !item ||
      (item.name !== null && typeof item.name !== "string") ||
      (item.symbol !== null && typeof item.symbol !== "string")
    ) {
      throw new Error("The wallet service returned invalid token metadata.");
    }

    metadata.set(mintAddress, {
      name: item.name,
      symbol: item.symbol,
    });
  }

  const metadataError = response.metadataError;
  if (metadataError !== null && typeof metadataError !== "string") {
    throw new Error("The wallet service returned invalid metadata status.");
  }

  return {
    balances: response.balances,
    metadata,
    metadataError,
  };
}

export default function HoldingsList({ onCheckExit }: HoldingsListProps) {
  const { connected, publicKey } = useWallet();
  if (!connected || !publicKey) {
    return null;
  }

  return (
    <ConnectedHoldings
      key={publicKey.toBase58()}
      publicKey={publicKey}
      onCheckExit={onCheckExit}
    />
  );
}

function ConnectedHoldings({
  publicKey,
  onCheckExit,
}: HoldingsListProps & { publicKey: PublicKey }) {
  const [holdings, setHoldings] = useState<Holding[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingPrices, setIsLoadingPrices] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [metadataNotice, setMetadataNotice] = useState<string | null>(null);
  const [priceNotice, setPriceNotice] = useState<string | null>(null);
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    const owner = publicKey;

    async function loadHoldings() {
      let balancesLoaded = false;

      try {
        const response = await fetch("/api/holdings", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ owner: owner.toBase58() }),
          cache: "no-store",
        });
        const payload: unknown = await response.json();

        if (!response.ok) {
          throw new Error(
            getErrorMessage(payload) ??
              "Could not load token balances from Solana. Try again.",
          );
        }

        const result = parseHoldingsResponse(payload);
        const balances = result.balances;
        const mintAddresses = balances.map((balance) => balance.mintAddress);
        const nextHoldings = balances.map((balance) => ({
          ...balance,
          name:
            result.metadata.get(balance.mintAddress)?.name ??
            `Token ${balance.mintAddress.slice(0, 4)}…`,
          symbol: result.metadata.get(balance.mintAddress)?.symbol ?? "Unknown",
          priceUsd: null,
        }));

        if (cancelled) {
          return;
        }

        setHoldings(nextHoldings);
        balancesLoaded = true;
        setIsLoading(false);
        setMetadataNotice(result.metadataError);

        if (mintAddresses.length === 0) {
          return;
        }

        setIsLoadingPrices(true);

        for (
          let index = 0;
          index < mintAddresses.length;
          index += MAX_PRICE_MINTS
        ) {
          if (index > 0) {
            await new Promise((resolve) => setTimeout(resolve, 2100));
          }

          const mints = mintAddresses.slice(index, index + MAX_PRICE_MINTS);
          const response = await fetch("/api/holdings/prices", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ mints }),
            cache: "no-store",
          });
          const payload: unknown = await response.json();

          if (!response.ok) {
            throw new Error(
              getErrorMessage(payload) ??
                "Token prices could not be loaded right now.",
            );
          }

          const prices = asRecord(asRecord(payload)?.prices);
          if (!prices) {
            throw new Error("The token price service returned invalid data.");
          }

          if (cancelled) {
            return;
          }

          setHoldings((current) =>
            current.map((holding) => {
              const price = prices[holding.mintAddress];
              return {
                ...holding,
                priceUsd:
                  typeof price === "number" &&
                  Number.isFinite(price) &&
                  price > 0
                    ? price
                    : null,
              };
            }),
          );
        }

        if (!cancelled) {
          setPriceNotice(
            "USD values are rough reference estimates. Tokens without a reliable Jupiter price are shown as unavailable.",
          );
        }
      } catch (loadError) {
        if (!cancelled) {
          if (!balancesLoaded) {
            setError(
              loadError instanceof Error
                ? loadError.message
                : "Could not load token balances from Solana. Try again.",
            );
          } else {
            setPriceNotice(
              loadError instanceof Error
                ? loadError.message
                : "Token prices could not be loaded right now.",
            );
          }
        }
      } finally {
        if (!cancelled) {
          setIsLoading(false);
          setIsLoadingPrices(false);
        }
      }
    }

    void loadHoldings();

    return () => {
      cancelled = true;
    };
  }, [publicKey, retryKey]);

  return (
    <section
      className="holdings-panel"
      aria-labelledby="holdings-title"
      aria-busy={isLoading || isLoadingPrices}
    >
      <div className="holdings-heading">
        <div>
          <p className="eyebrow">Connected wallet</p>
          <h2 id="holdings-title">Check my bags</h2>
        </div>
        <span className="holdings-count">
          {isLoading ? "Loading" : `${holdings.length} assets`}
        </span>
      </div>
      <p className="holdings-description">
        Read-only balances from Solana mainnet. Select a holding to prefill a
        full-balance exit check.
      </p>

      {isLoading && (
        <p className="holdings-state" role="status">
          Loading token balances from Solana…
        </p>
      )}

      {!isLoading && error && (
        <div className="holdings-error" role="alert">
          <p>{error}</p>
          <button
            className="holding-action"
            type="button"
            onClick={() => {
              setHoldings([]);
              setIsLoading(true);
              setError(null);
              setMetadataNotice(null);
              setPriceNotice(null);
              setRetryKey((current) => current + 1);
            }}
          >
            Retry
          </button>
        </div>
      )}

      {!isLoading && !error && holdings.length === 0 && (
        <p className="holdings-state" role="status">
          No non-zero token balances were found for this wallet.
        </p>
      )}

      {metadataNotice && (
        <p className="holdings-notice" role="status">
          {metadataNotice}
        </p>
      )}

      {holdings.length > 0 && (
        <ul className="holdings-list">
          {holdings.map((holding) => {
            const amount = formatBaseUnits(holding.amount, holding.decimals);
            const usdValue =
              holding.priceUsd === null
                ? null
                : formatUsdValue(
                    holding.amount,
                    holding.decimals,
                    holding.priceUsd,
                  );

            return (
              <li className="holding-row" key={holding.mintAddress}>
                <div className="holding-identity">
                  <strong>{holding.name}</strong>
                  <span>{holding.symbol}</span>
                  <code title={holding.mintAddress}>{holding.mintAddress}</code>
                </div>
                <div className="holding-balance">
                  <strong className="mono">{amount}</strong>
                  <span>
                    {isLoadingPrices
                      ? "Loading estimate…"
                      : usdValue
                        ? `~${usdValue}`
                        : "USD value unavailable"}
                  </span>
                </div>
                <button
                  className="holding-action"
                  type="button"
                  aria-label={`Check exit for ${holding.name}`}
                  onClick={() =>
                    onCheckExit({
                      mintAddress: holding.mintAddress,
                      amountToSell: amount,
                      symbol:
                        holding.symbol === "Unknown"
                          ? undefined
                          : holding.symbol,
                    })
                  }
                >
                  Check exit
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {isLoadingPrices && (
        <p className="holdings-notice" role="status">
          Fetching available USD price estimates…
        </p>
      )}

      {priceNotice && !isLoadingPrices && (
        <p className="holdings-notice" role="status">
          {priceNotice}
        </p>
      )}

      <p className="holdings-attribution">
        Token names from on-chain metadata. Price estimates by{" "}
        <a href="https://jup.ag/" target="_blank" rel="noreferrer">
          Jupiter
        </a>
        .
      </p>
    </section>
  );
}