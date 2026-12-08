"use client";

import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import { PublicKey, type Connection } from "@solana/web3.js";
import { useEffect, useState } from "react";
import { formatBaseUnits } from "@/lib/analysis";
import {
  aggregateParsedTokenAccounts,
  readMetaplexTokenMetadata,
} from "@/lib/holdings";

const TOKEN_PROGRAM_IDS = [
  "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA",
  "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb",
];
const TOKEN_METADATA_PROGRAM_ID = new PublicKey(
  "metaqbxxUerdq28cj1RbAWkYQm3ybzjb6a8bt518x1s",
);
const MAX_RPC_ACCOUNTS = 100;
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

async function loadTokenMetadata(
  connection: Connection,
  mintAddresses: string[],
): Promise<Map<string, { name: string | null; symbol: string | null }>> {
  const metadata = new Map<
    string,
    { name: string | null; symbol: string | null }
  >();

  for (let index = 0; index < mintAddresses.length; index += MAX_RPC_ACCOUNTS) {
    const mints = mintAddresses.slice(index, index + MAX_RPC_ACCOUNTS);
    const metadataAddresses = mints.map((mintAddress) => {
      const mint = new PublicKey(mintAddress);
      const [address] = PublicKey.findProgramAddressSync(
        [
          new TextEncoder().encode("metadata"),
          TOKEN_METADATA_PROGRAM_ID.toBytes(),
          mint.toBytes(),
        ],
        TOKEN_METADATA_PROGRAM_ID,
      );
      return address;
    });
    const accounts = await connection.getMultipleAccountsInfo(metadataAddresses);

    accounts.forEach((account, accountIndex) => {
      if (!account || !account.owner.equals(TOKEN_METADATA_PROGRAM_ID)) {
        return;
      }

      const tokenMetadata = readMetaplexTokenMetadata(account.data);
      if (tokenMetadata) {
        metadata.set(mints[accountIndex], tokenMetadata);
      }
    });
  }

  return metadata;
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
  const { connection } = useConnection();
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
        const tokenAccounts = await Promise.all(
          TOKEN_PROGRAM_IDS.map((programId) =>
            connection.getParsedTokenAccountsByOwner(owner, {
              programId: new PublicKey(programId),
            }),
          ),
        );
        const balances = aggregateParsedTokenAccounts(
          tokenAccounts.flatMap((response) =>
            response.value.map((tokenAccount) => tokenAccount.account.data),
          ),
        );
        const mintAddresses = balances.map((balance) => balance.mintAddress);
        const nextHoldings = balances.map((balance) => ({
          ...balance,
          name: `Token ${balance.mintAddress.slice(0, 4)}…`,
          symbol: "Unknown",
          priceUsd: null,
        }));

        if (cancelled) {
          return;
        }

        setHoldings(nextHoldings);
        balancesLoaded = true;
        setIsLoading(false);

        if (mintAddresses.length === 0) {
          return;
        }

        setIsLoadingPrices(true);

        try {
          const metadata = await loadTokenMetadata(connection, mintAddresses);
          if (cancelled) {
            return;
          }

          setHoldings((current) =>
            current.map((holding) => {
              const tokenMetadata = metadata.get(holding.mintAddress);
              return {
                ...holding,
                name:
                  tokenMetadata?.name ??
                  `Token ${holding.mintAddress.slice(0, 4)}…`,
                symbol: tokenMetadata?.symbol ?? "Unknown",
              };
            }),
          );
        } catch {
          if (!cancelled) {
            setMetadataNotice(
              "Token names could not be loaded from Solana right now. Balances are still available.",
            );
          }
        }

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
  }, [connection, publicKey, retryKey]);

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