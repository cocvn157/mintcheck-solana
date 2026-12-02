import { describe, expect, it } from "vitest";
import { POPULAR_SOLANA_TOKENS, resolveMintInput, shortenAddress } from "../src/engine/inputParser";

describe("resolveMintInput", () => {
  it("accepts a raw valid Solana base58 mint address", () => {
    const res = resolveMintInput("JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN");
    expect(res.ok).toBe(true);
    expect(res.mint).toBe("JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN");
    expect(res.resolvedVia).toBe("mint");
  });

  it("resolves popular symbol shortcuts case-insensitively with optional $", () => {
    expect(resolveMintInput("jup").mint).toBe(POPULAR_SOLANA_TOKENS.JUP.mint);
    expect(resolveMintInput("$pyusd").mint).toBe(POPULAR_SOLANA_TOKENS.PYUSD.mint);
    expect(resolveMintInput("BONK").mint).toBe(POPULAR_SOLANA_TOKENS.BONK.mint);
    expect(resolveMintInput("wif").mint).toBe(POPULAR_SOLANA_TOKENS.WIF.mint);
    expect(resolveMintInput("sol").mint).toBe(POPULAR_SOLANA_TOKENS.SOL.mint);
    expect(resolveMintInput("usdc").mint).toBe(POPULAR_SOLANA_TOKENS.USDC.mint);
    expect(resolveMintInput("ray").mint).toBe(POPULAR_SOLANA_TOKENS.RAY.mint);
    expect(resolveMintInput("popcat").mint).toBe(POPULAR_SOLANA_TOKENS.POPCAT.mint);
  });

  it("extracts target mint from Jupiter swap URLs", () => {
    const url = "https://jup.ag/swap/SOL-2b1kV6DkPAnxd5ixfnxCpjxmKwqjjaYmCZfHsFu24GXo";
    const res = resolveMintInput(url);
    expect(res.ok).toBe(true);
    expect(res.mint).toBe("2b1kV6DkPAnxd5ixfnxCpjxmKwqjjaYmCZfHsFu24GXo");
    expect(res.resolvedVia).toBe("url");
  });

  it("prefers non-quote mint in Jupiter USDC-Token swap URLs", () => {
    const url =
      "https://jup.ag/swap/EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v-DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263";
    const res = resolveMintInput(url);
    expect(res.ok).toBe(true);
    expect(res.mint).toBe("DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263");
  });

  it("extracts mint from Birdeye, DexScreener, Pump.fun, Solscan, and GeckoTerminal URLs", () => {
    const mint = "EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm";
    expect(resolveMintInput(`https://birdeye.so/token/${mint}?chain=solana`).mint).toBe(mint);
    expect(resolveMintInput(`https://dexscreener.com/solana/${mint}`).mint).toBe(mint);
    expect(resolveMintInput(`https://pump.fun/coin/${mint}`).mint).toBe(mint);
    expect(resolveMintInput(`https://solscan.io/token/${mint}`).mint).toBe(mint);
    expect(resolveMintInput(`https://www.geckoterminal.com/solana/tokens/${mint}`).mint).toBe(mint);
  });

  it("extracts mint from query parameter ?mint= or ?outputMint=", () => {
    const mint = "4k3Dyjzvzp8eMZWUXbBCjEvwSkkk59S5iCNLY3QrkX6R";
    expect(resolveMintInput(`https://jup.ag/?outputMint=${mint}`).mint).toBe(mint);
    expect(resolveMintInput(`https://example.com/?mint=${mint}`).mint).toBe(mint);
  });

  it("rejects empty, invalid symbols, or URLs without a Solana mint", () => {
    expect(resolveMintInput("").ok).toBe(false);
    expect(resolveMintInput("   ").ok).toBe(false);
    expect(resolveMintInput("UNKNOWN_TOKEN_XYZ").ok).toBe(false);
    expect(resolveMintInput("https://solscan.io/tx/notamint").ok).toBe(false);
    expect(resolveMintInput("0x1234567890abcdef1234567890abcdef12345678").ok).toBe(false);
  });

  it("formats shortened addresses cleanly", () => {
    expect(shortenAddress("JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN", 4, 4)).toBe("JUPy...DvCN");
    expect(shortenAddress("short", 4, 4)).toBe("short");
  });
});
