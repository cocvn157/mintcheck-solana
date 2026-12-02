# MintCheck — Pre-Swap Solana Token Safety Receipt & Exit Simulator

Built from scratch starting **December 2, 2026** for the Superteam Earn *"Long Tail: Build on Solana with CoinGecko Data"* hackathon (**Consumer Apps** track).

**Live App:** https://cocvn157.github.io/mintcheck-solana/
**Repository:** https://github.com/cocvn157/mintcheck-solana
**Demo Video (HD `1280×720`):** [Watch / Download `mintcheck-demo.mp4`](https://cdn.jsdelivr.net/gh/cocvn157/mintcheck-solana@4700f0a4aee4a4d270ffbc2a2885768815f02833/mintcheck-demo.mp4) (`64.8s`, `2.79 MB`, `media` branch)

MintCheck gives everyday Solana users a plain-English pre-swap safety receipt before buying a long-tail token. Paste any mint address, symbol (`JUP`, `PYUSD`, `BONK`, `SOL`), or DEX URL (Jupiter, Birdeye, DexScreener, Pump.fun, Solscan, GeckoTerminal), and MintCheck verifies on-chain mint controls alongside CoinGecko DEX liquidity and round-trip slippage in one calm receipt.

> **Disclaimer:** MintCheck displays both **CoinGecko** market telemetry (`price_usd`, `gt_score`, DEX pools, holder distribution) and the **MintCheck Independent Verdict** computed locally by our deterministic heuristic engine. The MintCheck Verdict score (`0–100`) is our own independent output, never a CoinGecko field. Data provided by [CoinGecko](https://www.coingecko.com/en/api).

---

## Screenshots

### 1. Live Clear Receipt (`JUP`) & Trending Long-Tail Feed
![MintCheck JUP Clear Receipt](screenshots/01-jup-clear-receipt.png)

### 2. Token-2022 Extensions Breakdown & `$1,000` Exit Simulator (`PYUSD`)
![MintCheck PYUSD Token-2022 Receipt](screenshots/02-pyusd-token2022-extensions.png)

### 3. Live CoinGecko Trending Long-Tail Token & Solana Actions / Blink Spec
![MintCheck Trending Token and Solana Blink Inspector](screenshots/03-longtail-trending-blink.png)

---

## How Coingecko API is used

MintCheck combines CoinGecko market and on-chain DEX endpoints in `src/services/coingecko.ts` (plus optional serverless proxy `api/cg.ts` for Vercel deployments with `COINGECKO_API_KEY`):

1. **DEX Pool Depth & 24h Trading Activity (`GET /api/v2/networks/solana/tokens/{mint}?include=top_pools`):**
   - Fetches real-time USD spot price, FDV, top Solana DEX pools (`Orca`, `Raydium`, `Meteora`, `PumpSwap`), reserve depth USD, pool creation age, and 24-hour buy/sell transaction counts.
   - Feeds **Check #4 (DEX Exit Liquidity & Pool Depth)**, **Check #6 (24h Market Activity & Buy/Sell Balance)**, the **Top Solana DEX Pools** table, and the **Swap-Size Exit & Slippage Simulator** (`$50 / $250 / $1,000 / $5,000` constant-product `x * y = k` curve + custom SVG depth chart).
2. **Holder Distribution & Security Telemetry (`GET /api/v2/networks/solana/tokens/{mint}/info`):**
   - Reads `gt_score` (displayed explicitly as `GT Score (CoinGecko)`), `holders.distribution_percentage.top_10`, `developer_holding_percentage`, and `is_honeypot` to power **Check #5 (Holder Concentration & Honeypot Flag)** while distinguishing established protocol/exchange vaults from thin-pool concentration.
3. **Long-Tail Discovery Feed (`GET /api/v2/networks/solana/trending_pools?page=1&include=base_token`):**
   - Populates the clickable **Trending Solana long-tail pools** bar directly above the receipt with live prices, 24h changes, and pool reserves, attributing CoinGecko clearly in both the trending strip and receipt footer.
4. **Spot Price Cross-Check (`GET /api/v3/simple/token_price/solana`):**
   - Cross-checks USD spot price & 24h percentage change, with optional **in-memory-only** CoinGecko Demo or Analyst/Pro key support in the top-bar API Key modal (keys are never persisted to `localStorage`, `sessionStorage`, or git).
5. **Rate-Limit Resilience & Caching:**
   - Serializes GeckoTerminal calls with client-side pacing, `sessionStorage` 180s TTL caching, automatic backoff retry, and graceful partial telemetry fallback without throwing uncaught UI errors.

---

## How Solana is used

1. **Live Mainnet-Beta JSON-RPC Account & Authority Inspection (`src/services/solanaRpc.ts`):**
   - Queries `https://solana-rpc.publicnode.com` (`getAccountInfo` with `jsonParsed` encoding + `getSlot`) on every token lookup:
     - Detects **Classic SPL** (`TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA`) vs **Token-2022** (`TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb`) vs Wrapped SOL (`So11111111111111111111111111111111111111112`).
     - Verifies live `mintAuthority` (**Check #1 — Supply Inflation**) and `freezeAuthority` (**Check #2 — Wallet Lock**).
     - Parses Token-2022 `extensions[]` (**Check #3**): explicitly flags **`permanentDelegate`**, **`transferHook`**, **`mintCloseAuthority`**, and **`transferFeeConfig`** basis points (automatically folding active Token-2022 transfer tax into the round-trip swap exit cost!).
     - Stamps every receipt and exported `1200×675` PNG card with the live mainnet Solana slot (`Slot #...`, linked to Solscan).
2. **Read-Only Wallet Connect (`window.solana` / `window.solflare`):**
   - Lets Phantom and Solflare users connect in read-only mode (or paste any Solana wallet address) to verify their live SOL balance via `getBalance` with **zero transaction signatures requested**.
3. **Solana Actions / Blinks Specification (`public/actions.json` + `api/actions/inspect.ts`):**
   - Ships a compliant Solana Actions manifest mapping `/inspect/*` to `/api/actions/inspect` and provides an interactive `Inspect Solana Blink` preview drawer on every token receipt.
4. **Risk-Gated Jupiter Swap Guard:**
   - Clicking `Open on Jupiter` intercepts `HIGH RISK` or dangerous-flag tokens with an explicit confirmation modal summarizing why an authority/extension check failed before routing to `jup.ag/swap/SOL-<mint>`.

---

## Local Setup & Tests

```bash
git clone https://github.com/cocvn157/mintcheck-solana.git
cd mintcheck-solana
cp .env.example .env
npm install
npm test
npm run build
npm run preview
```

> **Note:** On Windows PowerShell, use `npm.cmd` / `npx.cmd`. No API keys are required for local development (all CoinGecko GeckoTerminal public endpoints and `solana-rpc.publicnode.com` work immediately out of the box). Never commit `.env` or real API keys.

### Environment Variables (`.env.example`)
- `COINGECKO_API_KEY=` *(optional; used only by serverless proxy `api/cg.ts` on Vercel)*
- `SOLANA_RPC_URL=https://solana-rpc.publicnode.com`

### Test Suite
`npm test` runs **32 Vitest unit tests** across `tests/inputParser.test.ts`, `tests/safetyVerdict.test.ts`, `tests/slippage.test.ts`, and `tests/parsers.test.ts` with `tsc -b` strict TypeScript checking.

---

## Attribution & License

- Market prices, pool reserves, GT scores, and holder distribution data provided by [CoinGecko](https://www.coingecko.com/en/api).
- Licensed under the [MIT License](LICENSE).
