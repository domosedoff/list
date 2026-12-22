import type { Metadata } from "next";
import CatalogBrowser from "./catalog-browser";
import catalogData from "./catalog-products.json";
import { buildCatalogNavigation } from "./catalog-taxonomy";
import styles from "./catalog.module.css";

export const metadata: Metadata = {
  title: "Каталог пиломатериалов — Лиственница",
  description: "Каталог пиломатериалов и крепежа с выбором точных размеров, сорта и длины.",
};

export default function CatalogPage() {
  const navigation = buildCatalogNavigation(catalogData.products);
  return (
    <main>
      <section className={`catalog-list page-shell ${styles.catalogPage}`} aria-label="Каталог товаров">
        <CatalogBrowser navigation={navigation} />
      </section>
    </main>
  );
}
