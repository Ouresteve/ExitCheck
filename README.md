# ExitCheck

**Know your exit before you enter.**

ExitCheck helps Solana users understand token liquidity and potential sell
conditions before making a decision. It combines CoinGecko / GeckoTerminal
on-chain market data with a read-only Jupiter route quote. It does not submit
transactions or promise that a quote will remain available.

## Current status

The MVP accepts a Solana mint address and a hypothetical amount to sell. It
retrieves token and top-pool data from CoinGecko, then requests a quote-only
Jupiter order to USDC. The Jupiter request has no `taker`, so it does not
include a signable transaction. A successful CoinGecko lookup is still useful
if Jupiter has no route: the report explains that the quote is unavailable.

No sample market numbers are shown as real data. Missing source values remain
unavailable rather than being replaced with zero.

## Requirements

- Node.js 22.18 or later (needed for the built-in TypeScript test runner)
- npm
- A CoinGecko Analyst API key for live on-chain token and pool data
- A Jupiter API key is optional; keyless quote requests have a lower rate limit

## Local setup

1. Install dependencies:

   ```powershell
   npm install
   ```

2. Fill in the ignored local environment file, `.env.local`:

   ```dotenv
   COINGECKO_API_KEY=your_coingecko_analyst_api_key
   JUPITER_API_KEY=
   ```

   `COINGECKO_API_KEY` is required. Paste the API key as plain text after the
   equals sign; quotes are not needed for a key without spaces. `JUPITER_API_KEY`
   is optional and may be left blank for keyless quote requests. Do not commit
   `.env.local` or share API keys in chat, screenshots, source code, or
   browser-visible variables.

3. Start the development server:

   ```powershell
   npm run dev
   ```

4. Open <http://localhost:3000>.

The tracked `.env.example` contains placeholders only. `.env.local` is ignored
by Git. When deploying to Vercel, add the same variables under the project’s
Environment Variables settings; never prefix the CoinGecko key with
`NEXT_PUBLIC_`.

## How analysis works

1. The browser sends the mint and sale amount to `POST /api/analyze`.
2. The server validates the input and fetches the token and included top pools
   from CoinGecko’s Solana on-chain token endpoint.
3. The server converts the entered token amount to base units using the token’s
   reported decimals, then requests a Jupiter Swap API v2 `/order` quote to
   USDC. It does not provide a wallet address or request a transaction.
4. The report displays the source values, the quote and its reported price
   impact, when available, and the time ExitCheck checked the data.

CoinGecko’s `total_reserve_in_usd` is the requested token’s reserve value
across its pools, not the combined value of both sides. ExitCheck may show the
requested amount as a share of that reserve as **liquidity context only**.
That ratio is not a swap quote or a price-impact estimate. Jupiter’s
route-reported price impact and expected output are displayed separately.

Quotes and market data can become stale or change between analysis and any
later trade. A missing quote, pool, price, or timestamp is shown as unavailable;
ExitCheck does not silently substitute another asset or invent a result.
Tokens not indexed by GeckoTerminal may not have CoinGecko on-chain data.

Each successful live analysis can consume a CoinGecko API credit. Before
sharing a public deployment, configure request-rate protection and monitor
provider usage in the deployment and CoinGecko dashboards.

## Wallet connection

The header offers an optional Solana wallet connection for wallets that support
the Wallet Standard, including Phantom, Solflare, and Backpack. Wallet
connections use Solana mainnet-beta. The connected public address is displayed
in shortened form; ExitCheck does not request signatures, submit transactions,
read token holdings, or send wallet information to the analysis API. Keep using
the token mint and amount fields for analysis.

## API route

`POST /api/analyze`

Request body:

```json
{
  "mintAddress": "<Solana mint address>",
  "amountToSell": "<decimal token amount>"
}
```

The route returns normalized token, pool, quote, and timestamp data. Invalid
input returns a client error; upstream failures are reported without exposing
API credentials. The CoinGecko key is sent only in the server-side
`x-cg-pro-api-key` header.

## Project structure

- `src/app/api/analyze/route.ts` — request validation and provider orchestration
- `src/lib/coingecko.ts` — CoinGecko token and top-pool client
- `src/lib/jupiter.ts` — quote-only Jupiter client
- `src/lib/analysis.ts` — base-unit conversion and reserve-share context
- `src/lib/validation.ts` — shared request and form validation
- `src/lib/analysis.test.mjs` — focused calculation and validation tests
- `src/components/exit/` — token input, dashboard, and exit report
- `src/components/wallet/` — mainnet wallet providers and connect button
- `src/types/index.ts` — API and UI data contracts

## Scripts

```powershell
npm run dev
npm run lint
npm test
npm run build
```

The focused unit tests cover token base-unit conversion, amount precision,
optional price-impact values, and reserve-share calculations. Live API checks
require valid keys in `.env.local`.

## Data attribution

The report links to CoinGecko and GeckoTerminal as sources for on-chain market
data. Public displays of their data should retain the attribution and linked
branding required by the [CoinGecko attribution guide](https://brand.coingecko.com/resources/attribution-guide).
Jupiter route quotes are attributed to [Jupiter](https://jup.ag/).

## Out of scope for this MVP

- Wallet holdings inspection and transaction signing
- A guarantee that a token is safe or that a route will execute
- Treating reserve ratios as exact swap quotes
