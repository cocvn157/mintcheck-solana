import type { CheckStatus, SlippageSimulationRow } from "../types/mintcheck";

export const STANDARD_TRADE_SIZES_USD = [50, 250, 1000, 5000] as const;

/** Standard two-leg DEX LP fee assumption (0.25% entry + 0.25% exit = 0.50%). */
const ROUND_TRIP_LP_FEE_PCT = 0.5;

export function simulateSwapSlippage(
  tradeUsd: number,
  poolReserveUsd: number,
  transferFeeBps = 0,
): SlippageSimulationRow {
  const safeTrade = Number.isFinite(tradeUsd) && tradeUsd > 0 ? tradeUsd : 0;
  const safeReserve = Number.isFinite(poolReserveUsd) && poolReserveUsd > 0 ? poolReserveUsd : 0;
  const safeBps = Number.isFinite(transferFeeBps) && transferFeeBps > 0 ? transferFeeBps : 0;
  const transferFeePct = safeBps / 100;

  if (safeTrade <= 0) {
    return {
      tradeUsd: 0,
      poolDepthUsd: safeReserve,
      priceImpactPct: 0,
      transferFeePct,
      roundTripCostPct: 0,
      estimatedLossUsd: 0,
      severity: "clear",
      warning: null,
    };
  }

  if (safeReserve <= 0) {
    return {
      tradeUsd: safeTrade,
      poolDepthUsd: 0,
      priceImpactPct: 100,
      transferFeePct,
      roundTripCostPct: 100,
      estimatedLossUsd: safeTrade,
      severity: "risk",
      warning: "No measurable pool reserve available for exit",
    };
  }

  // Constant-product x * y = k with 50/50 pool reserves (side reserve x = poolReserveUsd / 2)
  const sideReserveUsd = safeReserve / 2;
  const priceImpactPct = (safeTrade / (sideReserveUsd + safeTrade)) * 100;

  // Round-trip cost combines entry + exit constant-product impact, LP fees, and 2x Token-2022 transfer fee
  const rawRoundTripPct = priceImpactPct * 2 + transferFeePct * 2 + ROUND_TRIP_LP_FEE_PCT;
  const roundTripCostPct = Math.min(100, rawRoundTripPct);
  const estimatedLossUsd = (safeTrade * roundTripCostPct) / 100;

  let severity: CheckStatus = "clear";
  let warning: string | null = null;
  if (roundTripCostPct >= 8 || priceImpactPct >= 4) {
    severity = "risk";
    warning = "High exit slippage relative to pool depth";
  } else if (roundTripCostPct >= 2 || priceImpactPct >= 1) {
    severity = "caution";
    warning = "Noticeable price impact for this pool";
  }

  return {
    tradeUsd: safeTrade,
    poolDepthUsd: safeReserve,
    priceImpactPct,
    transferFeePct,
    roundTripCostPct,
    estimatedLossUsd,
    severity,
    warning,
  };
}

export function simulateStandardGrid(
  poolReserveUsd: number,
  transferFeeBps = 0,
  customTradeUsd?: number,
): SlippageSimulationRow[] {
  const sizes: number[] = [...STANDARD_TRADE_SIZES_USD];
  if (
    customTradeUsd !== undefined &&
    Number.isFinite(customTradeUsd) &&
    customTradeUsd > 0 &&
    !sizes.includes(customTradeUsd)
  ) {
    sizes.push(customTradeUsd);
    sizes.sort((a, b) => a - b);
  }
  return sizes.map((size) => simulateSwapSlippage(size, poolReserveUsd, transferFeeBps));
}
