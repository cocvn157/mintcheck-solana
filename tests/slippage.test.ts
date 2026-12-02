import { describe, expect, it } from "vitest";
import { simulateStandardGrid, simulateSwapSlippage } from "../src/engine/slippage";

describe("simulateSwapSlippage", () => {
  it("computes constant-product x*y=k price impact accurately", () => {
    // Pool total reserve $100,000 => side reserve x = $50,000
    // Swap $1,000 => 1000 / (50000 + 1000) = 1.960784%
    const row = simulateSwapSlippage(1000, 100_000, 0);
    expect(row.priceImpactPct).toBeCloseTo(1.9608, 3);
    // Round-trip: 2 * 1.9608 + 0.50 = 4.4216%
    expect(row.roundTripCostPct).toBeCloseTo(4.4216, 2);
    expect(row.estimatedLossUsd).toBeCloseTo(44.22, 1);
    expect(row.severity).toBe("caution");
  });

  it("incorporates Token-2022 transferFeeBps in both entry and exit legs", () => {
    const noFee = simulateSwapSlippage(1000, 1_000_000, 0);
    const withFee = simulateSwapSlippage(1000, 1_000_000, 250); // 2.5% per transfer
    expect(withFee.transferFeePct).toBe(2.5);
    expect(withFee.roundTripCostPct).toBeCloseTo(noFee.roundTripCostPct + 5.0, 4);
  });

  it("handles zero pool reserve as 100% exit loss", () => {
    const row = simulateSwapSlippage(250, 0, 0);
    expect(row.priceImpactPct).toBe(100);
    expect(row.roundTripCostPct).toBe(100);
    expect(row.estimatedLossUsd).toBe(250);
    expect(row.severity).toBe("risk");
  });

  it("handles zero or negative trade sizes cleanly", () => {
    const row = simulateSwapSlippage(0, 500_000, 100);
    expect(row.priceImpactPct).toBe(0);
    expect(row.roundTripCostPct).toBe(0);
    expect(row.estimatedLossUsd).toBe(0);
  });

  it("is strictly monotonic with increasing trade size and decreasing pool depth", () => {
    const small = simulateSwapSlippage(50, 200_000);
    const large = simulateSwapSlippage(5000, 200_000);
    expect(large.priceImpactPct).toBeGreaterThan(small.priceImpactPct);
    expect(large.roundTripCostPct).toBeGreaterThan(small.roundTripCostPct);

    const deep = simulateSwapSlippage(1000, 5_000_000);
    const shallow = simulateSwapSlippage(1000, 50_000);
    expect(shallow.priceImpactPct).toBeGreaterThan(deep.priceImpactPct);
  });

  it("builds standard 4-tier grid and inserts custom amounts sorted", () => {
    const grid = simulateStandardGrid(500_000, 0, 750);
    expect(grid.map((r) => r.tradeUsd)).toEqual([50, 250, 750, 1000, 5000]);
  });
});
