"use client";

import dynamic from "next/dynamic";
import { useWallet } from "@solana/wallet-adapter-react";

function WalletButtonFallback() {
  return (
    <button
      aria-label="Connect Solana wallet"
      className="wallet-adapter-button wallet-adapter-button-trigger"
      disabled
      type="button"
    >
      Connect wallet
    </button>
  );
}

const WalletMultiButton = dynamic(
  () =>
    import("@solana/wallet-adapter-react-ui").then(
      (module) => module.WalletMultiButton,
    ),
  { ssr: false, loading: WalletButtonFallback },
);

function shortenAddress(address: string): string {
  return `${address.slice(0, 4)}…${address.slice(-4)}`;
}

export default function WalletButton() {
  const { publicKey } = useWallet();
  const address = publicKey?.toBase58();

  return (
    <WalletMultiButton
      aria-label={
        address
          ? `Connected wallet ${shortenAddress(address)}`
          : "Connect Solana wallet"
      }
    >
      {address ? shortenAddress(address) : "Connect wallet"}
    </WalletMultiButton>
  );
}