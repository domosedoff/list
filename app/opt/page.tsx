import { Breadcrumbs } from "../breadcrumbs";
import type { Metadata } from "next";
import { findPublishedVariant } from "../../lib/site-checkout";
import { getPublicWholesaleCatalog } from "../../lib/site-public-api";
import { correctedLarchName, displayCategory, familyName, isPublicCatalogCategory, sortCatalogFamilies } from "../catalog/catalog-taxonomy";
import products from "../catalog/catalog-products.json";
import CategorySelect from "./category-select";
import styles from "./opt.module.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Оптовый прайс | Лиственница",
  robots: { index: false },
};
const currency = new Intl.NumberFormat("ru-RU", { style: "currency", currency: "RUB" });
const searchTerm = (s?: string | string[]) => typeof s === "string" ? s.trim().slice(0, 120) : "";

export default async function WholesalePage({ searchParams }: {
  searchParams: Promise<{ q?: string | string[]; family?: string | string[] }>;
}) {
  const params = await searchParams;
  const query = searchTerm(params.q);
  const family = searchTerm(params.family);
  const published = await getPublicWholesaleCatalog().catch(() => null);
  const candidates = published?.freshness === "fresh" ? products.products.flatMap((product) => {
    if (!isPublicCatalogCategory(product.category)) return [];
    const item = findPublishedVariant(published.items, product);
    return item ? [{ product, item, family: familyName(product.category) }] : [];
  }) : [];
  const matches = new Map<(typeof candidates)[number]["item"], number>();
  for (const { item } of candidates) matches.set(item, (matches.get(item) ?? 0) + 1);
  const rows = candidates.filter(({ item }) => matches.get(item) === 1);
  const families = [...new Set(rows.map((row) => row.family))].sort(sortCatalogFamilies);
  const terms = query.toLocaleLowerCase("ru-RU").split(/\s+/u).filter(Boolean);
  const filtered = rows.filter(({ product, family: group }) => {
    if (family && group !== family) return false;
    const haystack = correctedLarchName([product.sku, product.title, product.category, product.species,
      product.grade, product.lengthLabel, ...product.specs].join(" ")).toLocaleLowerCase("ru-RU");
    return terms.every((term) => haystack.includes(term));
  }).sort((a, b) => sortCatalogFamilies(a.family, b.family)
    || a.product.title.localeCompare(b.product.title, "ru", { numeric: true }));

  return <main className={`page-shell ${styles.page}`}>
    <Breadcrumbs items={[{ label: "Каталог", href: "/catalog" }, { label: "Оптовый прайс" }]} />
    <p className={styles.label}>Лиственница · для оптовых клиентов</p>
    <h1>Оптовый прайс</h1>
    <p>Позиции в наличии. Цена указана за единицу продажи.</p>
    {published?.freshness !== "fresh" ? <p role="status">Не удалось загрузить актуальные цены. Попробуйте обновить страницу.</p>
      : <>
        <form className={styles.filters} method="get">
          <label>Поиск по материалу, сорту или артикулу<input type="search" name="q" defaultValue={query} maxLength={120} enterKeyHint="search" /></label>
          <label>Категория<CategorySelect key={family} family={family} families={families} /></label>
        </form>
        <p role="status">Позиций: {filtered.length} из {rows.length}</p>
        {filtered.length > 0 ? <div className={styles.tableWrap} role="region" aria-label="Оптовые цены" tabIndex={0}>
          <table><thead><tr><th scope="col">Материал</th><th scope="col">Параметры</th><th scope="col">Артикул</th><th scope="col">Оптовая цена</th></tr></thead>
          <tbody>{filtered.map(({ item, product }) => <tr key={JSON.stringify([item.sku, item.dimensions])}>
            <td><strong>{correctedLarchName(product.title)}</strong><small>{displayCategory(product.category)}</small></td>
            <td>{[product.grade, product.dimensions, product.lengthLabel].filter(Boolean).join(" · ") || "—"}</td>
            <td>{product.sku}</td>
            <td className={styles.amount}>{currency.format(item.price.amount_kopecks / 100)} / {item.price.basis_unit}</td>
          </tr>)}</tbody></table>
        </div> : <p>{query || family ? "Ничего не найдено. Измените условия поиска." : "Сейчас нет позиций с актуальной оптовой ценой."}</p>}
      </>}
  </main>;
}
