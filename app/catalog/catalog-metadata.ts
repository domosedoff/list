import { isCatalogSeoFamilyId, type SiteContent } from "../../lib/site-content";
import defaults from "../../lib/site-content-defaults.json";
import { catalogFamilyVisuals } from "../../lib/site-family-images";
import catalogData from "./catalog-products.json";
import { familyName, isPublicCatalogCategory, priorityFamilies } from "./catalog-taxonomy";

export type CatalogQuery = Record<string, string | string[] | undefined>;

const publicProducts = catalogData.products.filter(({ category }) => isPublicCatalogCategory(category));
const publicSkus = new Set(publicProducts.map(({ sku }) => sku));
const publicFamilies = new Set<string>([...priorityFamilies, ...publicProducts.map(({ category }) => familyName(category))]);
const selectionParams = ["sku", "family", "task", "material"] as const;

export function resolveCatalogMetadata(query: CatalogQuery, { fields, skuSeo }: SiteContent) {
  const general = {
    title: fields["seo.catalogTitle"] ?? defaults["seo.catalogTitle"],
    description: fields["seo.catalogDescription"] ?? defaults["seo.catalogDescription"],
  };
  // Do not reuse per-page SEO for combined filters, duplicate selections, or unknown pages.
  // Non-catalog params such as tracking tags do not change which page is displayed.
  if (selectionParams.filter((key) => query[key] !== undefined).length !== 1) return general;

  let title: string | undefined;
  let description: string | undefined;
  if (typeof query.sku === "string" && query.sku.length <= 120 && publicSkus.has(query.sku)) {
    const seo = skuSeo && Object.hasOwn(skuSeo, query.sku) ? skuSeo[query.sku] : undefined;
    title = seo?.title;
    description = seo?.description;
  } else if (typeof query.family === "string" && query.family.length <= 120) {
    const family = familyName(query.family);
    if (publicFamilies.has(family) && Object.hasOwn(catalogFamilyVisuals, family)) {
      const { id } = catalogFamilyVisuals[family as keyof typeof catalogFamilyVisuals];
      if (isCatalogSeoFamilyId(id)) {
        title = fields[`catalog.${id}.seoTitle`];
        description = fields[`catalog.${id}.seoDescription`];
      }
    }
  }
  return { title: title ?? general.title, description: description ?? general.description };
}
