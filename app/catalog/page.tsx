import type { Metadata } from "next";
import { resolveBusinessPhone } from "../../lib/business-phone";
import CatalogBrowser from "./catalog-browser";
import { selectCatalogFamilyImages } from "../../lib/site-family-images";
import { getPageContent } from "../../lib/site-content";
import { resolveCatalogMetadata, type CatalogQuery } from "./catalog-metadata";
import styles from "./catalog.module.css";

type CatalogPageProps = { searchParams: Promise<CatalogQuery> };

export async function generateMetadata({ searchParams }: CatalogPageProps): Promise<Metadata> {
  const [query, content] = await Promise.all([searchParams, getPageContent()]);
  return resolveCatalogMetadata(query, content);
}

export const dynamic = "force-dynamic";

export default async function CatalogPage({ searchParams }: CatalogPageProps) {
  const [query, content] = await Promise.all([searchParams, getPageContent()]);
  const filter = (key: string) => typeof query[key] === "string" && query[key].length <= 120 ? query[key] : undefined;
  const sku = filter("sku");
  const filters = sku ? { sku } : { task: filter("task"), family: filter("family"), material: filter("material") };
  return (
    <main>
      <section className={`catalog-list page-shell ${styles.catalogPage}`} aria-label="Каталог товаров">
        <CatalogBrowser key={filters.sku || "catalog"} filters={filters} familyImages={selectCatalogFamilyImages(content.images)}
          title={content.fields["catalog.title"]} intro={content.fields["catalog.intro"]}
          phone={resolveBusinessPhone(content.fields["site.phone"])} />
      </section>
    </main>
  );
}
