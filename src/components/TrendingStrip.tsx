import type { TrendingSolanaToken } from "../types/mintcheck";

interface TrendingStripProps {
  tokens: TrendingSolanaToken[];
  activeMint: string;
  loading: boolean;
  error: string | null;
  onSelectMint: (mint: string) => void;
}

function formatCompactPrice(price: number | null): string {
  if (price === null) return "—";
  if (price >= 1) return `$${price.toFixed(2)}`;
  if (price >= 0.01) return `$${price.toFixed(4)}`;
  return `$${price.toPrecision(3)}`;
}

function formatCompactReserve(reserve: number): string {
  if (reserve >= 1_000_000) return `$${(reserve / 1_000_000).toFixed(1)}M`;
  if (reserve >= 1_000) return `$${(reserve / 1_000).toFixed(0)}K`;
  return `$${reserve.toFixed(0)}`;
}

export function TrendingStrip({
  tokens,
  activeMint,
  loading,
  error,
  onSelectMint,
}: TrendingStripProps) {
  return (
    <section className="trending-section" aria-label="Trending Solana tokens">
      <div className="section-bar">
        <h2 className="section-title">Trending Solana long-tail pools</h2>
        <a
          className="cg-attribution"
          href="https://www.coingecko.com/en/api"
          target="_blank"
          rel="noopener noreferrer"
        >
          <img src="./coingecko-mark.svg" alt="CoinGecko" className="cg-mark" />
          <span>Data provided by CoinGecko</span>
        </a>
      </div>

      {loading ? (
        <div style={{ fontSize: 13, color: "var(--ink-muted)" }}>
          Loading live Solana trending pools from CoinGecko
        </div>
      ) : error ? (
        <div style={{ fontSize: 13, color: "var(--caution-ink)" }}>
          Trending feed temporarily unavailable ({error}). Direct mint search remains active.
        </div>
      ) : (
        <div className="trending-grid">
          {tokens.slice(0, 6).map((token) => {
            const active = token.mint === activeMint;
            const change = token.priceChange24hPct;
            const changeClass =
              change === null ? "" : change >= 0 ? "delta-up" : "delta-down";
            return (
              <button
                key={token.mint}
                type="button"
                className={`trending-tile ${active ? "trending-tile-active" : ""}`}
                onClick={() => onSelectMint(token.mint)}
              >
                <div className="trending-top">
                  <span className="trending-symbol">{token.symbol}</span>
                  <span className={`trending-change mono ${changeClass}`}>
                    {change !== null ? `${change >= 0 ? "+" : ""}${change.toFixed(1)}%` : "—"}
                  </span>
                </div>
                <div className="trending-meta">
                  <span className="mono">{formatCompactPrice(token.priceUsd)}</span>
                  <span className="mono">Liq {formatCompactReserve(token.reserveUsd)}</span>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}
