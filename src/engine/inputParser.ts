import type { ResolvedInput } from "../types/mintcheck";

const BASE58_MINT_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const BASE58_CAPTURE_RE = /[1-9A-HJ-NP-Za-km-z]{32,44}/g;

export interface PopularTokenShortcut {
  symbol: string;
  name: string;
  mint: string;
  tag: string;
}

export const POPULAR_SOLANA_TOKENS: Record<string, PopularTokenShortcut> = {
  JUP: {
    symbol: "JUP",
    name: "Jupiter",
    mint: "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN",
    tag: "Clear",
  },
  SOL: {
    symbol: "SOL",
    name: "Wrapped SOL",
    mint: "So11111111111111111111111111111111111111112",
    tag: "Native",
  },
  USDC: {
    symbol: "USDC",
    name: "USD Coin",
    mint: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
    tag: "Regulated",
  },
  BONK: {
    symbol: "BONK",
    name: "Bonk",
    mint: "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263",
    tag: "SPL",
  },
  WIF: {
    symbol: "WIF",
    name: "dogwifhat",
    mint: "EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm",
    tag: "SPL",
  },
  PYUSD: {
    symbol: "PYUSD",
    name: "PayPal USD",
    mint: "2b1kV6DkPAnxd5ixfnxCpjxmKwqjjaYmCZfHsFu24GXo",
    tag: "Token-2022",
  },
  RAY: {
    symbol: "RAY",
    name: "Raydium",
    mint: "4k3Dyjzvzp8eMZWUXbBCjEvwSkkk59S5iCNLY3QrkX6R",
    tag: "SPL",
  },
  POPCAT: {
    symbol: "POPCAT",
    name: "Popcat",
    mint: "7GCihgDB8fe6KNjn2MYtkzZcRjQy3t9GHdC8uHYmW2hr",
    tag: "SPL",
  },
};

const KNOWN_SOL_MINTS = new Set([
  "So11111111111111111111111111111111111111112",
  "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
  "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB",
]);

function extractMintFromUrl(rawInput: string): string | null {
  let url: URL;
  try {
    url = new URL(rawInput.startsWith("http") ? rawInput : `https://${rawInput}`);
  } catch {
    return null;
  }

  const host = url.hostname.toLowerCase();
  const isSupportedHost =
    host.includes("jup.ag") ||
    host.includes("birdeye.so") ||
    host.includes("dexscreener.com") ||
    host.includes("pump.fun") ||
    host.includes("solscan.io") ||
    host.includes("geckoterminal.com") ||
    url.searchParams.has("mint") ||
    url.searchParams.has("outputMint") ||
    url.searchParams.has("inputMint");

  if (!isSupportedHost) return null;

  const explicitParam =
    url.searchParams.get("mint") ??
    url.searchParams.get("outputMint") ??
    url.searchParams.get("inputMint");
  if (explicitParam && BASE58_MINT_RE.test(explicitParam.trim())) {
    return explicitParam.trim();
  }

  // Jupiter swap pairs look like /swap/SOL-<MINT> or /swap/USDC-<MINT>
  if (host.includes("jup.ag")) {
    const swapParts = url.pathname.split("/").flatMap((seg) => seg.split("-"));
    const candidates = swapParts.filter((part) => BASE58_MINT_RE.test(part));
    const nonQuote = candidates.find((c) => !KNOWN_SOL_MINTS.has(c));
    if (nonQuote) return nonQuote;
    if (candidates[0]) return candidates[0];

    const symbolPart = swapParts.find((part) => POPULAR_SOLANA_TOKENS[part.toUpperCase()]);
    if (symbolPart) return POPULAR_SOLANA_TOKENS[symbolPart.toUpperCase()].mint;
  }

  const pathMatches = url.pathname.match(BASE58_CAPTURE_RE) ?? [];
  if (pathMatches.length > 0) {
    const nonQuote = pathMatches.find((m) => !KNOWN_SOL_MINTS.has(m));
    return nonQuote ?? pathMatches[0] ?? null;
  }

  return null;
}

export function resolveMintInput(rawInput: string): ResolvedInput {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return {
      ok: false,
      mint: null,
      resolvedVia: "invalid",
      error: "Paste a Solana mint address, token symbol, or DEX link",
    };
  }

  if (BASE58_MINT_RE.test(trimmed)) {
    return {
      ok: true,
      mint: trimmed,
      resolvedVia: "mint",
    };
  }

  const normalizedSymbol = trimmed.replace(/^\$/, "").toUpperCase();
  const shortcut = POPULAR_SOLANA_TOKENS[normalizedSymbol];
  if (shortcut) {
    return {
      ok: true,
      mint: shortcut.mint,
      resolvedVia: "symbol",
      matchedSymbol: shortcut.symbol,
    };
  }

  if (trimmed.includes(".") || trimmed.includes("/") || trimmed.includes("?")) {
    const fromUrl = extractMintFromUrl(trimmed);
    if (fromUrl) {
      return {
        ok: true,
        mint: fromUrl,
        resolvedVia: "url",
      };
    }
    return {
      ok: false,
      mint: null,
      resolvedVia: "invalid",
      error: "No valid Solana mint address found in that link",
    };
  }

  return {
    ok: false,
    mint: null,
    resolvedVia: "invalid",
    error: "Enter a 32–44 character Solana mint address, a supported symbol (JUP, SOL, USDC, BONK, WIF, PYUSD, RAY, POPCAT), or a Jupiter/Birdeye/DexScreener/Pump.fun/Solscan/GeckoTerminal URL",
  };
}

export function shortenAddress(address: string, head = 4, tail = 4): string {
  if (address.length <= head + tail + 3) return address;
  return `${address.slice(0, head)}...${address.slice(-tail)}`;
}
