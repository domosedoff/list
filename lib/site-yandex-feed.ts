import { findPublishedVariant } from "./site-checkout";
import { isPublicCatalogCategory } from "../app/catalog/catalog-taxonomy";
import data from "../app/catalog/catalog-products.json";
import type { PublicSiteCatalog, StockValidationLine } from "./site-public-api";
import { renderYandexGoods } from "./yandex-goods.mjs";
import { goodsConfig } from "./yandex-feed-config.mjs";
import { checkStockBatches } from "./yandex-stock-batches.mjs";
import type { CatalogSeo } from "./site-content";

export { goodsConfig };
const categories = [...new Set(data.products.map(p => p.category))].sort();
const areaUnits = new Set(["м2", "м²", "m2", "m²"]);

export async function generateGoods(config: NonNullable<ReturnType<typeof goodsConfig>>,
  catalog: PublicSiteCatalog, images: Record<string, string> | undefined, seo: Record<string, CatalogSeo> | undefined,
  stockCheck: (lines: StockValidationLine[]) => Promise<{ ok: boolean; checked_at: string; valid_until: string; statusBySku: Record<string, string> }>) {
  if (catalog.freshness !== "fresh" || !images || Date.parse(catalog.valid_until ?? "") <= Date.now()) return null;
  const lines: StockValidationLine[] = [];
  const products = data.products.flatMap(p => {
    if (!config.approved.has(p.sku) || !Object.hasOwn(images, p.sku) || !isPublicCatalogCategory(p.category)
      || (p.kind !== "hardware" && p.kind !== "timber")
      || data.products.filter(row => row.sku === p.sku).length !== 1) return [];
    const item = findPublishedVariant(catalog.items, p);
    if (!item || (p.kind === "hardware" ? !["шт", "уп"].includes(p.unit ?? "") || item.price.basis_unit !== p.unit
      : !areaUnits.has(item.price.basis_unit))) return [];
    const unit = item.price.basis_unit;
    lines.push({ sku: p.sku, dimensions: item.dimensions, quantity: "1", unit });
    const description = seo?.[p.sku]?.description?.trim();
    const title = [...new Set([p.title, p.dimensions, p.lengthLabel, p.grade].filter(Boolean))].join(" · ");
    return [{ ...p, title, unit, categoryId: categories.indexOf(p.category) + 1, categoryName: p.category,
      photo: images[p.sku], exactPhoto: true,
      description: description || [title, "Артикул: " + p.sku, "Единица продажи: " + unit].join(". ") }];
  });
  if (!lines.length) return null;
  const stock = await checkStockBatches(lines, stockCheck);
  if (!stock) return null;
  return renderYandexGoods({ origin: "https://list.complexmedia.ru", shop: config.shop,
    company: config.company, catalog, stock, products });
}
