import type { Metadata } from "next";
import CatalogBrowser from "./catalog-browser";
import { selectCatalogFamilyImages } from "../../lib/site-family-images";
import { getPublishedContent } from "../../lib/site-content";
import styles from "./catalog.module.css";

export const metadata: Metadata = {
  title: "Каталог пиломатериалов — Лиственница",
  description: "Каталог пиломатериалов и крепежа с выбором точных размеров, сорта и длины.",
};

export const dynamic = "force-dynamic";

export default async function CatalogPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [query, content] = await Promise.all([searchParams, getPublishedContent()]);
  const filter = (key: string) => typeof query[key] === "string" && query[key].length <= 120 ? query[key] : undefined;
  const filters = { task: filter("task"), family: filter("family"), material: filter("material") };
  return (
    <main>
      <section className={`catalog-list page-shell ${styles.catalogPage}`} aria-label="Каталог товаров">
        <CatalogBrowser filters={filters} familyImages={selectCatalogFamilyImages(content.images)} />
      </section>
    </main>
  );
}
