import { getPublicSiteCatalog } from "../../../../lib/site-public-api";
import { findPublishedVariant } from "../../../../lib/site-checkout";
import catalogData from "../../../catalog/catalog-products.json";

export const dynamic = "force-dynamic";

const headers = {
  "Cache-Control": "no-store, max-age=0",
  "Pragma": "no-cache",
  "Referrer-Policy": "no-referrer",
  "X-Content-Type-Options": "nosniff",
};

function publicDisplayProduct(product: (typeof catalogData.products)[number]) {
  return {
    sku: product.sku,
    kind: product.kind,
    category: product.category,
    title: product.title,
    species: product.species ?? null,
    dimensions: product.dimensions ?? null,
    lengthM: product.lengthM ?? null,
    lengthLabel: product.lengthLabel ?? null,
    grade: product.grade ?? null,
    unit: product.unit ?? null,
    specs: [...product.specs],
    image: product.image,
  };
}

function publicCatalog(catalog: Awaited<ReturnType<typeof getPublicSiteCatalog>>, mode: "live" | "synthetic") {
  if (catalog.freshness !== "fresh" || (mode !== "live" && mode !== "synthetic")) {
    return { catalog: { ...catalog, items: [] }, products: [] };
  }

  const pairs = catalogData.products.flatMap((product) => {
    const item = findPublishedVariant(catalog.items, product);
    return item ? [{ item, product }] : [];
  });
  const itemMatchCounts = new Map<(typeof catalog.items)[number], number>();
  for (const { item } of pairs) itemMatchCounts.set(item, (itemMatchCounts.get(item) ?? 0) + 1);
  const uniquePairs = pairs.filter(({ item }) => itemMatchCounts.get(item) === 1);

  return {
    catalog: { ...catalog, items: uniquePairs.map(({ item }) => item) },
    products: uniquePairs.map(({ product }) => publicDisplayProduct(product)),
  };
}

export async function GET() {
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
    const catalog = await getPublicSiteCatalog();
    return Response.json({ mode: "live", ...publicCatalog(catalog, "live") }, { headers });
  } catch {
    return Response.json({ error: "catalog_unavailable" }, { status: 503, headers });
  }
}
