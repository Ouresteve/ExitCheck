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
   SOLANA_RPC_URL=
   ```

   `COINGECKO_API_KEY` is required. Paste the API key as plain text after the
   equals sign; quotes are not needed for a key without spaces. `JUPITER_API_KEY`
   is optional and may be left blank for keyless quote requests. Do not commit
   `.env.local` or share API keys in chat, screenshots, source code, or
   browser-visible variables.

   `SOLANA_RPC_URL` is optional and defaults to Solana's shared mainnet RPC.
   For more reliable wallet reads, set it to an HTTPS endpoint from your RPC
   provider. It is server-only; do not prefix it with `NEXT_PUBLIC_`.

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

The exit-risk badge is a heuristic based on the most severe available signal.
It rates the absolute Jupiter quote impact as Low (<1%), Medium (1–<5%), High
(5–<15%), or Extreme (≥15%). Reserve share is rated Low (<2%), Medium (2–<8%),
High (8–<25%), or Extreme (≥25%). Reserve share is liquidity context, not a
swap quote. If neither metric is available, the report shows Unknown rather
than treating missing data as low risk.

When a Jupiter impact quote is at least 3%, or the risk level is High or
Extreme, the report offers 2-, 3-, and 4-order split sizes when token precision
allows. Sizes are rounded down to supported token units, and any remainder is
shown. The per-order impact label is qualitative: ExitCheck does not request
separate split quotes, promise lower impact, or place orders. **Use this size**
only prefills the form; run a new analysis to request a quote for that amount.

When a positive Jupiter quote is available, **Open on Jupiter** links to the
Jupiter swap page with the analyzed sell token, USDC, and amount prefilled. The
link opens a new tab; ExitCheck does not connect a wallet, sign, or submit a
transaction. Jupiter may return updated route terms, which users should review
before choosing whether to trade.

Each successful live analysis can consume a CoinGecko API credit. Before
sharing a public deployment, configure request-rate protection and monitor
provider usage in the deployment and CoinGecko dashboards.

## Wallet connection

The header offers an optional Solana wallet connection for wallets that support
the Wallet Standard, including Phantom, Solflare, and Backpack. Wallet
connections use Solana mainnet-beta. The connected public address is displayed
in shortened form. When connected, ExitCheck reads non-zero SPL Token and
Token-2022 balances directly from Solana RPC. Token names and symbols are read
from available on-chain Metaplex metadata; tokens without that metadata use a
short mint label. Reference USD estimates use Jupiter Price API v3 and remain
unavailable when Jupiter does not return a reliable price. These are not swap
quotes.

Selecting **Check exit** fills in the full token balance and mint in the
analysis form; it does not submit an analysis automatically. ExitCheck does not
request signatures or submit transactions. The wallet's public address is sent
to the read-only `POST /api/holdings` route to retrieve token balances and
on-chain metadata. It is not sent to the market analysis route. `SOLANA_RPC_URL`
is read only on the server and may contain provider credentials; the app never
returns it to the browser. Shared public RPC endpoints may be rate-limited or
block requests, so configure a provider endpoint for production-scale traffic.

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

`POST /api/holdings/prices` accepts up to 50 Solana mint addresses per request
and returns available Jupiter USD reference prices. Mints without a reliable
price are omitted. The wallet address and token balances are never sent to
this route.

## Project structure

- `src/app/api/analyze/route.ts` — request validation and provider orchestration
- `src/lib/coingecko.ts` — CoinGecko token and top-pool client
- `src/lib/jupiter.ts` — quote-only Jupiter client
- `src/lib/analysis.ts` — base-unit conversion and reserve-share context
- `src/lib/validation.ts` — shared request and form validation
- `src/lib/analysis.test.mjs` — focused calculation and validation tests
- `src/components/exit/` — token input, dashboard, and exit report
- `src/components/portfolio/` — read-only wallet token holdings
- `src/components/wallet/` — mainnet wallet providers and connect button
- `src/app/api/holdings/prices/route.ts` — server-side batched Jupiter prices
- `src/types/index.ts` — API and UI data contracts

## Scripts

```powershell
npm run dev
npm run lint
npm test
npm run build
```

The focused unit tests cover exact token balance aggregation, Metaplex metadata
parsing, missing Jupiter prices, token base-unit conversion, amount precision,
and reserve-share calculations. Live token prices are requested server-side;
live analysis checks require valid keys in `.env.local`.

## Data attribution

The report links to CoinGecko and GeckoTerminal as sources for on-chain market
data. Public displays of their data should retain the attribution and linked
branding required by the [CoinGecko attribution guide](https://brand.coingecko.com/resources/attribution-guide).
Jupiter route quotes are attributed to [Jupiter](https://jup.ag/).

## Out of scope for this MVP

- Wallet transaction signing
- A guarantee that a token is safe or that a route will execute
- Treating reserve ratios as exact swap quotes
