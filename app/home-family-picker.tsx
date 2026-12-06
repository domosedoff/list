"use client";

import { CatalogFamilyPhoto } from "./catalog/catalog-family-photo";
import type { CatalogFamilyImages } from "../lib/site-family-images";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { useSiteCatalog } from "./site-catalog";
import { familyName } from "./catalog/catalog-taxonomy";
import { filterPublishedProducts } from "../lib/site-checkout";

const sort = (a: string, b: string) => a.localeCompare(b, "ru");

export default function HomeFamilyPicker({ pickerTitle, pickerIntro, catalogTitle, familyImages, children }: {
  pickerTitle: string; pickerIntro: string; catalogTitle: string; familyImages: CatalogFamilyImages; children: ReactNode;
}) {
  const feed = useSiteCatalog();
  const [material, setMaterial] = useState("");
  const products = filterPublishedProducts(feed.products, feed.status, feed.mode, feed.items);
  const species = [...new Set(products.flatMap((product) => product.species ? [product.species] : []))].sort(sort);
  const families = [...new Set(products.map((product) => familyName(product.category)))].sort(sort);
  const pickedFamilies = [...new Set(products.filter((product) => !material || product.species === material)
    .map((product) => familyName(product.category)))].sort(sort);

  return <>
    <section className="page-shell r4-picker" aria-labelledby="r4-picker-title">
      <h2 id="r4-picker-title">{pickerTitle}</h2><p>{pickerIntro}</p>
      <form action="/catalog" method="get">
        <label>Материал<select name="material" value={material} onChange={(event) => setMaterial(event.target.value)}>
          <option value="">Все породы</option>
          {species.map((option) => <option key={option}>{option}</option>)}
        </select></label>
        <label>Профиль / тип<select key={material} name="family"><option value="">Все профили</option>
          {pickedFamilies.map((option) => <option key={option}>{option}</option>)}
        </select></label>
        <button className="button button-dark" type="submit">Показать варианты</button>
      </form>
    </section>
    {children}
    <section className="page-shell r4-families" id="r4-families" aria-labelledby="r4-family-title">
      <div className="r4-section-heading"><h2 id="r4-family-title">{catalogTitle}</h2>
        <Link className="text-link text-link-dark" href="/catalog">Весь каталог →</Link>
      </div>
      {families.length ? <ul>{families.map((name) => {
        return <li key={name}><Link className="r4-family" href={{ pathname: "/catalog", query: { family: name } }}>
          <div>{name} <span aria-hidden="true">↗</span></div>
          <CatalogFamilyPhoto family={name} images={familyImages} />
        </Link></li>;
      })}</ul> : <p role="status">{feed.status === "loading" ? "Загружаем актуальный каталог…" : "Сейчас нет доступных позиций для показа."}</p>}
    </section>
  </>;
}
