import type { Metadata } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import WalletProvider from "@/components/wallet/WalletProvider";
import "@solana/wallet-adapter-react-ui/styles.css";
import "./globals.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

const jetBrainsMono = JetBrains_Mono({
  variable: "--font-jetbrains-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "ExitCheck — Know your exit before you enter",
  description:
    "Understand Solana token liquidity and potential exit conditions before you trade.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${inter.variable} ${jetBrainsMono.variable}`}>
      <body>
        <WalletProvider>{children}</WalletProvider>
      </body>
    </html>
  );
}
