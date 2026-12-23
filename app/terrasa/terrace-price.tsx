"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { formatSiteMoney } from "../../lib/site-line-pricing";
import { findPublishedVariant } from "../../lib/site-checkout";
import { useSiteCatalog } from "../site-catalog";
import styles from "./terrace.module.css";

const profiles = {
  "Палубная доска": "Гладкая",
  "Террасная доска": "Вельвет",
} as const;
const pageSize = 8;
const catalogHref = "/catalog?task=terrace";

function TerracePriceList() {
  const feed = useSiteCatalog();
  const [profile, setProfile] = useState("");
  const [expanded, setExpanded] = useState(false);
  const prices = useMemo(() => feed.status === "fresh" && feed.mode === "live" ? feed.products.flatMap((product) => {
    if (product.kind !== "timber" || !Object.hasOwn(profiles, product.category)) return [];
    const item = findPublishedVariant(feed.items, product);
    return item ? [{ product, price: item.price }] : [];
  }) : [], [feed.status, feed.mode, feed.products, feed.items]);
  const visible = profile ? prices.filter(({ product }) => product.category === profile) : prices;

  if (feed.status === "loading") return <p role="status">Загружаем актуальные цены…</p>;
  if (feed.status !== "fresh" || feed.mode !== "live") return <div className={styles.priceEmpty}>
    <p role="status">Не удалось обновить прайс. Цены можно уточнить у менеджера.</p>
    <button type="button" className="button button-outline" onClick={feed.refresh}>Повторить</button>
    <a className={styles.sectionLink} href="#contact">Связаться с менеджером</a>
  </div>;
  if (!prices.length) return <p role="status">Сейчас нет опубликованных цен на эту доску. <a href="#contact">Запросить расчёт</a></p>;

  return <div className={styles.priceList}>
    <div className={styles.priceTools}>
      <label>Профиль <select value={profile} onChange={(event) => { setProfile(event.target.value); setExpanded(false); }}>
        <option value="">Все профили</option>
        {Object.entries(profiles).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
      </select></label>
      <Link className={styles.sectionLink} href={catalogHref}>Открыть каталог <span aria-hidden="true">↗</span></Link>
    </div>
    {visible.length ? <table className={styles.priceTable} aria-label="Актуальные цены на террасную доску">
      <thead><tr><th scope="col">Профиль</th><th scope="col">Размер и сорт</th><th scope="col">Цена</th></tr></thead>
      <tbody>{(expanded ? visible : visible.slice(0, pageSize)).map(({ product, price }) => <tr key={product.sku}>
        <th scope="row">
          <Link href={`/catalog?sku=${encodeURIComponent(product.sku)}`}>{profiles[product.category as keyof typeof profiles]}</Link>
          {product.species && <small>{product.species}</small>}
        </th>
        <td>{product.dimensions}{product.lengthLabel && <small>{product.lengthLabel}</small>}
          {product.grade && <small>Сорт {product.grade}</small>}</td>
        <td><strong>{formatSiteMoney(price.amount_kopecks)}</strong><small>за {price.basis_unit === "м2" ? "м²" : price.basis_unit}</small></td>
      </tr>)}</tbody>
    </table> : <p role="status">Для этого профиля пока нет опубликованных цен.</p>}
    {visible.length > pageSize && <button type="button" className="button button-outline" aria-expanded={expanded}
      onClick={() => setExpanded((value) => !value)}>{expanded ? "Свернуть список" : `Показать все цены (${visible.length})`}</button>}
  </div>;
}

export default function TerracePrice() {
  const host = useRef<HTMLDivElement>(null);
  const [opened, setOpened] = useState(false);
  useEffect(() => {
    const disclosure = host.current?.closest("details");
    if (!disclosure) return;
    const activate = () => { if (disclosure.open) setOpened(true); };
    disclosure.addEventListener("toggle", activate);
    activate();
    return () => disclosure.removeEventListener("toggle", activate);
  }, []);

  return <div ref={host}>
    {opened ? <TerracePriceList /> : <noscript><a href={catalogHref}>Посмотреть цены в каталоге</a>.</noscript>}
  </div>;
}
