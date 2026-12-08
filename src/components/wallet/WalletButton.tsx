"use client";

import { useWallet } from "@solana/wallet-adapter-react";
import { WalletMultiButton } from "@solana/wallet-adapter-react-ui";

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