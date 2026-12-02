import { useMemo, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  HelpCircle,
  Share2,
  Terminal,
} from "lucide-react";
import type { CheckStatus, InspectionReport } from "../types/mintcheck";
import { shortenAddress } from "../engine/inputParser";
import { simulateStandardGrid, simulateSwapSlippage, STANDARD_TRADE_SIZES_USD } from "../engine/slippage";
import { downloadReceiptPng } from "../engine/receiptCanvas";
import { SvgDepthChart } from "./SvgDepthChart";

interface ReceiptCardProps {
  report: InspectionReport;
  walletSolBalance: number | null;
  onOpenBlink: () => void;
  onOpenJupiterModal: () => void;
}

function StatusIcon({ status }: { status: CheckStatus }) {
  if (status === "clear") {
    return <CheckCircle2 size={16} strokeWidth={1.6} className="status-clear" />;
  }
  if (status === "caution") {
    return <AlertTriangle size={16} strokeWidth={1.6} className="status-caution" />;
  }
  if (status === "risk") {
    return <AlertCircle size={16} strokeWidth={1.6} className="status-risk" />;
  }
  return <HelpCircle size={16} strokeWidth={1.6} className="status-unknown" />;
}

function statusPillLabel(status: CheckStatus): string {
  if (status === "clear") return "Clear";
  if (status === "caution") return "Caution";
  if (status === "risk") return "Risk";
  return "Unknown";
}

function formatPriceUsd(price: number | null): string {
  if (price === null) return "—";
  if (price >= 1) return `$${price.toFixed(2)}`;
  if (price >= 0.01) return `$${price.toFixed(4)}`;
  return `$${price.toPrecision(4)}`;
}

function formatCompactUsd(value: number): string {
  if (value >= 1_000_000_000) return `$${(value / 1_000_000_000).toFixed(2)}B`;
  if (value >= 1_000_000) return `$${(value / 1_000_000).toFixed(2)}M`;
  if (value >= 1_000) return `$${(value / 1_000).toFixed(1)}K`;
  return `$${value.toFixed(0)}`;
}

export function ReceiptCard({
  report,
  walletSolBalance,
  onOpenBlink,
  onOpenJupiterModal,
}: ReceiptCardProps) {
  const [selectedTradeUsd, setSelectedTradeUsd] = useState<number>(250);
  const [customInput, setCustomInput] = useState<string>("");
  const [copiedMint, setCopiedMint] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  const customParsed = useMemo(() => {
    const num = Number(customInput);
    return Number.isFinite(num) && num > 0 ? num : undefined;
  }, [customInput]);

  const activeTradeUsd = customParsed ?? selectedTradeUsd;
  const topPoolReserve = report.market?.topPools[0]?.reserveUsd ?? 0;

  const activeSim = useMemo(
    () => simulateSwapSlippage(activeTradeUsd, topPoolReserve, report.onChain.transferFeeBps),
    [activeTradeUsd, topPoolReserve, report.onChain.transferFeeBps],
  );

  const chartRows = useMemo(
    () => simulateStandardGrid(topPoolReserve, report.onChain.transferFeeBps, customParsed),
    [topPoolReserve, report.onChain.transferFeeBps, customParsed],
  );

  const symbol =
    report.market?.symbol ||
    (report.onChain.isWrappedSol ? "SOL" : shortenAddress(report.mint, 4, 4));
  const name =
    report.market?.name ||
    (report.onChain.isWrappedSol ? "Wrapped SOL" : "Solana Token");

  const priceChange = report.market?.priceChange24hPct ?? null;
  const verdict = report.verdict;
  const verdictClass =
    verdict.verdict === "CLEAR"
      ? "verdict-clear"
      : verdict.verdict === "CAUTION"
        ? "verdict-caution"
        : "verdict-risk";

  const needsJupiterConfirmation =
    verdict.verdict === "HIGH RISK" ||
    (verdict.verdict === "CAUTION" && verdict.dangerousFlags.length > 0);

  const jupiterSwapUrl = `https://jup.ag/swap/SOL-${encodeURIComponent(report.mint)}`;

  const handleJupiterClick = () => {
    if (needsJupiterConfirmation) {
      onOpenJupiterModal();
    } else {
      window.open(jupiterSwapUrl, "_blank", "noopener,noreferrer");
    }
  };

  const handleCopyMint = () => {
    void navigator.clipboard.writeText(report.mint);
    setCopiedMint(true);
    setTimeout(() => setCopiedMint(false), 1600);
  };

  const handleCopyShareLink = () => {
    const shareUrl = `${window.location.origin}${window.location.pathname}?mint=${encodeURIComponent(report.mint)}`;
    void navigator.clipboard.writeText(shareUrl);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 1600);
  };

  return (
    <div className="receipt-layout">
      {/* Left 62% Column: Token Identity, Verdict, 6 Checks, Token-2022 Extensions */}
      <section className="receipt-column" aria-label="Token safety checks">
        <div className="token-header">
          <div className="token-identity">
            {report.market?.imageUrl ? (
              <img src={report.market.imageUrl} alt={symbol} className="token-avatar" />
            ) : (
              <div className="token-avatar">{symbol.slice(0, 3)}</div>
            )}
            <div>
              <div className="token-title-row">
                <h2 className="token-symbol">{symbol}</h2>
                <span className="token-name">{name}</span>
              </div>
              <div className="token-mint-row">
                <button type="button" className="mint-copy-btn mono" onClick={handleCopyMint}>
                  <span>{shortenAddress(report.mint, 6, 6)}</span>
                  {copiedMint ? (
                    <Check size={14} strokeWidth={1.6} />
                  ) : (
                    <Copy size={14} strokeWidth={1.6} />
                  )}
                </button>
                <span className="standard-chip">{report.onChain.tokenStandard}</span>
                {report.onChain.decimals !== null && (
                  <span className="standard-chip mono">{report.onChain.decimals} decimals</span>
                )}
              </div>
            </div>
          </div>

          <div className="token-price-block">
            <div className="token-price mono">{formatPriceUsd(report.market?.priceUsd ?? null)}</div>
            <div className="token-price-meta">
              {priceChange !== null && (
                <span className={`mono ${priceChange >= 0 ? "delta-up" : "delta-down"}`}>
                  {priceChange >= 0 ? "+" : ""}
                  {priceChange.toFixed(2)}% (24h)
                </span>
              )}
              <span className="gt-score-pill mono">
                GT Score (CoinGecko):{" "}
                {report.info?.gtScore !== null && report.info?.gtScore !== undefined
                  ? report.info.gtScore.toFixed(1)
                  : "N/A"}
              </span>
            </div>
          </div>
        </div>

        {report.partialErrors.length > 0 && (
          <div className="partial-warning">
            Partial telemetry notice: {report.partialErrors.join(" · ")}
          </div>
        )}

        {/* MintCheck Independent Verdict */}
        <div className={`verdict-banner ${verdictClass}`}>
          <div>
            <div className="verdict-label-row">
              <span className="verdict-attribution">{verdict.attribution}</span>
              <span className="verdict-badge">{verdict.verdict}</span>
            </div>
            <div className="verdict-headline">{verdict.headline}</div>
            <p className="verdict-summary">{verdict.summary}</p>
          </div>
          <div className="verdict-score-box">
            <div className="verdict-score mono">{verdict.score}</div>
            <div className="verdict-score-sub mono">/ 100</div>
          </div>
        </div>

        {/* 6 Plain-English Checks */}
        <div className="checks-section">
          <div className="section-bar">
            <h3 className="section-title">6-point consumer safety check</h3>
            <span className="mono" style={{ fontSize: 12, color: "var(--ink-muted)" }}>
              {report.onChain.supplyFormatted
                ? `Supply: ${report.onChain.supplyFormatted}`
                : "On-chain + market verified"}
            </span>
          </div>

          <div className="checks-list">
            {verdict.checks.map((check) => (
              <div key={check.id} className="check-row">
                <div className="check-icon">
                  <StatusIcon status={check.status} />
                </div>
                <div className="check-body">
                  <div className="check-title-line">
                    <span className="check-title">{check.title}</span>
                    <span className="source-stamp mono">{check.source}</span>
                  </div>
                  <p className="check-explanation">{check.explanation}</p>
                </div>
                <div className="check-right">
                  <span className={`check-status-pill pill-${check.status}`}>
                    {statusPillLabel(check.status)}
                  </span>
                  <span className="check-metric mono">{check.metric}</span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Token-2022 Extensions Breakdown (auto-shown for Token-2022) */}
        {report.onChain.tokenStandard === "Token-2022" && (
          <div className="extensions-panel">
            <div className="section-bar">
              <h3 className="section-title">Token-2022 extensions breakdown</h3>
              <span className="mono" style={{ fontSize: 12, color: "var(--ink-muted)" }}>
                {report.onChain.extensions.length} active
              </span>
            </div>

            {report.onChain.extensions.length === 0 ? (
              <p style={{ margin: 0, fontSize: 13, color: "var(--ink-secondary)" }}>
                Token-2022 mint account has no custom extensions parsed.
              </p>
            ) : (
              <div className="extensions-grid">
                {report.onChain.extensions.map((ext) => (
                  <div key={ext.name} className="ext-card">
                    <div className="ext-card-top">
                      <span className="ext-label">{ext.label}</span>
                      <span className={`check-status-pill pill-${ext.riskLevel}`}>
                        {statusPillLabel(ext.riskLevel)}
                      </span>
                    </div>
                    <p className="ext-summary">{ext.summary}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Receipt Footer with CoinGecko Attribution */}
        <footer className="receipt-footer">
          <a
            className="cg-attribution"
            href="https://www.coingecko.com/en/api"
            target="_blank"
            rel="noopener noreferrer"
          >
            <img src="./coingecko-mark.svg" alt="CoinGecko" className="cg-mark" />
            <span>Data provided by CoinGecko</span>
          </a>
          <span className="mono">
            MintCheck Independent Verdict · Slot{" "}
            {report.onChain.slot ? `#${report.onChain.slot.toLocaleString("en-US")}` : "Mainnet"}
          </span>
        </footer>
      </section>

      {/* Right 38% Column: Exit Simulator, SVG Chart, Top Pools, Actions */}
      <aside className="receipt-column" aria-label="Exit liquidity and swap simulator">
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <div className="section-bar">
            <h3 className="section-title">Swap-size exit simulator</h3>
            {walletSolBalance !== null && (
              <span className="mono" style={{ fontSize: 12, color: "var(--clear-ink)" }}>
                Wallet: {walletSolBalance.toFixed(3)} SOL
              </span>
            )}
          </div>

          <div className="simulator-controls">
            {STANDARD_TRADE_SIZES_USD.map((size) => {
              const isSelected = !customParsed && selectedTradeUsd === size;
              return (
                <button
                  key={size}
                  type="button"
                  className={`size-btn mono ${isSelected ? "size-btn-active" : ""}`}
                  onClick={() => {
                    setCustomInput("");
                    setSelectedTradeUsd(size);
                  }}
                >
                  ${size.toLocaleString("en-US")}
                </button>
              );
            })}
            <label className="custom-size-wrap" aria-label="Custom swap size in USD">
              <span style={{ color: "var(--ink-muted)", fontSize: 13, marginRight: 4 }}>$</span>
              <input
                type="number"
                min="1"
                step="any"
                placeholder="Custom"
                className="custom-size-input mono"
                value={customInput}
                onChange={(e) => setCustomInput(e.target.value)}
              />
            </label>
          </div>

          <div className="sim-summary-grid">
            <div className="sim-stat">
              <div className="sim-stat-label">Price impact</div>
              <div className="sim-stat-value mono">{activeSim.priceImpactPct.toFixed(2)}%</div>
            </div>
            <div className="sim-stat">
              <div className="sim-stat-label">Round-trip cost</div>
              <div
                className="sim-stat-value mono"
                style={{
                  color:
                    activeSim.severity === "risk"
                      ? "var(--risk-ink)"
                      : activeSim.severity === "caution"
                        ? "var(--caution-ink)"
                        : "var(--clear-ink)",
                }}
              >
                {activeSim.roundTripCostPct.toFixed(2)}%
              </div>
            </div>
            <div className="sim-stat">
              <div className="sim-stat-label">Est. exit loss</div>
              <div className="sim-stat-value mono">${activeSim.estimatedLossUsd.toFixed(2)}</div>
            </div>
          </div>

          {report.onChain.transferFeeBps > 0 && (
            <div style={{ fontSize: 12, color: "var(--caution-ink)" }}>
              Includes {(report.onChain.transferFeeBps / 100).toFixed(2)}% Token-2022 transfer fee
              each way plus 0.50% standard DEX LP fees.
            </div>
          )}
        </div>

        {/* Custom SVG Chart */}
        <SvgDepthChart
          rows={chartRows}
          selectedUsd={activeTradeUsd}
          buys24h={report.market?.totalBuys24h ?? 0}
          sells24h={report.market?.totalSells24h ?? 0}
        />

        {/* Top Solana DEX Pools */}
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <div className="section-bar">
            <h3 className="section-title">Top Solana DEX pools</h3>
            <span className="mono" style={{ fontSize: 12, color: "var(--ink-muted)" }}>
              {report.market?.topPools.length ?? 0} pools
            </span>
          </div>

          {!report.market || report.market.topPools.length === 0 ? (
            <div
              style={{
                padding: 12,
                borderRadius: "var(--radius-control)",
                border: "1px solid var(--border-hairline)",
                background: "var(--bg-subtle)",
                fontSize: 13,
                color: "var(--ink-secondary)",
              }}
            >
              No active DEX pools indexed on GeckoTerminal for this mint.
            </div>
          ) : (
            <div className="pools-table-wrap">
              <table className="pools-table">
                <thead>
                  <tr>
                    <th>DEX / Pair</th>
                    <th className="num">Reserve</th>
                    <th className="num">24h vol</th>
                    <th className="num">Age</th>
                  </tr>
                </thead>
                <tbody>
                  {report.market.topPools.slice(0, 5).map((pool) => (
                    <tr key={pool.address}>
                      <td>
                        <div style={{ fontWeight: 500 }}>{pool.dexName}</div>
                        <div style={{ fontSize: 12, color: "var(--ink-muted)" }}>{pool.name}</div>
                      </td>
                      <td className="num mono">{formatCompactUsd(pool.reserveUsd)}</td>
                      <td className="num mono">{formatCompactUsd(pool.volume24hUsd)}</td>
                      <td className="num mono">
                        {pool.ageDays !== null ? `${pool.ageDays}d` : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Actions */}
        <div className="actions-grid">
          <button
            type="button"
            className="btn-action"
            onClick={() => downloadReceiptPng(report)}
          >
            <Download size={16} strokeWidth={1.6} />
            Download Receipt PNG
          </button>

          <button type="button" className="btn-action" onClick={handleCopyShareLink}>
            {copiedLink ? (
              <Check size={16} strokeWidth={1.6} />
            ) : (
              <Share2 size={16} strokeWidth={1.6} />
            )}
            {copiedLink ? "Link Copied" : "Copy Share Link"}
          </button>

          <button type="button" className="btn-action" onClick={onOpenBlink}>
            <Terminal size={16} strokeWidth={1.6} />
            Inspect Solana Blink
          </button>

          <button
            type="button"
            className={`btn-action ${needsJupiterConfirmation ? "btn-jupiter-warn" : "btn-jupiter"}`}
            onClick={handleJupiterClick}
          >
            <ExternalLink size={16} strokeWidth={1.6} />
            Open on Jupiter
          </button>
        </div>
      </aside>
    </div>
  );
}
