import { getPublishedContent } from "../../lib/site-content";
import { checkFeedStock, getPublicSiteCatalog } from "../../lib/site-public-api";
import { generateGoods, goodsConfig } from "../../lib/site-yandex-feed";
import { createYandexFeedLoader } from "../../lib/yandex-feed-loader.mjs";

export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };
const getFeed = createYandexFeedLoader();

async function load(config: NonNullable<ReturnType<typeof goodsConfig>>) {
  const [catalog, content] = await Promise.all([getPublicSiteCatalog(), getPublishedContent()]);
  let stockExpiry = 0;
  const xml = await generateGoods(config, catalog, content.skuImages, content.skuSeo, async (lines) => {
    const stock = await checkFeedStock(lines);
    stockExpiry = Date.parse(stock.valid_until);
    return stock;
  });
  const validUntil = Math.min(Date.parse(catalog.valid_until ?? ""), stockExpiry);
  return xml && Number.isFinite(validUntil) ? { xml, validUntil } : null;
}

export async function GET() {
  const config = goodsConfig(process.env);
  if (!config) return new Response(null, { status: 404, headers });
  const snapshot = await getFeed(() => load(config));
  if (!snapshot) return new Response(null, { status: 503, headers: { ...headers, "Retry-After": "60" } });
  return new Response(snapshot.xml, { headers: { ...headers, "Content-Type": "application/xml; charset=utf-8" } });
}
