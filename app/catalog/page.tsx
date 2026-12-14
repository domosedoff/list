import type { Metadata } from "next";
import { resolveBusinessPhone } from "../../lib/business-phone";
import CatalogBrowser from "./catalog-browser";
import { selectCatalogFamilyImages } from "../../lib/site-family-images";
import { getPageContent } from "../../lib/site-content";
import defaults from "../../lib/site-content-defaults.json";
import styles from "./catalog.module.css";

export async function generateMetadata(): Promise<Metadata> {
  const { fields } = await getPageContent();
  return { title: fields["seo.catalogTitle"] ?? defaults["seo.catalogTitle"],
    description: fields["seo.catalogDescription"] ?? defaults["seo.catalogDescription"] };
}

export const dynamic = "force-dynamic";

export default async function CatalogPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [query, content] = await Promise.all([searchParams, getPageContent()]);
  const filter = (key: string) => typeof query[key] === "string" && query[key].length <= 120 ? query[key] : undefined;
  const sku = filter("sku");
  const filters = sku ? { sku } : { task: filter("task"), family: filter("family"), material: filter("material") };
  return (
    <main>
      <section className={`catalog-list page-shell ${styles.catalogPage}`} aria-label="Каталог товаров">
        <CatalogBrowser key={filters.sku || "catalog"} filters={filters} familyImages={selectCatalogFamilyImages(content.images)}
          title={content.fields["catalog.title"]} intro={content.fields["catalog.intro"]}
          phone={resolveBusinessPhone(content.fields["site.phone"])}
          oilPhoto={content.images["catalog.oilCard.photo"]} brushPhoto={content.images["catalog.brushCard.photo"]} />
      </section>
    </main>
  );
}
