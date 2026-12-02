import type {
  SolanaMintOnChain,
  TokenExtensionInfo,
  TokenStandard,
} from "../types/mintcheck";

export const DEFAULT_SOLANA_RPC_URL = "https://solana-rpc.publicnode.com";

export const SPL_TOKEN_PROGRAM_ID = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";
export const TOKEN_2022_PROGRAM_ID = "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb";
export const WRAPPED_SOL_MINT = "So11111111111111111111111111111111111111112";

interface RpcResponse<T> {
  jsonrpc: string;
  id: number;
  result?: T;
  error?: { code: number; message: string };
}

function getRpcUrl(): string {
  const envUrl =
    typeof import.meta !== "undefined" &&
    (import.meta as unknown as { env?: Record<string, string | undefined> }).env?.VITE_SOLANA_RPC_URL;
  return envUrl && envUrl.trim().length > 0 ? envUrl.trim() : DEFAULT_SOLANA_RPC_URL;
}

async function rpcCall<T>(method: string, params: unknown[], rpcUrl = getRpcUrl()): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10_000);
  try {
    const res = await fetch(rpcUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method,
        params,
      }),
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`Solana RPC HTTP ${res.status}`);
    }
    const json = (await res.json()) as RpcResponse<T>;
    if (json.error) {
      throw new Error(`Solana RPC error ${json.error.code}: ${json.error.message}`);
    }
    if (json.result === undefined) {
      throw new Error("Solana RPC returned empty result");
    }
    return json.result;
  } finally {
    clearTimeout(timer);
  }
}

function formatTokenSupply(rawSupply: string | null, decimals: number | null): string | null {
  if (!rawSupply || decimals === null || !/^\d+$/.test(rawSupply)) return null;
  try {
    const amount = BigInt(rawSupply);
    if (decimals === 0) return amount.toLocaleString("en-US");
    const divisor = BigInt(10) ** BigInt(decimals);
    const whole = amount / divisor;
    const remainder = amount % divisor;
    if (remainder === 0n) {
      return whole.toLocaleString("en-US");
    }
    const frac = remainder.toString().padStart(decimals, "0").slice(0, 2);
    return `${whole.toLocaleString("en-US")}.${frac}`;
  } catch {
    return rawSupply;
  }
}

function parseExtensionsList(rawExtensions: unknown): {
  extensions: TokenExtensionInfo[];
  transferFeeBps: number;
  hasPermanentDelegate: boolean;
  hasTransferHook: boolean;
  hasMintCloseAuthority: boolean;
} {
  if (!Array.isArray(rawExtensions)) {
    return {
      extensions: [],
      transferFeeBps: 0,
      hasPermanentDelegate: false,
      hasTransferHook: false,
      hasMintCloseAuthority: false,
    };
  }

  const extensions: TokenExtensionInfo[] = [];
  let transferFeeBps = 0;
  let hasPermanentDelegate = false;
  let hasTransferHook = false;
  let hasMintCloseAuthority = false;

  for (const item of rawExtensions) {
    if (!item || typeof item !== "object") continue;
    const ext = item as { extension?: unknown; state?: Record<string, unknown> };
    const name = typeof ext.extension === "string" ? ext.extension : "unknown";
    const state = ext.state ?? {};

    if (name === "permanentDelegate") {
      const delegate = typeof state.delegate === "string" ? state.delegate : null;
      const active = Boolean(delegate);
      if (active) hasPermanentDelegate = true;
      extensions.push({
        name,
        label: "Permanent Delegate",
        riskLevel: active ? "risk" : "clear",
        summary: active
          ? `Delegate ${delegate?.slice(0, 6)}...${delegate?.slice(-4)} can burn or transfer tokens from any holder wallet`
          : "Extension slot present, delegate authority is null",
        delegateAddress: delegate,
      });
    } else if (name === "transferFeeConfig") {
      const newer = (state.newerTransferFee ?? {}) as Record<string, unknown>;
      const older = (state.olderTransferFee ?? {}) as Record<string, unknown>;
      const bpsRaw = newer.transferFeeBasisPoints ?? older.transferFeeBasisPoints ?? 0;
      const bps = typeof bpsRaw === "number" ? bpsRaw : Number(bpsRaw) || 0;
      transferFeeBps = bps;
      const maxFeeRaw = newer.maximumFee ?? older.maximumFee;
      const maxFeeStr = maxFeeRaw !== undefined ? String(maxFeeRaw) : undefined;
      extensions.push({
        name,
        label: "Transfer Fee",
        riskLevel: bps > 500 ? "risk" : bps > 0 ? "caution" : "clear",
        summary:
          bps > 0
            ? `${(bps / 100).toFixed(2)}% protocol fee (${bps} bps) deducted on every transfer`
            : "Transfer fee extension enabled with 0 bps fee currently active",
        transferFeeBps: bps,
        maximumFee: maxFeeStr,
      });
    } else if (name === "transferHook") {
      const programId = typeof state.programId === "string" ? state.programId : null;
      const active = Boolean(programId);
      if (active) hasTransferHook = true;
      extensions.push({
        name,
        label: "Transfer Hook",
        riskLevel: active ? "caution" : "clear",
        summary: active
          ? `Custom hook program ${programId?.slice(0, 6)}...${programId?.slice(-4)} runs on every transfer`
          : "Transfer hook slot present with no active hook program",
        hookProgramId: programId,
      });
    } else if (name === "mintCloseAuthority") {
      const closeAuth = typeof state.closeAuthority === "string" ? state.closeAuthority : null;
      if (closeAuth) hasMintCloseAuthority = true;
      extensions.push({
        name,
        label: "Mint Close Authority",
        riskLevel: closeAuth ? "caution" : "clear",
        summary: closeAuth
          ? `Authority ${closeAuth.slice(0, 6)}...${closeAuth.slice(-4)} can close the mint account when supply is 0`
          : "Close authority is revoked",
        authorityAddress: closeAuth,
      });
    } else if (name === "confidentialTransferMint") {
      extensions.push({
        name,
        label: "Confidential Transfers",
        riskLevel: "clear",
        summary: "Zero-knowledge encrypted transfer amounts supported by Token-2022",
      });
    } else if (name === "metadataPointer" || name === "tokenMetadata") {
      extensions.push({
        name,
        label: name === "metadataPointer" ? "Metadata Pointer" : "Embedded Token Metadata",
        riskLevel: "clear",
        summary: "On-chain Token-2022 metadata standard",
      });
    } else if (name === "defaultAccountState") {
      const accountState = typeof state.accountState === "string" ? state.accountState : "initialized";
      const isFrozenDefault = accountState.toLowerCase() === "frozen";
      extensions.push({
        name,
        label: "Default Account State",
        riskLevel: isFrozenDefault ? "risk" : "clear",
        summary: isFrozenDefault
          ? "New token accounts start frozen until thawed by authority"
          : `New token accounts default to ${accountState}`,
      });
    } else {
      extensions.push({
        name,
        label: name.replace(/([A-Z])/g, " $1").replace(/^./, (c) => c.toUpperCase()),
        riskLevel: "clear",
        summary: "Token-2022 standard extension enabled",
      });
    }
  }

  return {
    extensions,
    transferFeeBps,
    hasPermanentDelegate,
    hasTransferHook,
    hasMintCloseAuthority,
  };
}

/**
 * Pure parser for `getAccountInfo([mint, { encoding: "jsonParsed" }])` RPC result.
 */
export function parseSolanaAccountInfo(
  mint: string,
  rpcResult: unknown,
  slot: number | null = null,
): SolanaMintOnChain {
  const isWrappedSol = mint === WRAPPED_SOL_MINT;
  const result = (rpcResult ?? {}) as { value?: Record<string, unknown> | null };
  const value = result.value;

  if (!value) {
    return {
      mint,
      exists: false,
      isWrappedSol,
      programId: null,
      tokenStandard: "Unknown",
      mintAuthority: null,
      freezeAuthority: null,
      decimals: null,
      supplyRaw: null,
      supplyFormatted: null,
      isInitialized: false,
      extensions: [],
      transferFeeBps: 0,
      hasPermanentDelegate: false,
      hasTransferHook: false,
      hasMintCloseAuthority: false,
      slot,
      fetchedAt: Date.now(),
      error: "Mint account not found on Solana mainnet",
    };
  }

  const owner = typeof value.owner === "string" ? value.owner : null;
  let tokenStandard: TokenStandard = "Unknown";
  if (isWrappedSol) {
    tokenStandard = "SPL Token";
  } else if (owner === TOKEN_2022_PROGRAM_ID) {
    tokenStandard = "Token-2022";
  } else if (owner === SPL_TOKEN_PROGRAM_ID) {
    tokenStandard = "SPL Token";
  }

  const dataObj = (value.data ?? {}) as Record<string, unknown>;
  const parsed = (dataObj.parsed ?? {}) as Record<string, unknown>;
  const info = (parsed.info ?? {}) as Record<string, unknown>;

  const mintAuthority = typeof info.mintAuthority === "string" ? info.mintAuthority : null;
  const freezeAuthority = typeof info.freezeAuthority === "string" ? info.freezeAuthority : null;
  const decimals = typeof info.decimals === "number" ? info.decimals : null;
  const supplyRaw = typeof info.supply === "string" ? info.supply : null;
  const isInitialized = Boolean(info.isInitialized);

  const extParsed = parseExtensionsList(info.extensions);

  return {
    mint,
    exists: true,
    isWrappedSol,
    programId: owner,
    tokenStandard,
    mintAuthority,
    freezeAuthority,
    decimals,
    supplyRaw,
    supplyFormatted: formatTokenSupply(supplyRaw, decimals),
    isInitialized,
    extensions: extParsed.extensions,
    transferFeeBps: extParsed.transferFeeBps,
    hasPermanentDelegate: extParsed.hasPermanentDelegate,
    hasTransferHook: extParsed.hasTransferHook,
    hasMintCloseAuthority: extParsed.hasMintCloseAuthority,
    slot,
    fetchedAt: Date.now(),
  };
}

export async function fetchSolanaSlot(): Promise<number | null> {
  try {
    const slot = await rpcCall<number>("getSlot", []);
    return typeof slot === "number" ? slot : null;
  } catch {
    return null;
  }
}

export async function fetchSolanaMintOnChain(mint: string): Promise<SolanaMintOnChain> {
  const [accountResult, slot] = await Promise.all([
    rpcCall<{ value: Record<string, unknown> | null }>("getAccountInfo", [
      mint,
      { encoding: "jsonParsed" },
    ]),
    fetchSolanaSlot(),
  ]);

  return parseSolanaAccountInfo(mint, accountResult, slot);
}

export async function fetchWalletSolBalance(walletPubkey: string): Promise<{
  lamports: number;
  sol: number;
}> {
  const result = await rpcCall<{ value: number }>("getBalance", [walletPubkey]);
  const lamports = typeof result?.value === "number" ? result.value : 0;
  return {
    lamports,
    sol: lamports / 1_000_000_000,
  };
}
