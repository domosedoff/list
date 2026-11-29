/** Development-only retail-price preview. It contains no stock or validator result. */
export function syntheticSiteRetailPreview() {
  const asOf = new Date().toISOString();
  const validUntil = new Date(Date.now() + 30_000).toISOString();
  return {
    freshness: "fresh" as const,
    as_of: asOf,
    valid_until: validUntil,
    items: [{
      sku: "41KM-0015",
      name: "Синтетический вариант 41KM-0015",
      dimensions: [
        { key: "length", value: "3", unit: "m" },
        { key: "thickness", value: "50", unit: "mm" },
        { key: "width", value: "50", unit: "mm" },
      ],
      price: {
        amount_kopecks: 123450,
        currency: "RUB" as const,
        basis_unit: "м²",
        updated_at: asOf,
      },
    }],
  };
}
