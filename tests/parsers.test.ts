import { describe, expect, it } from "vitest";
import {
  parseGeckoInfoResponse,
  parseGeckoTokenResponse,
  parsePoolTradesResponse,
  parseSimpleTokenPriceResponse,
  parseTrendingPoolsResponse,
  stripSolanaPrefix,
} from "../src/services/coingecko";
import {
  parseSolanaAccountInfo,
  SPL_TOKEN_PROGRAM_ID,
  TOKEN_2022_PROGRAM_ID,
  WRAPPED_SOL_MINT,
} from "../src/services/solanaRpc";

describe("CoinGecko & GeckoTerminal pure parsers", () => {
  it("strips solana_ prefix from entity IDs", () => {
    expect(stripSolanaPrefix("solana_JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN")).toBe(
      "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN",
    );
    expect(stripSolanaPrefix("rawMint123")).toBe("rawMint123");
    expect(stripSolanaPrefix(null)).toBeNull();
  });

  it("parses /tokens/{mint}?include=top_pools accurately", () => {
    const payload = {
      data: {
        id: "solana_DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263",
        type: "token",
        attributes: {
          address: "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263",
          name: "Bonk",
          symbol: "BONK",
          price_usd: "0.000032",
          fdv_usd: "2800000000",
          total_reserve_in_usd: "15200000",
          volume_usd: { h24: "21400000" },
          coingecko_coin_id: "bonk",
        },
      },
      included: [
        {
          id: "solana_PoolSmall",
          type: "pool",
          attributes: {
            address: "PoolSmall",
            name: "BONK / USDC",
            reserve_in_usd: "450000",
            volume_usd: { h24: "120000" },
            price_change_percentage: { h24: "5.2" },
            transactions: { h24: { buys: 300, sells: 250 } },
            pool_created_at: "2023-06-01T00:00:00Z",
          },
          relationships: { dex: { data: { id: "orca-whirlpool" } } },
        },
        {
          id: "solana_PoolBig",
          type: "pool",
          attributes: {
            address: "PoolBig",
            name: "BONK / SOL",
            reserve_in_usd: "3200000",
            volume_usd: { h24: "1900000" },
            price_change_percentage: { h24: "-2.4" },
            transactions: { h24: { buys: 1400, sells: 1100 } },
            pool_created_at: "2023-01-05T00:00:00Z",
          },
          relationships: { dex: { data: { id: "raydium" } } },
        },
      ],
    };

    const parsed = parseGeckoTokenResponse(payload);
    expect(parsed.symbol).toBe("BONK");
    expect(parsed.priceUsd).toBeCloseTo(0.000032, 8);
    expect(parsed.topPools).toHaveLength(2);
    expect(parsed.topPools[0].address).toBe("PoolBig");
    expect(parsed.topPools[0].dexName).toBe("Raydium");
    expect(parsed.totalBuys24h).toBe(1700);
    expect(parsed.totalSells24h).toBe(1350);
    expect(parsed.oldestPoolCreatedAt).toBe("2023-01-05T00:00:00Z");
  });

  it("parses /tokens/{mint}/info holder & honeypot metadata", () => {
    const payload = {
      data: {
        id: "solana_TestMint",
        attributes: {
          gt_score: 78.5,
          is_honeypot: false,
          holders: { distribution_percentage: { top_10: 24.3, developer: 1.5 } },
          categories: ["Meme"],
        },
      },
    };
    const info = parseGeckoInfoResponse(payload);
    expect(info.gtScore).toBe(78.5);
    expect(info.top10HoldersPct).toBe(24.3);
    expect(info.devHoldingPct).toBe(1.5);
    expect(info.isHoneypot).toBe(false);
  });

  it("parses /trending_pools and deduplicates base token mints with solana_ stripped", () => {
    const payload = {
      data: [
        {
          id: "solana_Pool1",
          attributes: {
            name: "POPCAT / SOL",
            base_token_price_usd: "1.42",
            reserve_in_usd: "4500000",
            volume_usd: { h24: "8900000" },
            price_change_percentage: { h24: "14.5" },
          },
          relationships: {
            dex: { data: { id: "raydium" } },
            base_token: { data: { id: "solana_7GCihgDB8fe6KNjn2MYtkzZcRjQy3t9GHdC8uHYmW2hr" } },
          },
        },
        {
          id: "solana_Pool2Dup",
          attributes: {
            name: "POPCAT / USDC",
            base_token_price_usd: "1.41",
            reserve_in_usd: "900000",
            volume_usd: { h24: "1100000" },
            price_change_percentage: { h24: "14.0" },
          },
          relationships: {
            dex: { data: { id: "orca" } },
            base_token: { data: { id: "solana_7GCihgDB8fe6KNjn2MYtkzZcRjQy3t9GHdC8uHYmW2hr" } },
          },
        },
      ],
      included: [
        {
          id: "solana_7GCihgDB8fe6KNjn2MYtkzZcRjQy3t9GHdC8uHYmW2hr",
          type: "token",
          attributes: { symbol: "POPCAT", name: "Popcat", image_url: "https://example.com/popcat.png" },
        },
      ],
    };

    const list = parseTrendingPoolsResponse(payload);
    expect(list).toHaveLength(1);
    expect(list[0].mint).toBe("7GCihgDB8fe6KNjn2MYtkzZcRjQy3t9GHdC8uHYmW2hr");
    expect(list[0].symbol).toBe("POPCAT");
    expect(list[0].imageUrl).toBe("https://example.com/popcat.png");
  });

  it("parses simple token price and pool trades responses", () => {
    const mint = "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN";
    const sp = parseSimpleTokenPriceResponse(
      { [mint]: { usd: 1.12, usd_24h_change: -4.5 } },
      mint,
    );
    expect(sp.usd).toBe(1.12);
    expect(sp.usd24hChange).toBe(-4.5);

    const trades = parsePoolTradesResponse({
      data: [
        { attributes: { tx_hash: "tx1", kind: "buy", volume_in_usd: "320.5", block_timestamp: "2026-01-01T00:00:00Z" } },
        { attributes: { tx_hash: "tx2", kind: "sell", volume_in_usd: "150", block_timestamp: "2026-01-01T00:01:00Z" } },
      ],
    });
    expect(trades).toHaveLength(2);
    expect(trades[0].kind).toBe("buy");
    expect(trades[1].kind).toBe("sell");
  });
});

describe("Solana RPC accountInfo parser", () => {
  it("parses classic SPL mint with revoked authorities", () => {
    const mint = "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN";
    const parsed = parseSolanaAccountInfo(
      mint,
      {
        value: {
          owner: SPL_TOKEN_PROGRAM_ID,
          data: {
            parsed: {
              info: {
                decimals: 6,
                supply: "1000000000000000",
                mintAuthority: null,
                freezeAuthority: null,
                isInitialized: true,
              },
            },
          },
        },
      },
      312000123,
    );

    expect(parsed.exists).toBe(true);
    expect(parsed.tokenStandard).toBe("SPL Token");
    expect(parsed.mintAuthority).toBeNull();
    expect(parsed.freezeAuthority).toBeNull();
    expect(parsed.supplyFormatted).toBe("1,000,000,000");
    expect(parsed.slot).toBe(312000123);
  });

  it("parses Token-2022 extensions including transferFeeConfig bps and permanentDelegate", () => {
    const mint = "2b1kV6DkPAnxd5ixfnxCpjxmKwqjjaYmCZfHsFu24GXo";
    const parsed = parseSolanaAccountInfo(mint, {
      value: {
        owner: TOKEN_2022_PROGRAM_ID,
        data: {
          parsed: {
            info: {
              decimals: 6,
              supply: "500000000000",
              mintAuthority: "MintAuth1111111111111111111111111111111111",
              freezeAuthority: "FrzAuth11111111111111111111111111111111111",
              isInitialized: true,
              extensions: [
                {
                  extension: "permanentDelegate",
                  state: { delegate: "Del111111111111111111111111111111111111111" },
                },
                {
                  extension: "transferFeeConfig",
                  state: {
                    newerTransferFee: { transferFeeBasisPoints: 150, maximumFee: "1000000" },
                  },
                },
                {
                  extension: "transferHook",
                  state: { programId: "Hook11111111111111111111111111111111111111" },
                },
              ],
            },
          },
        },
      },
    });

    expect(parsed.tokenStandard).toBe("Token-2022");
    expect(parsed.hasPermanentDelegate).toBe(true);
    expect(parsed.hasTransferHook).toBe(true);
    expect(parsed.transferFeeBps).toBe(150);
    expect(parsed.extensions).toHaveLength(3);
  });

  it("handles Wrapped SOL and nonexistent accounts cleanly", () => {
    const wsol = parseSolanaAccountInfo(WRAPPED_SOL_MINT, {
      value: {
        owner: SPL_TOKEN_PROGRAM_ID,
        data: { parsed: { info: { decimals: 9, supply: "0", isInitialized: true } } },
      },
    });
    expect(wsol.isWrappedSol).toBe(true);

    const missing = parseSolanaAccountInfo("MissingMint11111111111111111111111111111111", {
      value: null,
    });
    expect(missing.exists).toBe(false);
    expect(missing.error).toContain("not found");
  });
});
