"use client";

import { CatalogFamilyPhoto } from "./catalog/catalog-family-photo";
import { OilProductCards } from "./catalog/oil-product-cards";
import { oilPriceList } from "./catalog/oil-price-list";
import type { BusinessPhone } from "../lib/business-phone";
import type { CatalogFamilyImages } from "../lib/site-family-images";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { useSiteCatalog } from "./site-catalog";
import { familyName, isPublicCatalogCategory, priorityFamilies, sortCatalogFamilies } from "./catalog/catalog-taxonomy";
import { filterPublishedProducts } from "../lib/site-checkout";

const sort = (a: string, b: string) => a.localeCompare(b, "ru");

export default function HomeFamilyPicker({ pickerTitle, pickerIntro, catalogTitle, familyImages, phone, oilPhoto, brushPhoto, children }: {
  pickerTitle: string; pickerIntro: string; catalogTitle: string; familyImages: CatalogFamilyImages; phone?: BusinessPhone; oilPhoto?: string; brushPhoto?: string; children: ReactNode;
}) {
  const feed = useSiteCatalog();
  const [material, setMaterial] = useState("");
  const [showOil, setShowOil] = useState(false);
  const products = filterPublishedProducts(feed.products, feed.status, feed.mode, feed.items)
    .filter(({ category }) => isPublicCatalogCategory(category));
  const species = [...new Set(products.flatMap((product) => product.species ? [product.species] : []))].sort(sort);
  const families = [...new Set([...priorityFamilies, ...products.map((product) => familyName(product.category))])].sort(sortCatalogFamilies);
  const pickedFamilies = material ? [...new Set(products.filter((product) => product.species === material)
    .map((product) => familyName(product.category)))].sort(sortCatalogFamilies) : families;

  return <>
    <section className="page-shell r4-families" id="r4-families" aria-labelledby="r4-family-title">
      <div className="r4-section-heading"><h2 id="r4-family-title">{catalogTitle}</h2>
        <Link className="text-link text-link-dark" href="/catalog">Весь каталог →</Link>
      </div>
      <ul>{families.map((name) => {
        const tile = <><span className="r4-family-label">{name} <span aria-hidden="true">{name === "Масло" ? (showOil ? "⌃" : "⌄") : "↗"}</span></span>
          <CatalogFamilyPhoto family={name} images={familyImages} /></>;
        return <li key={name}>{name === "Масло"
          ? <button className="r4-family r4-family-toggle" type="button" aria-expanded={showOil} aria-controls="home-oil-cards"
              onClick={() => setShowOil((open) => !open)}>{tile}</button>
          : <Link className="r4-family" href={{ pathname: "/catalog", query: { family: name } }}>{tile}</Link>}</li>;
      })}</ul>
      <div id="home-oil-cards" hidden={!showOil}>
        {showOil && <>
          <OilProductCards rows={oilPriceList} phone={phone} oilPhoto={oilPhoto} brushPhoto={brushPhoto} />
          <Link className="text-link text-link-dark" href={{ pathname: "/catalog", query: { family: "Масло" } }}>Открыть раздел «Масло» в каталоге →</Link>
        </>}
      </div>
    </section>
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
  </>;
}
