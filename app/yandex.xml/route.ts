import { getPublishedContent } from "../../lib/site-content";
import { checkFeedStock, getPublicSiteCatalog } from "../../lib/site-public-api";
import { generateGoods, goodsConfig } from "../../lib/site-yandex-feed";

export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };
let pending: Promise<string | null> | null = null;
let retryAfter = 0;

async function load(config: NonNullable<ReturnType<typeof goodsConfig>>) {
  const [catalog, content] = await Promise.all([getPublicSiteCatalog(), getPublishedContent()]);
  return generateGoods(config, catalog, content.skuImages, checkFeedStock);
}

export async function GET() {
  const config = goodsConfig(process.env);
  if (!config) return new Response(null, { status: 404, headers });
  if (!pending && Date.now() >= retryAfter) {
    retryAfter = Date.now() + 3_000;
    pending = load(config).catch(() => null).finally(() => { pending = null; });
  }
  const xml = await pending;
  if (!xml) return new Response(null, { status: 503, headers: { ...headers, "Retry-After": "60" } });
  return new Response(xml, { headers: { ...headers, "Content-Type": "application/xml; charset=utf-8" } });
}
