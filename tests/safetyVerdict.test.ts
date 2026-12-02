import { describe, expect, it } from "vitest";
import { computeSafetyVerdict } from "../src/engine/safetyVerdict";
import type {
  GeckoTokenMarketData,
  GeckoTokenSecurityInfo,
  SolanaMintOnChain,
} from "../src/types/mintcheck";

function makeBaseOnChain(overrides: Partial<SolanaMintOnChain> = {}): SolanaMintOnChain {
  return {
    mint: "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN",
    exists: true,
    isWrappedSol: false,
    programId: "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA",
    tokenStandard: "SPL Token",
    mintAuthority: null,
    freezeAuthority: null,
    decimals: 6,
    supplyRaw: "1000000000000000",
    supplyFormatted: "1,000,000,000",
    isInitialized: true,
    extensions: [],
    transferFeeBps: 0,
    hasPermanentDelegate: false,
    hasTransferHook: false,
    hasMintCloseAuthority: false,
    slot: 300000000,
    fetchedAt: Date.now(),
    ...overrides,
  };
}

function makeBaseMarket(overrides: Partial<GeckoTokenMarketData> = {}): GeckoTokenMarketData {
  return {
    mint: "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN",
    name: "Jupiter",
    symbol: "JUP",
    imageUrl: null,
    priceUsd: 1.05,
    priceChange24hPct: 3.2,
    fdvUsd: 10_000_000_000,
    marketCapUsd: 1_500_000_000,
    totalReserveUsd: 12_000_000,
    volume24hUsd: 8_500_000,
    topPools: [
      {
        address: "Pool1111111111111111111111111111111111111111",
        name: "JUP / USDC",
        dexId: "orca-whirlpool",
        dexName: "Orca Whirlpool",
        baseTokenSymbol: "JUP",
        quoteTokenSymbol: "USDC",
        baseTokenPriceUsd: 1.05,
        reserveUsd: 5_400_000,
        volume24hUsd: 4_200_000,
        priceChange24hPct: 3.2,
        buys24h: 3200,
        sells24h: 2900,
        poolCreatedAt: "2024-01-31T00:00:00Z",
        ageDays: 300,
      },
    ],
    oldestPoolCreatedAt: "2024-01-31T00:00:00Z",
    oldestPoolAgeDays: 300,
    totalBuys24h: 3200,
    totalSells24h: 2900,
    coingeckoCoinId: "jupiter-exchange-solana",
    ...overrides,
  };
}

function makeBaseInfo(overrides: Partial<GeckoTokenSecurityInfo> = {}): GeckoTokenSecurityInfo {
  return {
    mint: "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN",
    gtScore: 92.4,
    top10HoldersPct: 18.5,
    devHoldingPct: 1.2,
    isHoneypot: false,
    mintableFlag: false,
    freezableFlag: false,
    categories: ["DeFi"],
    websites: [],
    twitterHandle: null,
    description: null,
    ...overrides,
  };
}

describe("computeSafetyVerdict", () => {
  it("returns CLEAR and 100 score for clean revoked SPL token with deep liquidity", () => {
    const res = computeSafetyVerdict(makeBaseOnChain(), makeBaseMarket(), makeBaseInfo());
    expect(res.attribution).toBe("MintCheck Independent Verdict");
    expect(res.verdict).toBe("CLEAR");
    expect(res.score).toBe(100);
    expect(res.checks).toHaveLength(6);
    expect(res.dangerousFlags).toHaveLength(0);
  });

  it("handles Wrapped SOL cleanly with Native Program wording", () => {
    const onChain = makeBaseOnChain({
      mint: "So11111111111111111111111111111111111111112",
      isWrappedSol: true,
    });
    const res = computeSafetyVerdict(onChain, makeBaseMarket(), makeBaseInfo());
    expect(res.verdict).toBe("CLEAR");
    const mintCheck = res.checks.find((c) => c.id === "mint-authority");
    const freezeCheck = res.checks.find((c) => c.id === "freeze-authority");
    expect(mintCheck?.explanation).toContain("Native Program");
    expect(freezeCheck?.explanation).toContain("Native Program");
  });

  it("flags active Mint Authority and Freeze Authority as CAUTION/HIGH RISK", () => {
    const onChain = makeBaseOnChain({
      mintAuthority: "Auth111111111111111111111111111111111111111",
      freezeAuthority: "Frz1111111111111111111111111111111111111111",
    });
    const res = computeSafetyVerdict(onChain, makeBaseMarket(), makeBaseInfo());
    expect(res.verdict).toBe("HIGH RISK");
    expect(res.score).toBeLessThan(60);
    expect(res.dangerousFlags.length).toBeGreaterThanOrEqual(2);
  });

  it("flags Token-2022 Permanent Delegate and high transfer fees accurately", () => {
    const onChain = makeBaseOnChain({
      tokenStandard: "Token-2022",
      hasPermanentDelegate: true,
      transferFeeBps: 750,
      extensions: [
        {
          name: "permanentDelegate",
          label: "Permanent Delegate",
          riskLevel: "risk",
          summary: "Delegate can burn or transfer tokens",
        },
        {
          name: "transferFeeConfig",
          label: "Transfer Fee",
          riskLevel: "risk",
          summary: "7.50% fee",
          transferFeeBps: 750,
        },
      ],
    });
    const res = computeSafetyVerdict(onChain, makeBaseMarket(), makeBaseInfo());
    expect(res.verdict).toBe("HIGH RISK");
    const extCheck = res.checks.find((c) => c.id === "token-2022-extensions");
    expect(extCheck?.status).toBe("risk");
    expect(extCheck?.metric).toBe("2 extensions");
  });

  it("triggers HIGH RISK when honeypot flag is true", () => {
    const res = computeSafetyVerdict(
      makeBaseOnChain(),
      makeBaseMarket(),
      makeBaseInfo({ isHoneypot: true }),
    );
    expect(res.verdict).toBe("HIGH RISK");
    expect(res.dangerousFlags.some((f) => f.toLowerCase().includes("honeypot"))).toBe(true);
  });

  it("triggers HIGH RISK when top pool liquidity is under $25k", () => {
    const shallowMarket = makeBaseMarket({
      totalReserveUsd: 8000,
      topPools: [
        {
          ...makeBaseMarket().topPools[0],
          reserveUsd: 8000,
        },
      ],
    });
    const res = computeSafetyVerdict(makeBaseOnChain(), shallowMarket, makeBaseInfo());
    expect(res.verdict).toBe("HIGH RISK");
    const liqCheck = res.checks.find((c) => c.id === "exit-liquidity");
    expect(liqCheck?.status).toBe("risk");
  });

  it("returns CAUTION for moderate liquidity ($25k-$250k)", () => {
    const modMarket = makeBaseMarket({
      totalReserveUsd: 85000,
      topPools: [
        {
          ...makeBaseMarket().topPools[0],
          reserveUsd: 85000,
        },
      ],
    });
    const res = computeSafetyVerdict(makeBaseOnChain(), modMarket, makeBaseInfo());
    expect(res.verdict).toBe("CAUTION");
    const liqCheck = res.checks.find((c) => c.id === "exit-liquidity");
    expect(liqCheck?.status).toBe("caution");
  });

  it("flags near-zero sells with high buys as market-activity risk", () => {
    const oneSidedMarket = makeBaseMarket({
      totalBuys24h: 250,
      totalSells24h: 1,
    });
    const res = computeSafetyVerdict(makeBaseOnChain(), oneSidedMarket, makeBaseInfo());
    const activityCheck = res.checks.find((c) => c.id === "market-activity");
    expect(activityCheck?.status).toBe("risk");
  });

  it("degrades gracefully when /info metadata is null", () => {
    const res = computeSafetyVerdict(makeBaseOnChain(), makeBaseMarket(), null);
    const holderCheck = res.checks.find((c) => c.id === "holder-honeypot");
    expect(holderCheck?.status).toBe("unknown");
    expect(holderCheck?.metric).toBe("Not Indexed");
  });

  it("treats protocol custody vaults on established deep-liquidity tokens as CLEAR", () => {
    const res = computeSafetyVerdict(
      makeBaseOnChain(),
      makeBaseMarket(),
      makeBaseInfo({ gtScore: 89.6, top10HoldersPct: 64.6, devHoldingPct: 0.5 }),
    );
    expect(res.verdict).toBe("CLEAR");
    expect(res.score).toBe(96);
    const holderCheck = res.checks.find((c) => c.id === "holder-honeypot");
    expect(holderCheck?.status).toBe("clear");
  });
});
