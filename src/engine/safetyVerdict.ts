import type {
  CheckStatus,
  GeckoTokenMarketData,
  GeckoTokenSecurityInfo,
  SafetyCheckItem,
  SafetyVerdictResult,
  SolanaMintOnChain,
  VerdictLevel,
} from "../types/mintcheck";
import { shortenAddress } from "./inputParser";

function formatUsdCompact(value: number): string {
  if (value >= 1_000_000_000) return `$${(value / 1_000_000_000).toFixed(2)}B`;
  if (value >= 1_000_000) return `$${(value / 1_000_000).toFixed(2)}M`;
  if (value >= 1_000) return `$${(value / 1_000).toFixed(1)}K`;
  return `$${value.toFixed(0)}`;
}

export function computeSafetyVerdict(
  onChain: SolanaMintOnChain,
  market: GeckoTokenMarketData | null,
  info: GeckoTokenSecurityInfo | null,
): SafetyVerdictResult {
  const checks: SafetyCheckItem[] = [];
  const dangerousFlags: string[] = [];
  let score = 100;

  // 1. Mint Authority (Supply Inflation Risk)
  if (onChain.isWrappedSol) {
    checks.push({
      id: "mint-authority",
      title: "Mint Authority (Supply Inflation)",
      status: "clear",
      source: "Solana RPC",
      metric: "Native Program",
      explanation: "Mint & Freeze controlled by Native Program. Supply wraps deposited SOL 1:1.",
    });
  } else if (!onChain.exists) {
    score -= 35;
    dangerousFlags.push("Mint account not found on Solana mainnet");
    checks.push({
      id: "mint-authority",
      title: "Mint Authority (Supply Inflation)",
      status: "risk",
      source: "Solana RPC",
      metric: "Not Found",
      explanation: "Account does not exist on Solana mainnet RPC.",
    });
  } else if (onChain.mintAuthority) {
    score -= 22;
    dangerousFlags.push("Active Mint Authority can issue additional supply");
    checks.push({
      id: "mint-authority",
      title: "Mint Authority (Supply Inflation)",
      status: "caution",
      source: "Solana RPC",
      metric: shortenAddress(onChain.mintAuthority),
      explanation: `Authority ${shortenAddress(onChain.mintAuthority)} remains active and can mint new tokens.`,
    });
  } else {
    checks.push({
      id: "mint-authority",
      title: "Mint Authority (Supply Inflation)",
      status: "clear",
      source: "Solana RPC",
      metric: "Revoked",
      explanation: "Mint authority is null. Total token supply cannot be inflated.",
    });
  }

  // 2. Freeze Authority (Wallet Lock Risk)
  if (onChain.isWrappedSol) {
    checks.push({
      id: "freeze-authority",
      title: "Freeze Authority (Wallet Lock)",
      status: "clear",
      source: "Solana RPC",
      metric: "Native Program",
      explanation: "Mint & Freeze controlled by Native Program. Holder accounts cannot be frozen.",
    });
  } else if (!onChain.exists) {
    score -= 20;
    checks.push({
      id: "freeze-authority",
      title: "Freeze Authority (Wallet Lock)",
      status: "unknown",
      source: "Solana RPC",
      metric: "Unavailable",
      explanation: "Mint account unavailable on Solana RPC.",
    });
  } else if (onChain.freezeAuthority) {
    score -= 25;
    dangerousFlags.push("Active Freeze Authority can block transfers from holder wallets");
    checks.push({
      id: "freeze-authority",
      title: "Freeze Authority (Wallet Lock)",
      status: "risk",
      source: "Solana RPC",
      metric: shortenAddress(onChain.freezeAuthority),
      explanation: `Authority ${shortenAddress(onChain.freezeAuthority)} can freeze token accounts and halt selling.`,
    });
  } else {
    checks.push({
      id: "freeze-authority",
      title: "Freeze Authority (Wallet Lock)",
      status: "clear",
      source: "Solana RPC",
      metric: "Revoked",
      explanation: "Freeze authority is null. No keypair can lock holder token accounts.",
    });
  }

  // 3. Token-2022 Extensions
  if (onChain.tokenStandard === "Token-2022") {
    const extCount = onChain.extensions.length;
    const riskReasons: string[] = [];
    let extStatus: CheckStatus = "clear";

    if (onChain.hasPermanentDelegate) {
      extStatus = "risk";
      score -= 28;
      riskReasons.push("Permanent Delegate active");
      dangerousFlags.push("Token-2022 Permanent Delegate can move or burn tokens in any wallet");
    }
    if (onChain.transferFeeBps > 500) {
      extStatus = "risk";
      score -= 20;
      riskReasons.push(`${(onChain.transferFeeBps / 100).toFixed(2)}% transfer fee`);
      dangerousFlags.push(`High Token-2022 transfer fee (${(onChain.transferFeeBps / 100).toFixed(2)}%)`);
    } else if (onChain.transferFeeBps > 0) {
      if (extStatus === "clear") extStatus = "caution";
      score -= 8;
      riskReasons.push(`${(onChain.transferFeeBps / 100).toFixed(2)}% transfer fee`);
    }
    if (onChain.hasTransferHook) {
      if (extStatus === "clear") extStatus = "caution";
      score -= 10;
      riskReasons.push("Transfer Hook program active");
      dangerousFlags.push("Custom Token-2022 Transfer Hook runs on every swap or transfer");
    }
    if (onChain.hasMintCloseAuthority) {
      if (extStatus === "clear") extStatus = "caution";
      score -= 4;
      riskReasons.push("Mint Close Authority set");
    }

    checks.push({
      id: "token-2022-extensions",
      title: "Token-2022 Extensions",
      status: extStatus,
      source: "Solana RPC",
      metric: `${extCount} extension${extCount === 1 ? "" : "s"}`,
      explanation:
        riskReasons.length > 0
          ? `Token-2022 program detected: ${riskReasons.join(", ")}.`
          : `Token-2022 program with ${extCount} benign extension${extCount === 1 ? "" : "s"} and no dangerous overrides.`,
    });
  } else if (onChain.exists) {
    checks.push({
      id: "token-2022-extensions",
      title: "Token-2022 Extensions",
      status: "clear",
      source: "Solana RPC",
      metric: "Classic SPL",
      explanation: "Classic SPL Token program. No Token-2022 transfer fees, hooks, or permanent delegates.",
    });
  } else {
    checks.push({
      id: "token-2022-extensions",
      title: "Token-2022 Extensions",
      status: "unknown",
      source: "Solana RPC",
      metric: "Unavailable",
      explanation: "Unable to read token program extensions.",
    });
  }

  // 4. DEX Exit Liquidity & Pool Depth
  const topReserve = market?.topPools[0]?.reserveUsd ?? market?.totalReserveUsd ?? 0;
  const oldestAge = market?.oldestPoolAgeDays;
  const ageLabel = oldestAge !== null && oldestAge !== undefined ? `${oldestAge}d oldest pool` : "Age unknown";

  if (!market || market.topPools.length === 0) {
    score -= 25;
    dangerousFlags.push("No active DEX liquidity pool found");
    checks.push({
      id: "exit-liquidity",
      title: "DEX Exit Liquidity & Pool Depth",
      status: "risk",
      source: "CoinGecko",
      metric: "$0 top pool",
      explanation: "No active Solana DEX pool found on CoinGecko GeckoTerminal.",
    });
  } else if (topReserve < 25_000) {
    score -= 28;
    dangerousFlags.push(`Shallow top pool liquidity (${formatUsdCompact(topReserve)})`);
    checks.push({
      id: "exit-liquidity",
      title: "DEX Exit Liquidity & Pool Depth",
      status: "risk",
      source: "CoinGecko",
      metric: `${formatUsdCompact(topReserve)} · ${ageLabel}`,
      explanation: `Top pool depth is under $25K (${formatUsdCompact(topReserve)}). Swaps face severe exit slippage.`,
    });
  } else if (topReserve < 250_000) {
    score -= 10;
    checks.push({
      id: "exit-liquidity",
      title: "DEX Exit Liquidity & Pool Depth",
      status: "caution",
      source: "CoinGecko",
      metric: `${formatUsdCompact(topReserve)} · ${ageLabel}`,
      explanation: `Moderate depth (${formatUsdCompact(topReserve)}). Trades above $1,000 will incur noticeable slippage.`,
    });
  } else {
    checks.push({
      id: "exit-liquidity",
      title: "DEX Exit Liquidity & Pool Depth",
      status: "clear",
      source: "CoinGecko",
      metric: `${formatUsdCompact(topReserve)} · ${ageLabel}`,
      explanation: `Deep DEX liquidity (${formatUsdCompact(topReserve)} in top pool) supports standard consumer swap sizes.`,
    });
  }

  // 5. Holder Concentration & Honeypot Flag
  if (info?.isHoneypot === true) {
    score -= 45;
    dangerousFlags.push("Flagged as potential honeypot by CoinGecko security metadata");
    checks.push({
      id: "holder-honeypot",
      title: "Holder Concentration & Honeypot Flag",
      status: "risk",
      source: "CoinGecko",
      metric: "Honeypot Flagged",
      explanation: "Security telemetry indicates buyers may be unable to sell this token.",
    });
  } else if (info?.top10HoldersPct !== null && info?.top10HoldersPct !== undefined) {
    const top10 = info.top10HoldersPct;
    const dev = info.devHoldingPct;
    const metricText =
      dev !== null && dev !== undefined
        ? `Top 10: ${top10.toFixed(1)}% · Dev: ${dev.toFixed(1)}%`
        : `Top 10: ${top10.toFixed(1)}%`;

    const isEstablishedProtocolVault =
      topReserve >= 500_000 &&
      (info.gtScore ?? 0) >= 75 &&
      (dev === null || dev < 5) &&
      top10 < 75;

    if (top10 >= 75 || (top10 >= 65 && !isEstablishedProtocolVault) || (dev !== null && dev >= 15)) {
      score -= 16;
      checks.push({
        id: "holder-honeypot",
        title: "Holder Concentration & Honeypot Flag",
        status: "risk",
        source: "CoinGecko",
        metric: metricText,
        explanation: "High supply concentration among top wallets increases sudden sell-pressure risk.",
      });
    } else if (isEstablishedProtocolVault && top10 >= 35) {
      score -= 4;
      checks.push({
        id: "holder-honeypot",
        title: "Holder Concentration & Honeypot Flag",
        status: "clear",
        source: "CoinGecko",
        metric: metricText,
        explanation:
          "Top 10 includes protocol treasury, staking, or exchange custody vaults; no honeypot flag reported.",
      });
    } else if (top10 >= 35 || (dev !== null && dev >= 5)) {
      score -= 7;
      checks.push({
        id: "holder-honeypot",
        title: "Holder Concentration & Honeypot Flag",
        status: "caution",
        source: "CoinGecko",
        metric: metricText,
        explanation: "Moderate supply concentration in top 10 wallets; no honeypot flag reported.",
      });
    } else {
      checks.push({
        id: "holder-honeypot",
        title: "Holder Concentration & Honeypot Flag",
        status: "clear",
        source: "CoinGecko",
        metric: metricText,
        explanation: "Distributed holder base with no honeypot flag reported.",
      });
    }
  } else {
    checks.push({
      id: "holder-honeypot",
      title: "Holder Concentration & Honeypot Flag",
      status: "unknown",
      source: "CoinGecko",
      metric: "Not Indexed",
      explanation: "CoinGecko /info holder distribution metadata is unavailable for this mint.",
    });
  }

  // 6. 24h Market Activity & Buy/Sell Balance
  const vol24h = market?.volume24hUsd ?? 0;
  const buys = market?.totalBuys24h ?? 0;
  const sells = market?.totalSells24h ?? 0;
  const totalTx = buys + sells;
  const sellRatio = totalTx > 0 ? sells / totalTx : 0.5;

  if (!market || vol24h <= 0) {
    score -= 12;
    checks.push({
      id: "market-activity",
      title: "24h Market Activity & Buy/Sell Balance",
      status: "caution",
      source: "CoinGecko",
      metric: "$0 24h vol",
      explanation: "Minimal or zero 24-hour DEX trading volume recorded.",
    });
  } else if (totalTx >= 20 && (sellRatio > 0.88 || sellRatio < 0.05)) {
    score -= 14;
    const buyPct = Math.round((buys / totalTx) * 100);
    checks.push({
      id: "market-activity",
      title: "24h Market Activity & Buy/Sell Balance",
      status: "risk",
      source: "CoinGecko",
      metric: `${formatUsdCompact(vol24h)} · ${buyPct}% buys`,
      explanation:
        sellRatio < 0.05
          ? "Almost zero sells despite active buys — classic sell-restriction warning pattern."
          : "Heavy one-sided sell flow over the past 24 hours.",
    });
  } else if (vol24h < 10_000) {
    score -= 6;
    checks.push({
      id: "market-activity",
      title: "24h Market Activity & Buy/Sell Balance",
      status: "caution",
      source: "CoinGecko",
      metric: `${formatUsdCompact(vol24h)} · ${buys}B/${sells}S`,
      explanation: "Light 24-hour volume under $10K. Price discovery may be thin.",
    });
  } else {
    const buyPct = totalTx > 0 ? Math.round((buys / totalTx) * 100) : 50;
    checks.push({
      id: "market-activity",
      title: "24h Market Activity & Buy/Sell Balance",
      status: "clear",
      source: "CoinGecko",
      metric: `${formatUsdCompact(vol24h)} · ${buyPct}% buys`,
      explanation: `Healthy two-sided order flow (${buys.toLocaleString("en-US")} buys / ${sells.toLocaleString("en-US")} sells in 24h).`,
    });
  }

  const clampedScore = Math.max(0, Math.min(100, Math.round(score)));

  const riskCount = checks.filter((c) => c.status === "risk").length;
  const cautionCount = checks.filter((c) => c.status === "caution").length;

  let verdict: VerdictLevel = "CLEAR";
  if (
    info?.isHoneypot === true ||
    !onChain.exists ||
    clampedScore < 55 ||
    riskCount >= 2 ||
    (riskCount >= 1 && topReserve < 25_000)
  ) {
    verdict = "HIGH RISK";
  } else if (riskCount >= 1 || cautionCount >= 1 || clampedScore < 85) {
    verdict = "CAUTION";
  }

  let headline = "No critical on-chain or liquidity risks detected";
  let summary =
    "Authorities are revoked and DEX exit liquidity supports consumer trade sizes.";
  if (verdict === "HIGH RISK") {
    headline =
      dangerousFlags[0] ?? "Multiple high-severity authority or liquidity risks found";
    summary =
      "Review active token authorities, Token-2022 extensions, or thin pool depth before swapping.";
  } else if (verdict === "CAUTION") {
    headline =
      dangerousFlags[0] ?? "Active authority or moderate market caveats detected";
    summary =
      "Token can trade normally, but verify active issuer permissions or slippage at your swap size.";
  }

  return {
    verdict,
    score: clampedScore,
    headline,
    summary,
    checks,
    dangerousFlags,
    attribution: "MintCheck Independent Verdict",
  };
}
