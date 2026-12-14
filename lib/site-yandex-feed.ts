import { findPublishedVariant } from "./site-checkout";
import { isPublicCatalogCategory } from "../app/catalog/catalog-taxonomy";
import data from "../app/catalog/catalog-products.json";
import type { PublicSiteCatalog, StockValidationLine } from "./site-public-api";
import { renderYandexGoods } from "./yandex-goods.mjs";

export function goodsConfig(env: Record<string, string | undefined>) {
  const shop = env.LIST_YML_SHOP?.trim();
  const company = env.LIST_YML_COMPANY?.trim();
  const approved = new Set(env.LIST_YML_UNIT_SKUS?.split(",").map(s => s.trim()).filter(Boolean));
  if (env.LIST_YML_ENABLED !== "true" || env.LIST_SITE_CHECKOUT_ENABLED !== "true"
    || !/^[\w.-]{1,80}$/u.test(env.LIST_SITE_CONSENT_POLICY_VERSION ?? "")
    || !shop || !company || !approved.size || approved.size > 100) return null;
  return { shop, company, approved };
}

export async function generateGoods(config: NonNullable<ReturnType<typeof goodsConfig>>,
  catalog: PublicSiteCatalog, images: Record<string, string> | undefined,
  stockCheck: (lines: StockValidationLine[]) => Promise<unknown>) {
  if (catalog.freshness !== "fresh" || !images || Date.parse(catalog.valid_until ?? "") <= Date.now()) return null;
  const lines: StockValidationLine[] = [];
  const products = data.products.flatMap(p => {
    if (!config.approved.has(p.sku) || !Object.hasOwn(images, p.sku) || p.kind !== "hardware"
      || p.category !== "Крепёж" || !isPublicCatalogCategory(p.category) || !p.unit || !["шт", "уп"].includes(p.unit)
      || data.products.filter(row => row.sku === p.sku).length !== 1) return [];
    const item = findPublishedVariant(catalog.items, p);
    if (!item || item.price.basis_unit !== p.unit) return [];
    lines.push({ sku: p.sku, dimensions: item.dimensions, quantity: "1", unit: p.unit });
    return [{ ...p, categoryId: 1, categoryName: p.category, photo: images[p.sku], exactPhoto: true,
      description: [p.title, "Артикул: " + p.sku, "Единица продажи: " + p.unit].join(". ") }];
  });
  if (!lines.length) return null;
  const stock = await stockCheck(lines);
  return renderYandexGoods({ origin: "https://list.complexmedia.ru", shop: config.shop,
    company: config.company, catalog, stock, products });
}
