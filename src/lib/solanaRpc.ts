import { clusterApiUrl, PublicKey } from "@solana/web3.js";
import {
  aggregateParsedTokenAccounts,
  readMetaplexTokenMetadata,
  type TokenBalance,
  type TokenMetadata,
} from "@/lib/holdings";

const TOKEN_PROGRAM_IDS = [
  "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA",
  "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb",
];
const TOKEN_METADATA_PROGRAM_ID = new PublicKey(
  "metaqbxxUerdq28cj1RbAWkYQm3ybzjb6a8bt518x1s",
);
const MAX_RPC_ACCOUNTS = 100;

export class SolanaRpcError extends Error {
  constructor(
    readonly statusCode: number,
    message: string,
  ) {
    super(message);
    this.name = "SolanaRpcError";
  }
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function getRpcEndpoint(): string {
  const endpoint =
    process.env.SOLANA_RPC_URL?.trim() || clusterApiUrl("mainnet-beta");
  let url: URL;

  try {
    url = new URL(endpoint);
  } catch {
    throw new SolanaRpcError(
      500,
      "The server-side SOLANA_RPC_URL must be a valid HTTPS URL.",
    );
  }

  if (url.protocol !== "https:") {
    throw new SolanaRpcError(
      500,
      "The server-side SOLANA_RPC_URL must use HTTPS.",
    );
  }

  return url.toString();
}

function httpError(status: number): SolanaRpcError {
  if (status === 401 || status === 403) {
    return new SolanaRpcError(
      502,
      `Solana RPC access was denied (HTTP ${status}). Configure a server-side SOLANA_RPC_URL. This is not an empty-wallet result.`,
    );
  }

  if (status === 429) {
    return new SolanaRpcError(
      503,
      "Solana RPC rate limit reached. Try again shortly or configure a server-side SOLANA_RPC_URL.",
    );
  }

  return new SolanaRpcError(
    502,
    `Solana RPC returned an unexpected response (HTTP ${status}).`,
  );
}

async function requestSolanaRpc(
  method: string,
  params: unknown[],
): Promise<unknown> {
  let response: Response;

  try {
    response = await fetch(getRpcEndpoint(), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
  } catch (error) {
    if (error instanceof Error && error.name === "TimeoutError") {
      throw new SolanaRpcError(504, "Solana RPC did not respond in time.");
    }

    if (error instanceof TypeError) {
      throw new SolanaRpcError(502, "Could not connect to Solana RPC.");
    }

    throw error;
  }

  if (!response.ok) {
    throw httpError(response.status);
  }

  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    throw new SolanaRpcError(502, "Solana RPC returned unreadable data.");
  }

  const envelope = asRecord(payload);
  if (!envelope) {
    throw new SolanaRpcError(502, "Solana RPC returned invalid data.");
  }

  if (envelope.error !== undefined) {
    const rpcError = asRecord(envelope.error);
    const message = rpcError?.message;
    const code = rpcError?.code;

    if (code === 403 || (typeof message === "string" && /forbidden/i.test(message))) {
      throw httpError(403);
    }
    if (code === 429 || code === -32005) {
      throw httpError(429);
    }

    throw new SolanaRpcError(
      502,
      "Solana RPC returned an error while reading wallet data.",
    );
  }

  if (!("result" in envelope)) {
    throw new SolanaRpcError(502, "Solana RPC returned an incomplete response.");
  }

  return envelope.result;
}

function getAccountData(result: unknown): unknown[] {
  const values = asRecord(result)?.value;
  if (!Array.isArray(values)) {
    throw new SolanaRpcError(
      502,
      "Solana RPC returned invalid token-account data.",
    );
  }

  return values.map((value) => {
    const account = asRecord(asRecord(value)?.account);
    if (!account || !("data" in account)) {
      throw new SolanaRpcError(
        502,
        "Solana RPC returned an invalid token account.",
      );
    }
    return account.data;
  });
}

async function loadTokenMetadata(
  mintAddresses: string[],
): Promise<Map<string, TokenMetadata>> {
  const metadata = new Map<string, TokenMetadata>();

  for (
    let index = 0;
    index < mintAddresses.length;
    index += MAX_RPC_ACCOUNTS
  ) {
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
      return address.toBase58();
    });
    const result = await requestSolanaRpc("getMultipleAccounts", [
      metadataAddresses,
      { encoding: "base64" },
    ]);
    const values = asRecord(result)?.value;

    if (!Array.isArray(values) || values.length !== mints.length) {
      throw new SolanaRpcError(
        502,
        "Solana RPC returned invalid token metadata accounts.",
      );
    }

    values.forEach((value, accountIndex) => {
      if (value === null) {
        return;
      }

      const account = asRecord(value);
      const data = account?.data;
      if (
        account?.owner !== TOKEN_METADATA_PROGRAM_ID.toBase58() ||
        !Array.isArray(data) ||
        typeof data[0] !== "string" ||
        data[1] !== "base64"
      ) {
        return;
      }

      const tokenMetadata = readMetaplexTokenMetadata(
        Buffer.from(data[0], "base64"),
      );
      if (tokenMetadata) {
        metadata.set(mints[accountIndex], tokenMetadata);
      }
    });
  }

  return metadata;
}

export async function getWalletHoldings(ownerAddress: string): Promise<{
  balances: TokenBalance[];
  metadata: Record<string, TokenMetadata>;
  metadataError: string | null;
}> {
  const accountResponses = await Promise.all(
    TOKEN_PROGRAM_IDS.map((programId) =>
      requestSolanaRpc("getTokenAccountsByOwner", [
        ownerAddress,
        { programId },
        { encoding: "jsonParsed" },
      ]),
    ),
  );
  const balances = aggregateParsedTokenAccounts(
    accountResponses.flatMap(getAccountData),
  );

  let metadata = new Map<string, TokenMetadata>();
  let metadataError: string | null = null;
  if (balances.length > 0) {
    try {
      metadata = await loadTokenMetadata(
        balances.map((balance) => balance.mintAddress),
      );
    } catch (error) {
      if (!(error instanceof SolanaRpcError)) {
        throw error;
      }
      metadataError =
        "Token names could not be loaded from Solana right now. Balances are still available.";
    }
  }

  return {
    balances,
    metadata: Object.fromEntries(metadata),
    metadataError,
  };
}
