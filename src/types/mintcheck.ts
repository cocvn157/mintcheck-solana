export type TokenStandard = "SPL Token" | "Token-2022" | "Native Program" | "Unknown";

export type VerdictLevel = "CLEAR" | "CAUTION" | "HIGH RISK";

export type CheckStatus = "clear" | "caution" | "risk" | "unknown";

export type CheckSource = "Solana RPC" | "CoinGecko";

export interface TokenExtensionInfo {
  name: string;
  label: string;
  riskLevel: CheckStatus;
  summary: string;
  transferFeeBps?: number;
  maximumFee?: string;
  delegateAddress?: string | null;
  hookProgramId?: string | null;
  authorityAddress?: string | null;
}

export interface SolanaMintOnChain {
  mint: string;
  exists: boolean;
  isWrappedSol: boolean;
  programId: string | null;
  tokenStandard: TokenStandard;
  mintAuthority: string | null;
  freezeAuthority: string | null;
  decimals: number | null;
  supplyRaw: string | null;
  supplyFormatted: string | null;
  isInitialized: boolean;
  extensions: TokenExtensionInfo[];
  transferFeeBps: number;
  hasPermanentDelegate: boolean;
  hasTransferHook: boolean;
  hasMintCloseAuthority: boolean;
  slot: number | null;
  fetchedAt: number;
  error?: string;
}

export interface DexPoolSummary {
  address: string;
  name: string;
  dexId: string;
  dexName: string;
  baseTokenSymbol: string;
  quoteTokenSymbol: string;
  baseTokenPriceUsd: number | null;
  reserveUsd: number;
  volume24hUsd: number;
  priceChange24hPct: number | null;
  buys24h: number;
  sells24h: number;
  poolCreatedAt: string | null;
  ageDays: number | null;
}

export interface GeckoTokenMarketData {
  mint: string;
  name: string | null;
  symbol: string | null;
  imageUrl: string | null;
  priceUsd: number | null;
  priceChange24hPct: number | null;
  fdvUsd: number | null;
  marketCapUsd: number | null;
  totalReserveUsd: number;
  volume24hUsd: number;
  topPools: DexPoolSummary[];
  oldestPoolCreatedAt: string | null;
  oldestPoolAgeDays: number | null;
  totalBuys24h: number;
  totalSells24h: number;
  coingeckoCoinId: string | null;
}

export interface GeckoTokenSecurityInfo {
  mint: string;
  gtScore: number | null;
  top10HoldersPct: number | null;
  devHoldingPct: number | null;
  isHoneypot: boolean | null;
  mintableFlag: boolean | null;
  freezableFlag: boolean | null;
  categories: string[];
  websites: string[];
  twitterHandle: string | null;
  description: string | null;
}

export interface RecentPoolTrade {
  txHash: string;
  kind: "buy" | "sell";
  volumeUsd: number;
  timestamp: string;
}

export interface TrendingSolanaToken {
  mint: string;
  symbol: string;
  name: string;
  poolName: string;
  dexName: string;
  priceUsd: number | null;
  priceChange24hPct: number | null;
  reserveUsd: number;
  volume24hUsd: number;
  imageUrl: string | null;
}

export interface SafetyCheckItem {
  id:
    | "mint-authority"
    | "freeze-authority"
    | "token-2022-extensions"
    | "exit-liquidity"
    | "holder-honeypot"
    | "market-activity";
  title: string;
  status: CheckStatus;
  source: CheckSource;
  metric: string;
  explanation: string;
}

export interface SafetyVerdictResult {
  verdict: VerdictLevel;
  score: number;
  headline: string;
  summary: string;
  checks: SafetyCheckItem[];
  dangerousFlags: string[];
  attribution: "MintCheck Independent Verdict";
}

export interface SlippageSimulationRow {
  tradeUsd: number;
  poolDepthUsd: number;
  priceImpactPct: number;
  transferFeePct: number;
  roundTripCostPct: number;
  estimatedLossUsd: number;
  severity: CheckStatus;
  warning: string | null;
}

export interface ApiKeyConfig {
  key: string;
  tier: "demo" | "pro";
}

export interface InspectionReport {
  mint: string;
  inputDisplay: string;
  resolvedVia: string;
  onChain: SolanaMintOnChain;
  market: GeckoTokenMarketData | null;
  info: GeckoTokenSecurityInfo | null;
  recentTrades: RecentPoolTrade[];
  verdict: SafetyVerdictResult;
  partialErrors: string[];
  inspectedAt: number;
}

export interface ResolvedInput {
  ok: boolean;
  mint: string | null;
  resolvedVia: "mint" | "symbol" | "url" | "invalid";
  matchedSymbol?: string;
  error?: string;
}
