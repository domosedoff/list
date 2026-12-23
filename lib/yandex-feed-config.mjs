/**
 * A separate opt-in for read-only Yandex export; it never enables checkout.
 * @param {Record<string, string | undefined>} env
 */
export function goodsConfig(env) {
  const shop = env.LIST_YML_SHOP?.trim();
  const company = env.LIST_YML_COMPANY?.trim();
  const entries = env.LIST_YML_UNIT_SKUS?.split(",").map(s => s.trim()) ?? [];
  if (env.LIST_YML_ENABLED !== "true" || env.LIST_SITE_RETAIL_FEED_ENABLED !== "true"
    || env.LIST_SITE_STOCK_VALIDATION_ENABLED !== "true"
    || !/^[A-Za-z0-9_-]{43}$/u.test(env.LIST_SITE_STOCK_VALIDATION_TOKEN ?? "")
    || !shop || shop.length > 200 || !company || company.length > 200
    || !entries.length || entries.length > 300 || new Set(entries).size !== entries.length
    || entries.some(s => !/^[A-Za-zА-Яа-я0-9.,/\\()[\]=\-]{1,80}$/u.test(s))) return null;
  const generatedApprovals = new Map();
  const rawApprovals = env.LIST_YML_GENERATED_IMAGE_APPROVALS?.split(",").filter(Boolean) ?? [];
  for (const entry of rawApprovals) {
    const separator = entry.lastIndexOf("=");
    const sku = entry.slice(0, separator), hash = entry.slice(separator + 1);
    if (separator < 1 || !entries.includes(sku) || !/^[0-9a-f]{64}$/u.test(hash) || generatedApprovals.has(sku)) return null;
    generatedApprovals.set(sku, hash);
  }
  return { shop, company, approved: new Set(entries), generatedApprovals };
}
