import { getPublishedContent } from "../../../../lib/site-content";
import { correctedLarchName, isPublicCatalogCategory } from "../../../catalog/catalog-taxonomy";
import { randomBytes } from "node:crypto";
import { getPublicSiteCatalog, PublicSiteApiError } from "../../../../lib/site-public-api";
import { findPublishedVariant } from "../../../../lib/site-checkout";
import catalogData from "../../../catalog/catalog-products.json";

export const dynamic = "force-dynamic";

const headers = {
  "Cache-Control": "no-store, max-age=0",
  "Pragma": "no-cache",
  "Referrer-Policy": "no-referrer",
  "X-Content-Type-Options": "nosniff",
};

function publicDisplayProduct(product: (typeof catalogData.products)[number], skuImages?: Record<string, string>) {
  const photo = skuImages && Object.hasOwn(skuImages, product.sku) ? skuImages[product.sku] : null;
  return {
    sku: product.sku,
    kind: product.kind,
    category: product.category,
    title: correctedLarchName(product.title),
    species: product.species ? correctedLarchName(product.species) : null,
    dimensions: product.dimensions ?? null,
    lengthM: product.lengthM ?? null,
    lengthLabel: product.lengthLabel ?? null,
    grade: product.grade ?? null,
    unit: product.unit ?? null,
    specs: [...product.specs],
    ...(photo ? { photo } : {}),
  };
}

function publicCatalog(catalog: Awaited<ReturnType<typeof getPublicSiteCatalog>>, mode: "live" | "synthetic", skuImages?: Record<string, string>) {
  if (catalog.freshness !== "fresh" || (mode !== "live" && mode !== "synthetic")) {
    return { catalog: { ...catalog, items: [] }, products: [] };
  }

  const pairs = catalogData.products.flatMap((product) => {
    if (!isPublicCatalogCategory(product.category)) return [];
    const item = findPublishedVariant(catalog.items, product);
    return item ? [{ item, product }] : [];
  });
  const itemMatchCounts = new Map<(typeof catalog.items)[number], number>();
  for (const { item } of pairs) itemMatchCounts.set(item, (itemMatchCounts.get(item) ?? 0) + 1);
  const uniquePairs = pairs.filter(({ item }) => itemMatchCounts.get(item) === 1);

  return {
    catalog: { ...catalog, items: uniquePairs.map(({ item }) => ({ ...item, name: correctedLarchName(item.name) })) },
    products: uniquePairs.map(({ product }) => publicDisplayProduct(product, skuImages)),
  };
}

export async function GET() {
  const check = randomBytes(6).toString("hex");
  const started = Date.now();
  const responseHeaders = { ...headers, "X-Catalog-Check": check };
  try {
    if (process.env.NODE_ENV === "development" && process.env.LIST_SITE_SYNTHETIC_FIXTURE === "all") {
      const { syntheticSiteCatalogPreview } = await import("../../../../lib/site-public-preview-fixture");
      const catalog = syntheticSiteCatalogPreview();
      return Response.json({ mode: "synthetic", ...publicCatalog(catalog, "synthetic") }, { headers });
    }
    if (process.env.NODE_ENV === "development" && process.env.LIST_SITE_SYNTHETIC_FIXTURE === "true") {
      const { syntheticSiteRetailPreview } = await import("../../../../lib/site-public-preview-fixture");
      const catalog = syntheticSiteRetailPreview();
      return Response.json({ mode: "synthetic", ...publicCatalog(catalog, "synthetic") }, { headers });
    }
    const [catalog, content] = await Promise.all([getPublicSiteCatalog(), getPublishedContent()]);
    const elapsedMs = Date.now() - started;
    if (catalog.freshness !== "fresh" || elapsedMs > 2_000) {
      console.warn("[catalog]", { check, status: catalog.freshness, elapsedMs });
    }
    return Response.json({ mode: "live", ...publicCatalog(catalog, "live", content.skuImages) }, { headers: responseHeaders });
  } catch (error) {
    const reason = error instanceof PublicSiteApiError ? error.code : "catalog_unavailable";
    console.warn("[catalog]", { check, status: reason, elapsedMs: Date.now() - started });
    return Response.json({ error: "catalog_unavailable" }, { status: 503, headers: responseHeaders });
  }
}
