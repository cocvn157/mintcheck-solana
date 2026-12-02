import type { CheckStatus, InspectionReport } from "../types/mintcheck";
import { simulateSwapSlippage } from "./slippage";
import { shortenAddress } from "./inputParser";

function statusColors(status: CheckStatus): { bg: string; text: string; label: string } {
  if (status === "clear") return { bg: "#EDF8F4", text: "#0E7A57", label: "Clear" };
  if (status === "caution") return { bg: "#FEF6EC", text: "#A8550A", label: "Caution" };
  if (status === "risk") return { bg: "#FEF2F2", text: "#B91C1C", label: "Risk" };
  return { bg: "#F1F0EB", text: "#535A63", label: "Unknown" };
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

export function renderReceiptToCanvas(
  canvas: HTMLCanvasElement,
  report: InspectionReport,
): void {
  const W = 1200;
  const H = 675;
  canvas.width = W;
  canvas.height = H;

  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  // Background paper
  ctx.fillStyle = "#F7F6F2";
  ctx.fillRect(0, 0, W, H);

  // Main receipt card
  drawRoundedRect(ctx, 36, 32, W - 72, H - 64, 16);
  ctx.fillStyle = "#FFFFFF";
  ctx.fill();
  ctx.strokeStyle = "#E5E3DC";
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Header brand + meta
  ctx.fillStyle = "#121417";
  ctx.font = "600 22px 'Instrument Sans', system-ui, sans-serif";
  ctx.fillText("MintCheck", 72, 78);

  ctx.fillStyle = "#535A63";
  ctx.font = "400 15px 'Instrument Sans', system-ui, sans-serif";
  ctx.fillText("Solana Token Safety Receipt", 190, 77);

  ctx.fillStyle = "#7A828C";
  ctx.font = "500 14px 'JetBrains Mono', monospace";
  const slotText = report.onChain.slot
    ? `Solana Slot #${report.onChain.slot.toLocaleString("en-US")}`
    : "Solana Mainnet";
  ctx.textAlign = "right";
  ctx.fillText(slotText, W - 72, 77);
  ctx.textAlign = "left";

  // Divider
  ctx.strokeStyle = "#E5E3DC";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(72, 100);
  ctx.lineTo(W - 72, 100);
  ctx.stroke();

  // Token Identity
  const symbol = report.market?.symbol || (report.onChain.isWrappedSol ? "SOL" : "SPL");
  const name = report.market?.name || (report.onChain.isWrappedSol ? "Wrapped SOL" : shortenAddress(report.mint, 6, 6));
  ctx.fillStyle = "#121417";
  ctx.font = "600 32px 'Instrument Sans', system-ui, sans-serif";
  ctx.fillText(`${symbol}  ${name}`, 72, 148);

  ctx.fillStyle = "#535A63";
  ctx.font = "400 14px 'JetBrains Mono', monospace";
  ctx.fillText(report.mint, 72, 174);

  // Price & Standard on right
  ctx.textAlign = "right";
  if (report.market?.priceUsd !== null && report.market?.priceUsd !== undefined) {
    const p = report.market.priceUsd;
    const priceFmt = p >= 1 ? `$${p.toFixed(2)}` : p >= 0.01 ? `$${p.toFixed(4)}` : `$${p.toPrecision(4)}`;
    ctx.fillStyle = "#121417";
    ctx.font = "600 28px 'JetBrains Mono', monospace";
    ctx.fillText(priceFmt, W - 72, 148);
  }
  ctx.fillStyle = "#535A63";
  ctx.font = "500 14px 'Instrument Sans', system-ui, sans-serif";
  ctx.fillText(`${report.onChain.tokenStandard}  ·  Decimals: ${report.onChain.decimals ?? "—"}`, W - 72, 174);
  ctx.textAlign = "left";

  // Verdict Banner
  const v = report.verdict;
  const vStyle =
    v.verdict === "CLEAR"
      ? { bg: "#EDF8F4", border: "#B7E4D3", text: "#0E7A57" }
      : v.verdict === "CAUTION"
        ? { bg: "#FEF6EC", border: "#F4D3A7", text: "#A8550A" }
        : { bg: "#FEF2F2", border: "#F5C2C2", text: "#B91C1C" };

  drawRoundedRect(ctx, 72, 196, W - 144, 72, 12);
  ctx.fillStyle = vStyle.bg;
  ctx.fill();
  ctx.strokeStyle = vStyle.border;
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.fillStyle = vStyle.text;
  ctx.font = "600 20px 'Instrument Sans', system-ui, sans-serif";
  ctx.fillText(`${v.attribution}: ${v.verdict}`, 96, 228);

  ctx.fillStyle = "#121417";
  ctx.font = "400 15px 'Instrument Sans', system-ui, sans-serif";
  ctx.fillText(v.headline.slice(0, 88), 96, 253);

  ctx.textAlign = "right";
  ctx.fillStyle = vStyle.text;
  ctx.font = "600 24px 'JetBrains Mono', monospace";
  ctx.fillText(`${v.score}/100`, W - 96, 239);
  ctx.textAlign = "left";

  // 6 Checks Grid (left 660px)
  let rowY = 294;
  for (const check of v.checks) {
    const sc = statusColors(check.status);
    drawRoundedRect(ctx, 72, rowY, 660, 44, 8);
    ctx.fillStyle = "#FAF9F6";
    ctx.fill();
    ctx.strokeStyle = "#E5E3DC";
    ctx.lineWidth = 1;
    ctx.stroke();

    // Status pill
    drawRoundedRect(ctx, 84, rowY + 10, 68, 24, 6);
    ctx.fillStyle = sc.bg;
    ctx.fill();
    ctx.fillStyle = sc.text;
    ctx.font = "600 12px 'Instrument Sans', system-ui, sans-serif";
    ctx.fillText(sc.label, 96, rowY + 26);

    ctx.fillStyle = "#121417";
    ctx.font = "500 14px 'Instrument Sans', system-ui, sans-serif";
    ctx.fillText(check.title, 166, rowY + 27);

    ctx.textAlign = "right";
    ctx.fillStyle = "#535A63";
    ctx.font = "500 13px 'JetBrains Mono', monospace";
    ctx.fillText(check.metric, 718, rowY + 27);
    ctx.textAlign = "left";

    rowY += 52;
  }

  // Right column: Slippage & Pool Summary
  drawRoundedRect(ctx, 756, 294, 372, 304, 12);
  ctx.fillStyle = "#FAF9F6";
  ctx.fill();
  ctx.strokeStyle = "#E5E3DC";
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.fillStyle = "#121417";
  ctx.font = "600 16px 'Instrument Sans', system-ui, sans-serif";
  ctx.fillText("Simulated Exit Cost (x · y = k)", 780, 328);

  const topReserve = report.market?.topPools[0]?.reserveUsd ?? 0;
  const sim250 = simulateSwapSlippage(250, topReserve, report.onChain.transferFeeBps);
  const sim1000 = simulateSwapSlippage(1000, topReserve, report.onChain.transferFeeBps);
  const sim5000 = simulateSwapSlippage(5000, topReserve, report.onChain.transferFeeBps);

  const rows = [
    { label: "$250 swap", val: `${sim250.roundTripCostPct.toFixed(2)}% round-trip` },
    { label: "$1,000 swap", val: `${sim1000.roundTripCostPct.toFixed(2)}% round-trip` },
    { label: "$5,000 swap", val: `${sim5000.roundTripCostPct.toFixed(2)}% round-trip` },
  ];

  let sy = 368;
  for (const r of rows) {
    ctx.fillStyle = "#535A63";
    ctx.font = "500 14px 'Instrument Sans', system-ui, sans-serif";
    ctx.fillText(r.label, 780, sy);

    ctx.textAlign = "right";
    ctx.fillStyle = "#121417";
    ctx.font = "500 14px 'JetBrains Mono', monospace";
    ctx.fillText(r.val, 1104, sy);
    ctx.textAlign = "left";
    sy += 36;
  }

  ctx.strokeStyle = "#E5E3DC";
  ctx.beginPath();
  ctx.moveTo(780, 472);
  ctx.lineTo(1104, 472);
  ctx.stroke();

  ctx.fillStyle = "#535A63";
  ctx.font = "500 13px 'Instrument Sans', system-ui, sans-serif";
  ctx.fillText("Top Pool Depth", 780, 506);
  ctx.fillText("Token-2022 Transfer Fee", 780, 538);
  ctx.fillText("GT Score (CoinGecko)", 780, 570);

  ctx.textAlign = "right";
  ctx.fillStyle = "#121417";
  ctx.font = "500 14px 'JetBrains Mono', monospace";
  ctx.fillText(`$${Math.round(topReserve).toLocaleString("en-US")}`, 1104, 506);
  ctx.fillText(`${(report.onChain.transferFeeBps / 100).toFixed(2)}%`, 1104, 538);
  ctx.fillText(
    report.info?.gtScore !== null && report.info?.gtScore !== undefined
      ? `${report.info.gtScore.toFixed(1)} / 100`
      : "N/A",
    1104,
    570,
  );
  ctx.textAlign = "left";

  // Footer
  ctx.fillStyle = "#7A828C";
  ctx.font = "400 13px 'Instrument Sans', system-ui, sans-serif";
  ctx.fillText(
    "Data provided by CoinGecko & Solana Mainnet RPC  ·  MintCheck Independent Verdict is informational only",
    72,
    626,
  );

  ctx.textAlign = "right";
  ctx.font = "400 13px 'JetBrains Mono', monospace";
  ctx.fillText(new Date(report.inspectedAt).toISOString().slice(0, 19).replace("T", " ") + " UTC", W - 72, 626);
  ctx.textAlign = "left";
}

export function downloadReceiptPng(report: InspectionReport): void {
  const canvas = document.createElement("canvas");
  renderReceiptToCanvas(canvas, report);
  const symbol = (report.market?.symbol || "token").replace(/[^a-zA-Z0-9_-]/g, "");
  const dataUrl = canvas.toDataURL("image/png");
  const link = document.createElement("a");
  link.href = dataUrl;
  link.download = `mintcheck-${symbol.toLowerCase()}-${report.mint.slice(0, 6)}.png`;
  link.click();
}
