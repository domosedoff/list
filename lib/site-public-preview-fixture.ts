import previewVariants from "./site-public-preview-variants.json";

const sampleVariant = previewVariants.find((variant) => variant.kind === "timber") ?? previewVariants[0];

/** Development-only retail-price preview. It contains no stock or validator result. */
export function syntheticSiteRetailPreview() {
  if (!sampleVariant) throw new Error("synthetic_preview_variant_missing");
  const asOf = new Date().toISOString();
  const validUntil = new Date(Date.now() + 30_000).toISOString();
  return {
    freshness: "fresh" as const,
    as_of: asOf,
    valid_until: validUntil,
    items: [{
      sku: sampleVariant.sku,
      name: `Синтетический вариант ${sampleVariant.sku}`,
      dimensions: sampleVariant.dimensions,
      price: {
        amount_kopecks: 123450,
        currency: "RUB" as const,
        basis_unit: sampleVariant.base_uom,
        updated_at: asOf,
      },
    }],
  };
}

/** Local-only UI fixture for the current 267 identities; every price is synthetic. */
export function syntheticSiteCatalogPreview() {
  const asOf = new Date().toISOString();
  const validUntil = new Date(Date.now() + 30 * 60_000).toISOString();
  return {
    freshness: "fresh" as const,
    as_of: asOf,
    valid_until: validUntil,
    items: previewVariants.map((variant) => ({
      sku: variant.sku,
      name: `Синтетический вариант ${variant.sku}`,
      dimensions: variant.dimensions,
      price: {
        amount_kopecks: 123450,
        currency: "RUB" as const,
        basis_unit: variant.base_uom,
        updated_at: asOf,
      },
    })),
  };
}
