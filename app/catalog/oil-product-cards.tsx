"use client";

import Image from "next/image";
import { useState } from "react";
import { businessPhone } from "../../lib/business-phone";
import { resolveOilSelection, type OilPriceRow, type OilSelection } from "./oil-price-list";
import styles from "./catalog.module.css";

const formatPrice = new Intl.NumberFormat("ru-RU");
const initialSelection = { title: "", code: "", pack: "" };

function FinishCard({ rows, brush = false, phone, photo }: { rows: readonly OilPriceRow[]; brush?: boolean; phone: typeof businessPhone; photo?: string }) {
  const [selection, setSelection] = useState<OilSelection>(initialSelection);
  const { row, size, compounds } = resolveOilSelection(rows, selection);
  if (!row || !size) return null;
  const titles = [...new Set(rows.map(({ title }) => title))];

  return (
    <article className={`${styles.productCard} ${styles.finishProduct}`}>
      <div className={styles.productConfiguration}>
        <div className={styles.productMeta}>
          <span className={styles.productKind}>{brush ? "Аксессуары" : "Gnature"}</span>
          {row.code && <span className={styles.sku}>№ {row.code}</span>}
        </div>
        <h3>{brush ? "Кисть для масла" : "Масла и воск Gnature"}</h3>
        {!brush && <div className={styles.selectorGrid}>
          <label>
            <span>Назначение</span>
            <select value={row.title} onChange={(e) => setSelection({ title: e.target.value, code: "", pack: size[0] })} disabled={titles.length < 2}>
              {titles.map((title) => <option key={title}>{title}</option>)}
            </select>
          </label>
          {compounds.length > 1 && <label>
            <span>Состав</span>
            <select value={row.code} onChange={(e) => setSelection({ title: row.title, code: e.target.value, pack: size[0] })}>
              {compounds.map(({ code }) => <option key={code} value={code}>Gnature {code}</option>)}
            </select>
          </label>}
        </div>}
        <div className={styles.lengthPriceRow}>
          <label className={styles.productSelector}>
            <span>{brush ? "Ширина кисти" : "Объём"}</span>
            <select value={size[0]} onChange={(e) => setSelection({ title: row.title, code: row.code, pack: e.target.value })} disabled={row.packages.length < 2}>
              {row.packages.map(([label]) => <option key={label}>{label}</option>)}
            </select>
          </label>
          <div className={styles.variantPrice} aria-live="polite">
            <span>Цена</span>
            <strong>{formatPrice.format(size[1])} ₽</strong>
            <small>{brush ? "за штуку" : "за упаковку"}</small>
          </div>
        </div>
        <a className={styles.finishContact} href={phone.href}>Уточнить наличие и заказать</a>
      </div>
      <figure className={`${styles.productPhoto} ${styles.finishIllustration}`}>
        {photo ? <Image src={photo} alt={brush ? "Кисть для масла" : "Масла и воск Gnature"} width={400} height={300} unoptimized /> : brush ? (
          <svg aria-hidden="true" viewBox="0 0 160 160" fill="none" stroke="currentColor" strokeWidth="4" strokeLinejoin="round" strokeLinecap="round">
            <path d="M56 77h48v24H56zM56 101h48v38H56zM69 111v28m11-28v28m11-28v28M71 77V35a9 9 0 0 1 18 0v42" />
            <circle cx="80" cy="36" r="2" />
          </svg>
        ) : <Image src="/images/finishing-oil.png" alt="" width={400} height={300} sizes="(max-width: 700px) 90vw, 360px" />}
        <figcaption>{photo ? "Фото категории" : "Иллюстрация категории"}</figcaption>
      </figure>
    </article>
  );
}

export function OilProductCards({ rows, phone = businessPhone, oilPhoto, brushPhoto }: { rows: readonly OilPriceRow[]; phone?: typeof businessPhone; oilPhoto?: string; brushPhoto?: string }) {
  const finishes = rows.filter(({ code }) => code);
  const brushes = rows.filter(({ code }) => !code);
  return (
    <div className={styles.finishCatalog}>
      {finishes.length > 0 && <FinishCard rows={finishes} phone={phone} photo={oilPhoto} />}
      {brushes.length > 0 && <FinishCard rows={brushes} phone={phone} photo={brushPhoto} brush />}
      <p className={styles.catalogIntro}>Цены по прайсу. Актуальное наличие подтвердит менеджер.</p>
    </div>
  );
}
