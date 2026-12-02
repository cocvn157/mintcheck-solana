/**
 * Optional serverless CoinGecko proxy for Vercel deployments.
 * Reads process.env.COINGECKO_API_KEY on the server so no key is exposed to clients.
 */

declare const process: { env?: Record<string, string | undefined> } | undefined;

export const config = {
  runtime: "edge",
};

export default async function handler(request: Request): Promise<Response> {
  const reqUrl = new URL(request.url);
  const mint = reqUrl.searchParams.get("mint")?.trim();

  if (!mint || !/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(mint)) {
    return new Response(JSON.stringify({ error: "Invalid Solana mint parameter" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  const apiKey =
    (typeof process !== "undefined" && process?.env?.COINGECKO_API_KEY) || "";

  const upstreamBase = apiKey
    ? "https://api.coingecko.com/api/v3"
    : "https://api.coingecko.com/api/v3";

  const headers: Record<string, string> = { Accept: "application/json" };
  if (apiKey) {
    headers["x-cg-demo-api-key"] = apiKey;
  }

  const upstreamUrl = `${upstreamBase}/simple/token_price/solana?contract_addresses=${encodeURIComponent(mint)}&vs_currencies=usd&include_24hr_change=true`;
  const upstreamRes = await fetch(upstreamUrl, { headers });
  const bodyText = await upstreamRes.text();

  return new Response(bodyText, {
    status: upstreamRes.status,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "public, max-age=30, s-maxage=60",
    },
  });
}
