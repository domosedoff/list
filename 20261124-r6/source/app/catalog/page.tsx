import type { Metadata } from "next";
import CatalogBrowser from "./catalog-browser";
import catalogData from "./catalog-products.json";
import styles from "./catalog.module.css";

export const metadata: Metadata = {
  title: "Каталог пиломатериалов — Лиственница",
  description: "Номенклатура склада 41-й км: пиломатериалы и крепёж с отдельными размерами и длинами.",
};

export default function CatalogPage() {
  return (
    <main>
      <section className={`catalog-list page-shell ${styles.catalogPage}`} aria-label="Каталог товаров">
        <CatalogBrowser products={catalogData.products} />
      </section>
    </main>
  );
}
