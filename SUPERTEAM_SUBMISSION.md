# Superteam Earn Submission Kit — `MintCheck` (Consumer Apps Track)

- **Listing URL:** https://superteam.fun/earn/listing/long-tail-consumer-apps-with-coingecko-data
- **Deadline:** `2026-12-15 23:59:59 UTC` (`2026-12-16 06:59:59 UTC+7`)
- **Bonus Action (Optional Free Analyst Key):** Claim complimentary Analyst API key via https://tally.so/r/4arjxO by `2026-12-12 23:59 UTC`.

---

## Quick 60-Second Prep Before Submitting on Superteam Earn

1. **Upload Demo Video (`<= 3 min` link required by Superteam Earn):**
   - Superteam Earn asks for a **YouTube, Loom, or X** video link viewable by anyone with the link.
   - Local HD file ready to drag-and-drop: `C:\Users\NITRO\.gemini\antigravity\scratch\mintcheck-solana\demo\mintcheck-demo.mp4` (`1280×720`, `64.8s`, `2.79 MB`).
   - Direct CDN backup link (verified `HTTP 200`): `https://cdn.jsdelivr.net/gh/cocvn157/mintcheck-solana@4700f0a4aee4a4d270ffbc2a2885768815f02833/mintcheck-demo.mp4`
   - Upload `mintcheck-demo.mp4` to Loom (unlisted/public) or YouTube (Unlisted) or post on X, then paste that URL into Field #2 below.

---

## Copy-Paste Form Answers (All 7 Superteam Earn Fields)

### 1. Public GitHub repository
`https://github.com/cocvn157/mintcheck-solana`

*(Live App URL to include in pitch/description as well: `https://cocvn157.github.io/mintcheck-solana/`)*

### 2. Demo video, up to 3 minutes (YouTube, Loom, or X)
`<PASTE YOUR LOOM / YOUTUBE UNLISTED / X VIDEO LINK UPLOADED FROM demo/mintcheck-demo.mp4>`

### 3. Project name and one-line pitch
`MintCheck — Plain-English Solana token safety receipt and exit slippage simulator combining live Solana RPC authority checks with CoinGecko DEX pool telemetry before every swap.`

### 4. What role does Coingecko API play in your project?
```text
CoinGecko powers MintCheck's entire market safety, exit liquidity, and long-tail discovery layer:
1. GET /api/v2/networks/solana/tokens/{mint}?include=top_pools provides real-time USD prices, FDV, top Solana DEX pool reserves (Orca, Raydium, Meteora, PumpSwap), pool age, and 24-hour buy/sell transaction counts. We use this to evaluate exit liquidity depth, detect one-sided sell-restricted flow, build the top DEX pools breakdown, and compute our constant-product (x * y = k) round-trip slippage curve across $50–$5,000 consumer trade sizes.
2. GET /api/v2/networks/solana/tokens/{mint}/info supplies GT Score (displayed explicitly as GT Score (CoinGecko)), top-10 holder concentration, developer holding percentage, and honeypot flags—separated cleanly from our own MintCheck Independent Verdict.
3. GET /api/v2/networks/solana/trending_pools?page=1&include=base_token populates our live Trending Solana Long-Tail Pools bar with prominent "Data provided by CoinGecko" attribution and brand logo links.
4. GET /api/v3/simple/token_price/solana cross-checks spot USD price and 24h change, alongside an optional server proxy (api/cg.ts) and in-memory-only Demo/Analyst API key mode.
```

### 5. How does your project use Solana?
```text
MintCheck uses live Solana Mainnet-Beta JSON-RPC (solana-rpc.publicnode.com) and Solana Actions/Blinks for every inspection:
1. Live getAccountInfo (jsonParsed) + getSlot directly verify whether a mint uses Classic SPL Token, Wrapped SOL, or Token-2022, check active Mint Authority (supply inflation risk) and Freeze Authority (wallet lock risk), and decode every active Token-2022 extension (including Permanent Delegate, Transfer Hook, Mint Close Authority, and Transfer Fee basis points—automatically added into our round-trip swap exit cost).
2. Read-only Phantom / Solflare wallet connection (window.solana / window.solflare) checks the user's live SOL balance via getBalance with zero signatures required.
3. Ships a compliant Solana Actions / Blinks manifest (public/actions.json + api/actions/inspect.ts) with an interactive Blink Inspector drawer, plus a risk-gated Jupiter swap flow that warns users before routing into HIGH RISK mints.
Live deployed app: https://cocvn157.github.io/mintcheck-solana/
```

### 6. Team members' X handles
`@cocvn157` *(update if using another active X handle)*

### 7. Any feedback on building with Coingecko API?
```text
GeckoTerminal's `/networks/solana/tokens/{mint}?include=top_pools` and `/info` endpoints paired smoothly with Solana JSON-RPC for instant consumer safety checks without requiring backend setup. Having `mint_authority`, `freeze_authority`, and `holders.distribution_percentage` available alongside live DEX pool reserves significantly reduced client round-trips. Exposing CORS headers cleanly on 429 rate-limit responses and allowing optional batching of `/tokens/{mint}` + `/info` in a single request would make high-frequency consumer web apps even smoother.
```
