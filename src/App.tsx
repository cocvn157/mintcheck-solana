import { FormEvent, useCallback, useEffect, useState } from "react";
import { KeyRound, Search, ShieldCheck, Wallet } from "lucide-react";
import type { ApiKeyConfig, InspectionReport, TrendingSolanaToken } from "./types/mintcheck";
import { POPULAR_SOLANA_TOKENS, resolveMintInput, shortenAddress } from "./engine/inputParser";
import { computeSafetyVerdict } from "./engine/safetyVerdict";
import {
  fetchGeckoTokenInfo,
  fetchGeckoTokenWithPools,
  fetchSimpleTokenPrice,
  fetchTrendingSolanaTokens,
} from "./services/coingecko";
import { fetchSolanaMintOnChain } from "./services/solanaRpc";
import { TrendingStrip } from "./components/TrendingStrip";
import { ReceiptCard } from "./components/ReceiptCard";
import {
  ApiKeyModal,
  BlinkDrawerModal,
  JupiterWarningModal,
  WalletModal,
} from "./components/Modals";

const DEFAULT_MINT = POPULAR_SOLANA_TOKENS.JUP.mint;

const EXAMPLE_SHORTCUTS = [
  { key: "JUP", label: "JUP", tag: "Clear", mint: POPULAR_SOLANA_TOKENS.JUP.mint },
  { key: "PYUSD", label: "PYUSD", tag: "Token-2022", mint: POPULAR_SOLANA_TOKENS.PYUSD.mint },
  { key: "BONK", label: "BONK", tag: "SPL", mint: POPULAR_SOLANA_TOKENS.BONK.mint },
];

function getInitialMintFromUrl(): string {
  if (typeof window === "undefined") return DEFAULT_MINT;
  const params = new URLSearchParams(window.location.search);
  const raw = params.get("mint");
  if (!raw) return DEFAULT_MINT;
  const resolved = resolveMintInput(raw);
  return resolved.ok && resolved.mint ? resolved.mint : DEFAULT_MINT;
}

export function App() {
  const [queryInput, setQueryInput] = useState<string>(() => getInitialMintFromUrl());
  const [activeMint, setActiveMint] = useState<string>(() => getInitialMintFromUrl());
  const [inputError, setInputError] = useState<string | null>(null);

  const [report, setReport] = useState<InspectionReport | null>(null);
  const [inspectLoading, setInspectLoading] = useState<boolean>(true);
  const [inspectError, setInspectError] = useState<string | null>(null);

  const [trending, setTrending] = useState<TrendingSolanaToken[]>([]);
  const [trendingLoading, setTrendingLoading] = useState<boolean>(true);
  const [trendingError, setTrendingError] = useState<string | null>(null);

  const [apiKeyConfig, setApiKeyConfig] = useState<ApiKeyConfig | null>(null);
  const [apiKeyModalOpen, setApiKeyModalOpen] = useState(false);

  const [walletAddress, setWalletAddress] = useState<string | null>(null);
  const [walletSolBalance, setWalletSolBalance] = useState<number | null>(null);
  const [walletModalOpen, setWalletModalOpen] = useState(false);

  const [blinkModalOpen, setBlinkModalOpen] = useState(false);
  const [jupiterModalOpen, setJupiterModalOpen] = useState(false);

  // Sync URL query param ?mint=...
  const syncUrlMint = useCallback((mint: string) => {
    if (typeof window === "undefined") return;
    const url = new URL(window.location.href);
    url.searchParams.set("mint", mint);
    window.history.replaceState({}, "", url.toString());
  }, []);

  // Load Trending Solana Tokens once
  useEffect(() => {
    let cancelled = false;
    setTrendingLoading(true);
    fetchTrendingSolanaTokens()
      .then((list) => {
        if (!cancelled) {
          setTrending(list);
          setTrendingError(null);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setTrendingError(err instanceof Error ? err.message : "Failed to load trending pools");
        }
      })
      .finally(() => {
        if (!cancelled) setTrendingLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Inspect selected mint
  const runInspection = useCallback(
    async (mint: string, resolvedViaLabel = "mint") => {
      setInspectLoading(true);
      setInspectError(null);
      setActiveMint(mint);
      setQueryInput(mint);
      syncUrlMint(mint);

      const partialErrors: string[] = [];
      const trendingHint = trending.find((t) => t.mint === mint) ?? null;

      const [onChainRes, tokenPoolsRes, tokenInfoRes, simplePriceRes] = await Promise.allSettled([
        fetchSolanaMintOnChain(mint),
        fetchGeckoTokenWithPools(mint),
        fetchGeckoTokenInfo(mint),
        fetchSimpleTokenPrice(mint, apiKeyConfig),
      ]);

      if (onChainRes.status === "rejected" && tokenPoolsRes.status === "rejected") {
        setInspectError(
          "Both Solana RPC and CoinGecko token lookups failed. Check your connection and retry.",
        );
        setInspectLoading(false);
        return;
      }

      const onChain =
        onChainRes.status === "fulfilled"
          ? onChainRes.value
          : {
              mint,
              exists: true,
              isWrappedSol: mint === POPULAR_SOLANA_TOKENS.SOL.mint,
              programId: null,
              tokenStandard: "Unknown" as const,
              mintAuthority: null,
              freezeAuthority: null,
              decimals: null,
              supplyRaw: null,
              supplyFormatted: null,
              isInitialized: false,
              extensions: [],
              transferFeeBps: 0,
              hasPermanentDelegate: false,
              hasTransferHook: false,
              hasMintCloseAuthority: false,
              slot: null,
              fetchedAt: Date.now(),
              error: onChainRes.reason instanceof Error ? onChainRes.reason.message : "RPC unavailable",
            };

      if (onChainRes.status === "rejected") {
        partialErrors.push("Solana RPC unavailable — authority fields incomplete");
      }

      const market =
        tokenPoolsRes.status === "fulfilled"
          ? tokenPoolsRes.value
          : trendingHint
            ? {
                mint,
                name: trendingHint.name,
                symbol: trendingHint.symbol,
                imageUrl: trendingHint.imageUrl,
                priceUsd: trendingHint.priceUsd,
                priceChange24hPct: trendingHint.priceChange24hPct,
                fdvUsd: null,
                marketCapUsd: null,
                totalReserveUsd: trendingHint.reserveUsd,
                volume24hUsd: trendingHint.volume24hUsd,
                topPools: [
                  {
                    address: "",
                    name: trendingHint.poolName,
                    dexId: trendingHint.dexName.toLowerCase(),
                    dexName: trendingHint.dexName,
                    baseTokenSymbol: trendingHint.symbol,
                    quoteTokenSymbol: "SOL",
                    baseTokenPriceUsd: trendingHint.priceUsd,
                    reserveUsd: trendingHint.reserveUsd,
                    volume24hUsd: trendingHint.volume24hUsd,
                    priceChange24hPct: trendingHint.priceChange24hPct,
                    buys24h: 0,
                    sells24h: 0,
                    poolCreatedAt: null,
                    ageDays: null,
                  },
                ],
                oldestPoolCreatedAt: null,
                oldestPoolAgeDays: null,
                totalBuys24h: 0,
                totalSells24h: 0,
                coingeckoCoinId: null,
              }
            : null;
      if (tokenPoolsRes.status === "rejected" && !trendingHint) {
        partialErrors.push("GeckoTerminal /tokens unavailable — pool depth incomplete");
      }

      const info = tokenInfoRes.status === "fulfilled" ? tokenInfoRes.value : null;

      if (market && simplePriceRes.status === "fulfilled") {
        const sp = simplePriceRes.value;
        if (market.priceUsd === null && sp.usd !== null) {
          market.priceUsd = sp.usd;
        }
        if (market.priceChange24hPct === null && sp.usd24hChange !== null) {
          market.priceChange24hPct = sp.usd24hChange;
        }
      }

      const verdict = computeSafetyVerdict(onChain, market, info);

      setReport({
        mint,
        inputDisplay: mint,
        resolvedVia: resolvedViaLabel,
        onChain,
        market,
        info,
        recentTrades: [],
        verdict,
        partialErrors,
        inspectedAt: Date.now(),
      });
      setInspectLoading(false);
    },
    [apiKeyConfig, syncUrlMint, trending],
  );

  useEffect(() => {
    void runInspection(activeMint, "initial");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSearchSubmit = (e: FormEvent) => {
    e.preventDefault();
    const resolved = resolveMintInput(queryInput);
    if (!resolved.ok || !resolved.mint) {
      setInputError(resolved.error ?? "Invalid Solana mint input");
      return;
    }
    setInputError(null);
    void runInspection(resolved.mint, resolved.resolvedVia);
  };

  const handleSelectMint = (mint: string) => {
    setInputError(null);
    void runInspection(mint, "shortcut");
  };

  const liveSlot = report?.onChain.slot ?? null;

  return (
    <div className="app-shell">
      {/* Quiet Top Bar */}
      <header className="topbar">
        <div className="topbar-inner">
          <div className="brand-group">
            <div className="brand-mark">
              <svg
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                aria-hidden="true"
              >
                <rect x="2" y="2" width="20" height="20" rx="5" fill="#121417" />
                <path
                  d="M7.5 12.2L10.6 15.3L16.8 8.8"
                  stroke="#EDF8F4"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
              <span>MintCheck</span>
            </div>
            <span className="brand-subtitle">Solana Token Safety Receipt</span>
          </div>

          <div className="topbar-actions">
            {liveSlot !== null && (
              <a
                className="meta-pill mono"
                href={`https://solscan.io/slot/${liveSlot}`}
                target="_blank"
                rel="noopener noreferrer"
                title="View Solana mainnet slot on Solscan"
              >
                <span className="status-dot" />
                <span>Slot #{liveSlot.toLocaleString("en-US")}</span>
              </a>
            )}

            <button
              type="button"
              className="btn-secondary"
              onClick={() => setApiKeyModalOpen(true)}
            >
              <KeyRound size={16} strokeWidth={1.6} />
              <span>{apiKeyConfig ? `CG ${apiKeyConfig.tier.toUpperCase()} active` : "API Key"}</span>
            </button>

            <button
              type="button"
              className="btn-secondary"
              onClick={() => setWalletModalOpen(true)}
            >
              <Wallet size={16} strokeWidth={1.6} />
              <span>
                {walletAddress
                  ? `${shortenAddress(walletAddress, 4, 4)}${
                      walletSolBalance !== null ? ` · ${walletSolBalance.toFixed(2)} SOL` : ""
                    }`
                  : "Connect Wallet"}
              </span>
            </button>
          </div>
        </div>
      </header>

      <main className="main-container">
        {/* Compact Hero + Omnibox */}
        <section className="hero-panel" aria-label="Token inspector search">
          <div className="hero-header">
            <div>
              <h1 className="hero-title">Verify any Solana token before you swap</h1>
              <p className="hero-lead">
                Live Solana RPC authority checks paired with CoinGecko DEX pool depth and round-trip exit simulation
              </p>
            </div>
            <div
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 6,
                fontSize: 12,
                color: "var(--ink-muted)",
              }}
            >
              <ShieldCheck size={16} strokeWidth={1.6} />
              <span>Read-only inspection · 0 signatures</span>
            </div>
          </div>

          <form className="omnibox-form" onSubmit={handleSearchSubmit}>
            <div className="omnibox-input-wrap">
              <Search size={16} strokeWidth={1.6} color="#7A828C" />
              <input
                type="text"
                className="omnibox-input mono"
                placeholder="Paste mint address, symbol (JUP, PYUSD, BONK), or Jupiter / Birdeye / DexScreener / Pump.fun URL"
                value={queryInput}
                onChange={(e) => setQueryInput(e.target.value)}
                aria-label="Solana token mint, symbol, or URL"
              />
            </div>
            <button type="submit" className="btn-primary" disabled={inspectLoading}>
              {inspectLoading ? "Checking" : "Inspect Token"}
            </button>
          </form>

          {inputError && <div className="input-error">{inputError}</div>}

          <div className="example-row">
            <div className="example-pills">
              <span className="example-label">Quick examples:</span>
              {EXAMPLE_SHORTCUTS.map((item) => {
                const isActive = activeMint === item.mint;
                return (
                  <button
                    key={item.key}
                    type="button"
                    className={`example-pill ${isActive ? "example-pill-active" : ""}`}
                    onClick={() => handleSelectMint(item.mint)}
                  >
                    <span style={{ fontWeight: 500 }}>{item.label}</span>
                    <span className="example-tag">{item.tag}</span>
                  </button>
                );
              })}
            </div>
            <span className="mono" style={{ fontSize: 12, color: "var(--ink-muted)" }}>
              Supports SPL & Token-2022
            </span>
          </div>
        </section>

        {/* Live CoinGecko Trending Long-Tail Solana Strip */}
        <TrendingStrip
          tokens={trending}
          activeMint={activeMint}
          loading={trendingLoading}
          error={trendingError}
          onSelectMint={handleSelectMint}
        />

        {/* Receipt Body */}
        {inspectLoading && !report ? (
          <div className="loading-panel">
            Fetching live Solana RPC mint state and CoinGecko DEX pool telemetry
          </div>
        ) : inspectError ? (
          <div className="input-error">{inspectError}</div>
        ) : report ? (
          <ReceiptCard
            report={report}
            walletSolBalance={walletSolBalance}
            onOpenBlink={() => setBlinkModalOpen(true)}
            onOpenJupiterModal={() => setJupiterModalOpen(true)}
          />
        ) : null}
      </main>

      {/* Modals */}
      <ApiKeyModal
        open={apiKeyModalOpen}
        current={apiKeyConfig}
        onClose={() => setApiKeyModalOpen(false)}
        onSave={(cfg) => setApiKeyConfig(cfg)}
      />

      <WalletModal
        open={walletModalOpen}
        walletAddress={walletAddress}
        walletSolBalance={walletSolBalance}
        onClose={() => setWalletModalOpen(false)}
        onConnectResult={(addr, bal) => {
          setWalletAddress(addr);
          setWalletSolBalance(bal);
        }}
        onDisconnect={() => {
          setWalletAddress(null);
          setWalletSolBalance(null);
        }}
      />

      {report && (
        <>
          <BlinkDrawerModal
            open={blinkModalOpen}
            mint={report.mint}
            symbol={report.market?.symbol || "SPL"}
            onClose={() => setBlinkModalOpen(false)}
          />

          <JupiterWarningModal
            open={jupiterModalOpen}
            symbol={report.market?.symbol || shortenAddress(report.mint, 4, 4)}
            mint={report.mint}
            verdict={report.verdict}
            onClose={() => setJupiterModalOpen(false)}
            onConfirmOpen={() => {
              setJupiterModalOpen(false);
              window.open(
                `https://jup.ag/swap/SOL-${encodeURIComponent(report.mint)}`,
                "_blank",
                "noopener,noreferrer",
              );
            }}
          />
        </>
      )}
    </div>
  );
}

export default App;
