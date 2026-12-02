/**
 * Solana Actions / Blinks GET endpoint for inspecting a token mint directly from a wallet/Blink client.
 */

export const config = {
  runtime: "edge",
};

const ACTION_CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, Content-Encoding, Accept-Encoding",
  "Content-Type": "application/json",
};

export default async function handler(request: Request): Promise<Response> {
  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: ACTION_CORS_HEADERS });
  }

  const url = new URL(request.url);
  const mint =
    url.searchParams.get("mint")?.trim() ||
    "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN";

  const payload = {
    type: "action",
    icon: `${url.origin}/coingecko-mark.svg`,
    title: "MintCheck — Solana Token Safety Receipt",
    description: `Inspect Mint Authority, Freeze Authority, Token-2022 extensions, and CoinGecko DEX liquidity for ${mint}.`,
    label: "Open Safety Receipt",
    links: {
      actions: [
        {
          label: "Inspect Mint",
          href: `${url.origin}/?mint=${encodeURIComponent(mint)}`,
        },
        {
          label: "Inspect Custom Mint",
          href: `${url.origin}/?mint={mint}`,
          parameters: [
            {
              name: "mint",
              label: "Paste Solana mint address",
              required: true,
            },
          ],
        },
      ],
    },
  };

  return new Response(JSON.stringify(payload, null, 2), {
    status: 200,
    headers: ACTION_CORS_HEADERS,
  });
}
