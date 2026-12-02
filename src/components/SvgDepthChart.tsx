import type { SlippageSimulationRow } from "../types/mintcheck";

interface SvgDepthChartProps {
  rows: SlippageSimulationRow[];
  selectedUsd: number;
  buys24h: number;
  sells24h: number;
}

export function SvgDepthChart({
  rows,
  selectedUsd,
  buys24h,
  sells24h,
}: SvgDepthChartProps) {
  const width = 400;
  const height = 164;
  const padLeft = 40;
  const padRight = 16;
  const padTop = 16;
  const padBottom = 30;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const maxCost = Math.max(2, ...rows.map((r) => r.roundTripCostPct));
  const yCeiling = Math.min(100, Math.ceil(maxCost * 1.15));

  const barWidth = Math.min(44, Math.floor(plotW / Math.max(1, rows.length) - 14));
  const stepX = plotW / Math.max(1, rows.length);

  const totalTx = buys24h + sells24h;
  const buyPct = totalTx > 0 ? (buys24h / totalTx) * 100 : 50;
  const sellPct = totalTx > 0 ? 100 - buyPct : 50;

  return (
    <div className="chart-card">
      <div className="section-bar">
        <span className="section-title">Exit cost curve & 24h order flow</span>
        <span className="mono" style={{ fontSize: 12, color: "var(--ink-muted)" }}>
          x · y = k
        </span>
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        width="100%"
        height="156"
        role="img"
        aria-label="Simulated round-trip exit cost by trade size"
      >
        {/* Horizontal muted grid lines */}
        {[0, 0.5, 1].map((ratio) => {
          const y = padTop + plotH * (1 - ratio);
          const tickVal = (yCeiling * ratio).toFixed(yCeiling >= 10 ? 0 : 1);
          return (
            <g key={ratio}>
              <line
                x1={padLeft}
                y1={y}
                x2={width - padRight}
                y2={y}
                stroke="#E5E3DC"
                strokeWidth="1"
              />
              <text
                x={padLeft - 6}
                y={y + 4}
                textAnchor="end"
                fontSize="10"
                fontFamily="JetBrains Mono, monospace"
                fill="#7A828C"
              >
                {tickVal}%
              </text>
            </g>
          );
        })}

        {/* Bars per trade size */}
        {rows.map((row, idx) => {
          const barH = Math.max(3, (Math.min(row.roundTripCostPct, yCeiling) / yCeiling) * plotH);
          const x = padLeft + idx * stepX + (stepX - barWidth) / 2;
          const y = padTop + plotH - barH;
          const isSelected = row.tradeUsd === selectedUsd;

          let fill = "#D4D1C7";
          if (isSelected) {
            fill =
              row.severity === "risk"
                ? "#B91C1C"
                : row.severity === "caution"
                  ? "#A8550A"
                  : "#0E7A57";
          } else if (row.severity === "risk") {
            fill = "#EAB8B8";
          } else if (row.severity === "caution") {
            fill = "#ECCAA0";
          }

          const sizeLabel =
            row.tradeUsd >= 1000
              ? `$${(row.tradeUsd / 1000).toFixed(row.tradeUsd % 1000 === 0 ? 0 : 1)}k`
              : `$${row.tradeUsd}`;

          return (
            <g key={row.tradeUsd}>
              <rect x={x} y={y} width={barWidth} height={barH} rx="4" fill={fill} />
              <text
                x={x + barWidth / 2}
                y={y - 4}
                textAnchor="middle"
                fontSize="10"
                fontFamily="JetBrains Mono, monospace"
                fill={isSelected ? "#121417" : "#535A63"}
                fontWeight={isSelected ? "600" : "400"}
              >
                {row.roundTripCostPct.toFixed(1)}%
              </text>
              <text
                x={x + barWidth / 2}
                y={height - 8}
                textAnchor="middle"
                fontSize="10"
                fontFamily="JetBrains Mono, monospace"
                fill={isSelected ? "#121417" : "#7A828C"}
                fontWeight={isSelected ? "600" : "400"}
              >
                {sizeLabel}
              </text>
            </g>
          );
        })}
      </svg>

      {/* Buy / Sell pressure comparison bar */}
      <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            fontSize: 12,
            color: "var(--ink-secondary)",
          }}
        >
          <span className="tabular">
            24h buys:{" "}
            <strong className="mono" style={{ fontWeight: 500, color: "var(--clear-ink)" }}>
              {buys24h.toLocaleString("en-US")} ({buyPct.toFixed(0)}%)
            </strong>
          </span>
          <span className="tabular">
            24h sells:{" "}
            <strong className="mono" style={{ fontWeight: 500, color: "var(--risk-ink)" }}>
              {sells24h.toLocaleString("en-US")} ({sellPct.toFixed(0)}%)
            </strong>
          </span>
        </div>
        <div
          style={{
            height: 6,
            borderRadius: 4,
            background: "var(--risk-border)",
            overflow: "hidden",
            display: "flex",
          }}
        >
          <div
            style={{
              width: `${buyPct}%`,
              background: "var(--clear-ink)",
              height: "100%",
            }}
          />
        </div>
      </div>
    </div>
  );
}
