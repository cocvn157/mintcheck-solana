import type {
  DexPoolSummary,
  GeckoTokenMarketData,
  GeckoTokenSecurityInfo,
  RecentPoolTrade,
  TrendingSolanaToken,
  ApiKeyConfig,
} from "../types/mintcheck";

const GT_BASE = "https://api.geckoterminal.com/api/v2";
const CG_FREE_BASE = "https://api.coingecko.com/api/v3";
const CG_PRO_BASE = "https://pro-api.coingecko.com/api/v3";

const CACHE_TTL_MS = 180_000;
const CACHE_PREFIX = "mintcheck_cg_v1:";

let gtQueueTail: Promise<void> = Promise.resolve();
let gtLastRequestAt = 0;
const GT_MIN_SPACING_MS = 1100;

function enqueueGtRequest<T>(task: () => Promise<T>): Promise<T> {
  const run = gtQueueTail.then(async () => {
    const waitMs = Math.max(0, GT_MIN_SPACING_MS - (Date.now() - gtLastRequestAt));
    if (waitMs > 0) {
      await new Promise((r) => setTimeout(r, waitMs));
    }
    gtLastRequestAt = Date.now();
    return task();
  });
  gtQueueTail = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

interface CacheEntry<T> {
  expiresAt: number;
  data: T;
}

function getSessionStorageSafe(): Storage | null {
  try {
    if (typeof window !== "undefined" && window.sessionStorage) {
      return window.sessionStorage;
    }
  } catch {
    return null;
  }
  return null;
}

function readCache<T>(key: string): T | null {
  const storage = getSessionStorageSafe();
  if (!storage) return null;
  try {
    const raw = storage.getItem(CACHE_PREFIX + key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CacheEntry<T>;
    if (!parsed || typeof parsed.expiresAt !== "number" || Date.now() > parsed.expiresAt) {
      storage.removeItem(CACHE_PREFIX + key);
      return null;
    }
    return parsed.data;
  } catch {
    return null;
  }
}

function writeCache<T>(key: string, data: T): void {
  const storage = getSessionStorageSafe();
  if (!storage) return;
  try {
    const entry: CacheEntry<T> = {
      expiresAt: Date.now() + CACHE_TTL_MS,
      data,
    };
    storage.setItem(CACHE_PREFIX + key, JSON.stringify(entry));
  } catch {
    // Ignore storage quota errors cleanly
  }
}

function toNumberOrNull(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function toNumberOrZero(value: unknown): number {
  return toNumberOrNull(value) ?? 0;
}

function toStringOrNull(value: unknown): string | null {
  return typeof value === "string" && value.trim() !== "" ? value.trim() : null;
}

function computeAgeDays(isoDate: string | null): number | null {
  if (!isoDate) return null;
  const ts = Date.parse(isoDate);
  if (!Number.isFinite(ts)) return null;
  const diffDays = (Date.now() - ts) / (1000 * 60 * 60 * 24);
  return diffDays >= 0 ? Math.floor(diffDays) : 0;
}

export function stripSolanaPrefix(id: unknown): string | null {
  if (typeof id !== "string" || id.trim() === "") return null;
  return id.startsWith("solana_") ? id.slice("solana_".length) : id;
}

function formatDexName(dexId: string): string {
  const map: Record<string, string> = {
    raydium: "Raydium",
    "raydium-clmm": "Raydium CLMM",
    "raydium-cp": "Raydium CP",
    orca: "Orca",
    "orca-whirlpool": "Orca Whirlpool",
    meteora: "Meteora",
    "meteora-dlmm": "Meteora DLMM",
    "meteora-damm-v2": "Meteora DAMM v2",
    pumpfun: "Pump.fun",
    "pump-fun": "Pump.fun",
    pumpswap: "PumpSwap",
    phoenix: "Phoenix",
    lifinity: "Lifinity",
    openbook: "OpenBook",
  };
  return map[dexId.toLowerCase()] ?? dexId.replace(/[-_]/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

async function fetchJsonWithRetry<T>(
  url: string,
  options: { timeoutMs?: number; headers?: Record<string, string>; retryDelayMs?: number } = {},
): Promise<T> {
  const timeoutMs = options.timeoutMs ?? 12_000;
  const retryDelayMs = options.retryDelayMs ?? 2600;

  const attemptFetch = async (): Promise<Response> => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      return await fetch(url, {
        method: "GET",
        headers: options.headers,
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timer);
    }
  };

  let lastError: unknown;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const res = await attemptFetch();
      if (res.status === 429 && attempt === 0) {
        await new Promise((r) => setTimeout(r, retryDelayMs));
        continue;
      }
      if (!res.ok) {
        throw new Error(`HTTP ${res.status} from ${new URL(url).hostname}`);
      }
      return (await res.json()) as T;
    } catch (err) {
      lastError = err;
      const isRetryable =
        err instanceof TypeError ||
        (err instanceof Error &&
          (err.name === "AbortError" ||
            err.message.includes("timeout") ||
            err.message.includes("429") ||
            err.message.includes("Failed to fetch")));
      if (attempt === 0 && isRetryable) {
        await new Promise((r) => setTimeout(r, retryDelayMs));
        continue;
      }
      break;
    }
  }

  throw lastError instanceof Error ? lastError : new Error("Request failed");
}

/**
 * Pure parser for `GET /api/v2/networks/solana/tokens/{mint}?include=top_pools`
 */
export function parseGeckoTokenResponse(payload: unknown, fallbackMint?: string): GeckoTokenMarketData {
  const root = (payload ?? {}) as Record<string, unknown>;
  const data = (root.data ?? {}) as Record<string, unknown>;
  const attrs = (data.attributes ?? {}) as Record<string, unknown>;
  const included = Array.isArray(root.included) ? (root.included as Record<string, unknown>[]) : [];

  const mint =
    toStringOrNull(attrs.address) ??
    stripSolanaPrefix(data.id) ??
    fallbackMint ??
    "";

  const pools: DexPoolSummary[] = included
    .filter((item) => item && item.type === "pool")
    .map((poolItem) => {
      const pAttrs = (poolItem.attributes ?? {}) as Record<string, unknown>;
      const pRels = (poolItem.relationships ?? {}) as Record<string, Record<string, Record<string, unknown>>>;
      const dexId = toStringOrNull(pRels?.dex?.data?.id) ?? "unknown";
      const poolName = toStringOrNull(pAttrs.name) ?? "DEX Pool";
      const pairParts = poolName.split("/").map((part) => part.trim());
      const volumeObj = (pAttrs.volume_usd ?? {}) as Record<string, unknown>;
      const changeObj = (pAttrs.price_change_percentage ?? {}) as Record<string, unknown>;
      const txObj = ((pAttrs.transactions ?? {}) as Record<string, Record<string, unknown>>).h24 ?? {};
      const createdAt = toStringOrNull(pAttrs.pool_created_at);

      return {
        address: toStringOrNull(pAttrs.address) ?? stripSolanaPrefix(poolItem.id) ?? "",
        name: poolName,
        dexId,
        dexName: formatDexName(dexId),
        baseTokenSymbol: pairParts[0] || toStringOrNull(attrs.symbol) || "TOKEN",
        quoteTokenSymbol: pairParts[1] || "SOL",
        baseTokenPriceUsd: toNumberOrNull(pAttrs.base_token_price_usd),
        reserveUsd: toNumberOrZero(pAttrs.reserve_in_usd),
        volume24hUsd: toNumberOrZero(volumeObj.h24),
        priceChange24hPct: toNumberOrNull(changeObj.h24),
        buys24h: toNumberOrZero(txObj.buys),
        sells24h: toNumberOrZero(txObj.sells),
        poolCreatedAt: createdAt,
        ageDays: computeAgeDays(createdAt),
      };
    })
    .sort((a, b) => b.reserveUsd - a.reserveUsd);

  const volumeObj = (attrs.volume_usd ?? {}) as Record<string, unknown>;
  const tokenVolume24h = toNumberOrNull(volumeObj.h24);
  const summedPoolVolume = pools.reduce((acc, pool) => acc + pool.volume24hUsd, 0);

  const totalReserveFromAttrs = toNumberOrNull(attrs.total_reserve_in_usd);
  const summedPoolReserve = pools.reduce((acc, pool) => acc + pool.reserveUsd, 0);

  const createdDates = pools
    .map((p) => p.poolCreatedAt)
    .filter((d): d is string => Boolean(d))
    .sort((a, b) => Date.parse(a) - Date.parse(b));

  const oldestCreatedAt = createdDates[0] ?? null;
  const totalBuys24h = pools.reduce((acc, p) => acc + p.buys24h, 0);
  const totalSells24h = pools.reduce((acc, p) => acc + p.sells24h, 0);

  return {
    mint,
    name: toStringOrNull(attrs.name),
    symbol: toStringOrNull(attrs.symbol),
    imageUrl: toStringOrNull(attrs.image_url),
    priceUsd: toNumberOrNull(attrs.price_usd) ?? pools[0]?.baseTokenPriceUsd ?? null,
    priceChange24hPct: pools[0]?.priceChange24hPct ?? null,
    fdvUsd: toNumberOrNull(attrs.fdv_usd),
    marketCapUsd: toNumberOrNull(attrs.market_cap_usd),
    totalReserveUsd: totalReserveFromAttrs ?? summedPoolReserve,
    volume24hUsd: tokenVolume24h ?? summedPoolVolume,
    topPools: pools,
    oldestPoolCreatedAt: oldestCreatedAt,
    oldestPoolAgeDays: computeAgeDays(oldestCreatedAt),
    totalBuys24h,
    totalSells24h,
    coingeckoCoinId: toStringOrNull(attrs.coingecko_coin_id),
  };
}

/**
 * Pure parser for `GET /api/v2/networks/solana/tokens/{mint}/info`
 */
export function parseGeckoInfoResponse(payload: unknown, fallbackMint?: string): GeckoTokenSecurityInfo {
  const root = (payload ?? {}) as Record<string, unknown>;
  const data = (root.data ?? {}) as Record<string, unknown>;
  const attrs = (data.attributes ?? {}) as Record<string, unknown>;
  const holders = (attrs.holders ?? {}) as Record<string, unknown>;
  const dist = (holders.distribution_percentage ?? {}) as Record<string, unknown>;
  const security = (attrs.security ?? {}) as Record<string, unknown>;

  const top10 =
    toNumberOrNull(dist.top_10) ??
    toNumberOrNull(attrs.top_10_holder_percentage);

  const devPct =
    toNumberOrNull(attrs.developer_holding_percentage) ??
    toNumberOrNull(dist.developer) ??
    toNumberOrNull(security.developer_holding_percentage);

  const isHoneypot =
    typeof attrs.is_honeypot === "boolean"
      ? attrs.is_honeypot
      : typeof security.is_honeypot === "boolean"
        ? security.is_honeypot
        : null;

  const mintableFlag =
    typeof attrs.mintable === "boolean"
      ? attrs.mintable
      : typeof security.mintable === "boolean"
        ? security.mintable
        : null;

  const freezableFlag =
    typeof attrs.freezable === "boolean"
      ? attrs.freezable
      : typeof security.freezable === "boolean"
        ? security.freezable
        : null;

  return {
    mint: toStringOrNull(attrs.address) ?? stripSolanaPrefix(data.id) ?? fallbackMint ?? "",
    gtScore: toNumberOrNull(attrs.gt_score),
    top10HoldersPct: top10,
    devHoldingPct: devPct,
    isHoneypot,
    mintableFlag,
    freezableFlag,
    categories: Array.isArray(attrs.categories)
      ? attrs.categories.filter((c): c is string => typeof c === "string")
      : [],
    websites: Array.isArray(attrs.websites)
      ? attrs.websites.filter((w): w is string => typeof w === "string")
      : [],
    twitterHandle: toStringOrNull(attrs.twitter_handle),
    description: toStringOrNull(attrs.description),
  };
}

/**
 * Pure parser for `GET /api/v2/networks/solana/trending_pools?page=1`
 * Extracts base token mint by stripping `solana_` prefix from `relationships.base_token.data.id`.
 */
export function parseTrendingPoolsResponse(payload: unknown): TrendingSolanaToken[] {
  const root = (payload ?? {}) as Record<string, unknown>;
  const dataList = Array.isArray(root.data) ? (root.data as Record<string, unknown>[]) : [];
  const includedList = Array.isArray(root.included) ? (root.included as Record<string, unknown>[]) : [];

  const tokenImageMap = new Map<string, { symbol?: string; name?: string; imageUrl?: string }>();
  for (const item of includedList) {
    if (item && item.type === "token" && typeof item.id === "string") {
      const tAttrs = (item.attributes ?? {}) as Record<string, unknown>;
      tokenImageMap.set(item.id, {
        symbol: toStringOrNull(tAttrs.symbol) ?? undefined,
        name: toStringOrNull(tAttrs.name) ?? undefined,
        imageUrl: toStringOrNull(tAttrs.image_url) ?? undefined,
      });
    }
  }

  const seenMints = new Set<string>();
  const results: TrendingSolanaToken[] = [];

  for (const pool of dataList) {
    const attrs = (pool.attributes ?? {}) as Record<string, unknown>;
    const rels = (pool.relationships ?? {}) as Record<string, Record<string, Record<string, unknown>>>;
    const baseTokenId = toStringOrNull(rels?.base_token?.data?.id);
    const baseMint = stripSolanaPrefix(baseTokenId);
    if (!baseMint || seenMints.has(baseMint)) continue;
    seenMints.add(baseMint);

    const poolName = toStringOrNull(attrs.name) ?? "Pool";
    const pairLeft = poolName.split("/")[0]?.trim() || "TOKEN";
    const tokenMeta = baseTokenId ? tokenImageMap.get(baseTokenId) : undefined;
    const dexId = toStringOrNull(rels?.dex?.data?.id) ?? "solana";
    const volumeObj = (attrs.volume_usd ?? {}) as Record<string, unknown>;
    const changeObj = (attrs.price_change_percentage ?? {}) as Record<string, unknown>;

    results.push({
      mint: baseMint,
      symbol: tokenMeta?.symbol ?? pairLeft,
      name: tokenMeta?.name ?? pairLeft,
      poolName,
      dexName: formatDexName(dexId),
      priceUsd: toNumberOrNull(attrs.base_token_price_usd),
      priceChange24hPct: toNumberOrNull(changeObj.h24),
      reserveUsd: toNumberOrZero(attrs.reserve_in_usd),
      volume24hUsd: toNumberOrZero(volumeObj.h24),
      imageUrl: tokenMeta?.imageUrl ?? null,
    });
  }

  return results;
}

/**
 * Pure parser for `GET /api/v3/simple/token_price/solana`
 */
export function parseSimpleTokenPriceResponse(
  payload: unknown,
  mint: string,
): { usd: number | null; usd24hChange: number | null } {
  const root = (payload ?? {}) as Record<string, unknown>;
  const entry = (root[mint] ?? root[mint.toLowerCase()] ?? {}) as Record<string, unknown>;
  return {
    usd: toNumberOrNull(entry.usd),
    usd24hChange: toNumberOrNull(entry.usd_24h_change),
  };
}

/**
 * Pure parser for `GET /api/v2/networks/solana/pools/{poolAddress}/trades`
 */
export function parsePoolTradesResponse(payload: unknown): RecentPoolTrade[] {
  const root = (payload ?? {}) as Record<string, unknown>;
  const list = Array.isArray(root.data) ? (root.data as Record<string, unknown>[]) : [];

  return list.slice(0, 12).map((item) => {
    const attrs = (item.attributes ?? {}) as Record<string, unknown>;
    const kindRaw = toStringOrNull(attrs.kind)?.toLowerCase();
    return {
      txHash: toStringOrNull(attrs.tx_hash) ?? "",
      kind: kindRaw === "sell" ? "sell" : "buy",
      volumeUsd: toNumberOrZero(attrs.volume_in_usd),
      timestamp: toStringOrNull(attrs.block_timestamp) ?? "",
    };
  });
}

export async function fetchGeckoTokenWithPools(mint: string): Promise<GeckoTokenMarketData> {
  const cacheKey = `token:${mint}`;
  const cached = readCache<GeckoTokenMarketData>(cacheKey);
  if (cached) return cached;

  const raw = await enqueueGtRequest(() =>
    fetchJsonWithRetry<unknown>(
      `${GT_BASE}/networks/solana/tokens/${encodeURIComponent(mint)}?include=top_pools`,
    ),
  );
  const parsed = parseGeckoTokenResponse(raw, mint);
  writeCache(cacheKey, parsed);
  return parsed;
}

export async function fetchGeckoTokenInfo(mint: string): Promise<GeckoTokenSecurityInfo> {
  const cacheKey = `info:${mint}`;
  const cached = readCache<GeckoTokenSecurityInfo>(cacheKey);
  if (cached) return cached;

  const raw = await enqueueGtRequest(() =>
    fetchJsonWithRetry<unknown>(
      `${GT_BASE}/networks/solana/tokens/${encodeURIComponent(mint)}/info`,
    ),
  );
  const parsed = parseGeckoInfoResponse(raw, mint);
  writeCache(cacheKey, parsed);
  return parsed;
}

export async function fetchTrendingSolanaTokens(): Promise<TrendingSolanaToken[]> {
  const cacheKey = "trending:solana:p1";
  const cached = readCache<TrendingSolanaToken[]>(cacheKey);
  if (cached) return cached;

  const raw = await enqueueGtRequest(() =>
    fetchJsonWithRetry<unknown>(
      `${GT_BASE}/networks/solana/trending_pools?page=1&include=base_token`,
    ),
  );
  const parsed = parseTrendingPoolsResponse(raw);
  writeCache(cacheKey, parsed);
  return parsed;
}

export async function fetchSimpleTokenPrice(
  mint: string,
  apiKeyConfig?: ApiKeyConfig | null,
): Promise<{ usd: number | null; usd24hChange: number | null }> {
  const cacheKey = `simple:${mint}`;
  const cached = readCache<{ usd: number | null; usd24hChange: number | null }>(cacheKey);
  if (cached) return cached;

  const hasKey = Boolean(apiKeyConfig && apiKeyConfig.key.trim().length > 0);
  const baseUrl = hasKey && apiKeyConfig?.tier === "pro" ? CG_PRO_BASE : CG_FREE_BASE;
  const headers: Record<string, string> = {};
  if (hasKey && apiKeyConfig) {
    headers[apiKeyConfig.tier === "pro" ? "x-cg-pro-api-key" : "x-cg-demo-api-key"] =
      apiKeyConfig.key.trim();
  }

  const raw = await fetchJsonWithRetry<unknown>(
    `${baseUrl}/simple/token_price/solana?contract_addresses=${encodeURIComponent(mint)}&vs_currencies=usd&include_24hr_change=true`,
    { headers },
  );
  const parsed = parseSimpleTokenPriceResponse(raw, mint);
  writeCache(cacheKey, parsed);
  return parsed;
}

export async function fetchPoolTradesOptional(poolAddress: string): Promise<RecentPoolTrade[]> {
  if (!poolAddress) return [];
  const cacheKey = `trades:${poolAddress}`;
  const cached = readCache<RecentPoolTrade[]>(cacheKey);
  if (cached) return cached;

  try {
    const raw = await fetchJsonWithRetry<unknown>(
      `${GT_BASE}/networks/solana/pools/${encodeURIComponent(poolAddress)}/trades`,
      { timeoutMs: 8_000 },
    );
    const parsed = parsePoolTradesResponse(raw);
    writeCache(cacheKey, parsed);
    return parsed;
  } catch {
    return [];
  }
}
