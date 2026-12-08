import { PublicKey } from "@solana/web3.js";
import { getWalletHoldings, SolanaRpcError } from "@/lib/solanaRpc";
import { isSolanaMintAddress } from "@/lib/validation";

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

  if (
    typeof body !== "object" ||
    body === null ||
    Array.isArray(body) ||
    !("owner" in body) ||
    typeof body.owner !== "string" ||
    !isSolanaMintAddress(body.owner)
  ) {
    return Response.json(
      { error: "Provide a valid Solana wallet address." },
      { status: 400 },
    );
  }

  let ownerAddress: string;
  try {
    ownerAddress = new PublicKey(body.owner.trim()).toBase58();
  } catch {
    return Response.json(
      { error: "Provide a valid Solana wallet address." },
      { status: 400 },
    );
  }

  try {
    const holdings = await getWalletHoldings(ownerAddress);
    return Response.json(holdings, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    if (error instanceof SolanaRpcError) {
      return Response.json(
        { error: error.message },
        { status: error.statusCode },
      );
    }

    throw error;
  }
}
