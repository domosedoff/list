"use client";

import Link from "next/link";
import { Fragment, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { cartSnapshotForClient, cartSnapshotForServer, subscribeCart, saveCart, type CartLine } from "./cart-storage";
import { catalogTasks, catalogSubtype, displayCategory, familyName, groupCatalogProfiles, groupCatalogSubtypes, matchesCatalogSelection, priorityFamilies, sortCatalogFamilies, type CatalogTask } from "./catalog-taxonomy";
import { useSiteCatalog, type SiteCatalogProduct } from "../site-catalog";
import { filterPublishedProducts, findPublishedVariant } from "../../lib/site-checkout";
import type { PublicSiteCatalogItem } from "../../lib/site-public-api";
import { CatalogFamilyPhoto } from "./catalog-family-photo";
import type { CatalogFamilyImages } from "../../lib/site-family-images";
import { photosForVariant } from "./variant-photos";
import { generatedProductImage } from "../../lib/generated-product-images.mjs";
import styles from "./catalog.module.css";
import { businessPhone } from "../../lib/business-phone";
import { gnaturePalette, toneCode, tones, type Tone } from "../finishing/colors";
import { ToneSample } from "../finishing/tone-sample";
import { Breadcrumbs } from "../breadcrumbs";
import { calculateLinePricing, formatSiteMoney, isLinearPriceUnit, widthInMillimeters } from "../../lib/site-line-pricing";
const finishOptions = ["Шлифовка", "Масло", "Брашировка", "Покраска"] as const;

type CatalogProduct = SiteCatalogProduct;
type ProductProfile = {
  key: string;
  category: string;
  kind: string;
  variants: CatalogProduct[];
};

function normalize(value: string) {
  return value.toLocaleLowerCase("ru-RU").replace(/ё/g, "е").replace(/\s+/g, " ").trim();
}

function formatQuantity(value: number) {
  return new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 3 }).format(value);
}

function roundQuantity(value: number) {
  return Number(value.toFixed(3));
}

function sameGrade(left: string | null | undefined, right: string | null | undefined) {
  return (left ?? "") === (right ?? "");
}

function closestVariant(candidates: CatalogProduct[], current: CatalogProduct, preserve: Array<"dimensions" | "grade" | "lengthM">) {
  return [...candidates].sort((left, right) => {
    for (const field of preserve) {
      const leftMatches = field === "grade" ? sameGrade(left.grade, current.grade) : left[field] === current[field];
      const rightMatches = field === "grade" ? sameGrade(right.grade, current.grade) : right[field] === current[field];
      if (leftMatches !== rightMatches) return leftMatches ? -1 : 1;
    }
    return left.sku.localeCompare(right.sku, "en");
  })[0];
}

function ProductProfileCard({
  profile,
  onAdd,
  feedItems,
  feedStatus,
}: {
  profile: ProductProfile;
  onAdd: (line: Omit<CartLine, "id">) => void;
  feedItems: PublicSiteCatalogItem[];
  feedStatus: "loading" | "fresh" | "stale" | "error";
}) {
  const variants = profile.variants;
  const [addedKey, setAddedKey] = useState("");
  const [selectedSku, setSelectedSku] = useState(variants[0]?.sku ?? "");
  const [measurementChoice, setMeasurementChoice] = useState<"linear" | "area" | null>(null);
  const [quantityInput, setQuantityInput] = useState("1");
  const [finishes, setFinishes] = useState<Array<(typeof finishOptions)[number]>>([]);
  const [toneId, setToneId] = useState<Tone[0] | null>(null);
  const family = familyName(profile.category);
  const hasFinishes = profile.kind === "timber" && (family === "Планкен" || family === "Палубная / террасная доска");
  const oilSelected = hasFinishes && finishes.includes("Масло");
  const selectedTone = oilSelected ? tones.find(([id]) => id === toneId) : undefined;
  const selected = variants.find((variant) => variant.sku === selectedSku) ?? variants[0];

  useEffect(() => {
    if (!variants.some((variant) => variant.sku === selectedSku)) {
      setSelectedSku(variants[0]?.sku ?? "");
    }
  }, [selectedSku, variants]);

  if (!selected) return null;

  const feedItem = findPublishedVariant(feedItems, selected);
  const measurement = measurementChoice ?? (feedItem && isLinearPriceUnit(feedItem.price.basis_unit) ? "linear" : "area");
  const photos = feedStatus === "fresh" && feedItem ? photosForVariant(selected, variants) : [];
  const generatedImage = !photos.length && feedStatus === "fresh" && feedItem ? generatedProductImage(selected) : null;
  const klyaymerIllustration = !photos.length && feedStatus === "fresh" && feedItem
    && (selected.sku === "41KM-0013" || selected.sku === "41KM-0014");

  const speciesOptions = [...new Set(variants.map((variant) => variant.species ?? "").filter(Boolean))].sort((a, b) => a.localeCompare(b, "ru", { numeric: true }));
  const selectedSpecies = selected.species ?? "";
  const speciesVariants = variants.filter((variant) => (variant.species ?? "") === selectedSpecies);
  const dimensions = [...new Set(speciesVariants.map((variant) => variant.dimensions).filter((value): value is string => Boolean(value)))].sort((a, b) => a.localeCompare(b, "ru", { numeric: true }));
  const grades = [...new Set(speciesVariants.filter((variant) => variant.dimensions === selected.dimensions).map((variant) => variant.grade ?? ""))].sort((a, b) => a.localeCompare(b, "ru", { numeric: true }));
  const lengths = [...new Map(
    speciesVariants
      .filter((variant) => variant.dimensions === selected.dimensions && sameGrade(variant.grade, selected.grade))
      .map((variant) => [variant.lengthM, variant.lengthLabel ?? `${variant.lengthM} м`]),
  )].sort(([left], [right]) => Number(left) - Number(right));
  const isTimber = selected.kind === "timber";
  const lengthM = selected.lengthM ?? 0;
  const widthMm = widthInMillimeters(selected.dimensions);
  const requested = Number(quantityInput.replace(",", "."));
  const validQuantity = Number.isFinite(requested) && requested > 0 && requested <= 1_000_000_000
    && (isTimber || Number.isSafeInteger(requested));
  let boards: number | null = null;
  let rounded = 0;
  const unitLabel = isTimber ? (measurement === "linear" ? "пог. м" : "м²") : (feedItem?.price.basis_unit || selected.unit || "шт");

  if (validQuantity && isTimber && lengthM > 0) {
    if (measurement === "linear") {
      boards = Math.ceil(requested / lengthM - 1e-9);
      rounded = roundQuantity(boards * lengthM);
    } else if (widthMm && widthMm > 0) {
      const areaPerBoard = (widthMm / 1000) * lengthM;
      boards = Math.ceil(requested / areaPerBoard - 1e-9);
      rounded = roundQuantity(boards * areaPerBoard);
    }
  } else if (validQuantity) {
    rounded = Math.ceil(requested);
  }

  const pricing = feedStatus === "fresh" && feedItem ? calculateLinePricing(feedItem, selected, unitLabel, requested) : null;
  const canAdd = Boolean(pricing) && validQuantity && (!isTimber || boards !== null);
  const calculation = !validQuantity
    ? "Введите количество больше нуля."
    : isTimber && boards !== null
      ? `Ориентир по целым доскам: ${formatQuantity(rounded)} ${unitLabel}`
      : !isTimber
        ? `${formatQuantity(rounded)} ${unitLabel}`
        : "Для этого размера расчёт площади уточнит менеджер.";

  function chooseLength(value: string) {
    const length = Number(value);
    const variant = speciesVariants.find((item) => item.dimensions === selected.dimensions && sameGrade(item.grade, selected.grade) && item.lengthM === length);
    if (variant) setSelectedSku(variant.sku);
  }

  function chooseSpecies(value: string) {
    const candidates = variants.filter((item) => (item.species ?? "") === value);
    const variant = closestVariant(candidates, selected, ["dimensions", "grade", "lengthM"]);
    if (variant) setSelectedSku(variant.sku);
  }

  function chooseGrade(value: string) {
    const candidates = speciesVariants.filter((item) => item.dimensions === selected.dimensions && (item.grade ?? "") === value);
    const variant = closestVariant(candidates, selected, ["lengthM"]);
    if (variant) setSelectedSku(variant.sku);
  }

  function chooseDimensions(value: string) {
    const candidates = speciesVariants.filter((item) => item.dimensions === value);
    const variant = closestVariant(candidates, selected, ["grade", "lengthM"]);
    if (variant) setSelectedSku(variant.sku);
  }

  const selectionKey = JSON.stringify([selected.sku, requested, unitLabel, finishes, toneId]);

  function addToCart() {
    if (!canAdd) return;
    onAdd({
      sku: selected.sku,
      title: selected.title,
      dimensions: selected.dimensions ?? "",
      length: selected.lengthLabel ?? "",
      lengthM: selected.lengthM ?? null,
      grade: selected.grade ?? "",
      quantity: requested,
      unit: unitLabel,
      boards,
      roundedQuantity: rounded,
      finishes: hasFinishes ? finishes : [],
      color: selectedTone ? toneCode(selectedTone[0]) + " · " + selectedTone[1] : "",
    });
    setAddedKey(selectionKey);
  }

  return (
    <article className={styles.productCard}>
      <div className={styles.productConfiguration}>
        <div className={styles.productMeta}>
          <span className={styles.productKind}>{selected.species || "Крепёж"}</span>
          <span className={styles.sku}>{selected.sku}</span>
        </div>
        <h3>{selected.title}</h3>

      {isTimber && (
        <div className={styles.selectorGrid}>
          {speciesOptions.length > 1 && (
            <label>
              <span>Порода</span>
              <select value={selectedSpecies} onChange={(event) => chooseSpecies(event.target.value)}>
                {speciesOptions.map((species) => <option key={species} value={species}>{species}</option>)}
              </select>
            </label>
          )}
          <label>
            <span>Сечение</span>
            <select value={selected.dimensions ?? ""} onChange={(event) => chooseDimensions(event.target.value)} disabled={dimensions.length < 2}>
              {dimensions.map((dimension) => <option key={dimension} value={dimension}>{dimension}</option>)}
            </select>
          </label>
          <label>
            <span>Сорт</span>
            <select value={selected.grade ?? ""} onChange={(event) => chooseGrade(event.target.value)} disabled={grades.length < 2}>
              {grades.map((grade) => <option key={grade || "unspecified"} value={grade}>{grade || "Не указан"}</option>)}
            </select>
          </label>
        </div>
      )}

      <div className={styles.lengthPriceRow}>
      {profile.kind === "hardware" && (
          <label className={styles.productSelector}>
            <span>Позиция</span>
            <select value={selected.sku} onChange={(event) => setSelectedSku(event.target.value)}>
              {variants.map((variant) => <option key={variant.sku} value={variant.sku}>{variant.title}</option>)}
            </select>
          </label>
        )}
        {isTimber && <label className={styles.productSelector}>
          <span>Длина</span>
          <select value={selected.lengthM ?? ""} onChange={(event) => chooseLength(event.target.value)} disabled={lengths.length < 2}>
            {lengths.map(([length, label]) => <option key={length} value={length ?? ""}>{label}</option>)}
          </select>
        </label>}
        <div className={styles.variantPrice} aria-live="polite">
          <span>Цена</span>
          {pricing ? <strong>{formatSiteMoney(pricing.unitKopecks)} / {pricing.unit}</strong>
            : <small>{feedStatus === "loading" ? "Проверяем…" : "Недоступна"}</small>}
        </div>
      </div>

      <div className={styles.quantityRow}>
        <label>
          <span>Количество</span>
          <input
            type="number"
            min="0.1"
            step={isTimber ? "0.1" : "1"}
            inputMode="decimal"
            value={quantityInput}
            onChange={(event) => setQuantityInput(event.target.value)}
          />
        </label>
        {isTimber ? (
          <label>
            <span>Единица заказа</span>
            <select value={measurement} onChange={(event) => setMeasurementChoice(event.target.value as "linear" | "area")}>
              <option value="linear">Погонные метры</option>
              <option value="area" disabled={!widthMm}>Квадратные метры</option>
            </select>
          </label>
        ) : (
          <div className={styles.unitValue}><span>Единица</span><strong>{selected.unit || "шт"}</strong></div>
        )}
      </div>

      <p className={styles.calculation} aria-live="polite">{calculation}</p>
      {feedStatus === "fresh" && feedItem && validQuantity && !pricing && <p className={styles.calculationNote} role="status">
        Для выбранной единицы цена не опубликована. Выберите единицу цены платформы или уточните расчёт у менеджера.
      </p>}
      {pricing && canAdd && <p className={styles.lineTotal} aria-live="polite">
        <span>Стоимость выбранного количества</span><strong>{formatSiteMoney(pricing.lineKopecks)}</strong>
      </p>}
      {hasFinishes && finishes.length > 0 && <p className={styles.calculationNote}>Отделка в стоимость не входит.</p>}
      {hasFinishes && <fieldset className={styles.finishPicker}>
        <legend>Отделка под заказ</legend>
        <div className={styles.finishChoices}>
          {finishOptions.map((option) => <label key={option} className={styles.finishOption}>
            <input type="checkbox" checked={finishes.includes(option)} onChange={(event) => {
              const checked = event.target.checked;
              setFinishes((values) => finishOptions.filter((item) => item === option ? checked : values.includes(item)));
              if (option === "Масло" && !checked) setToneId(null);
            }} />
            {option}
          </label>)}
        </div>
        <p className={styles.calculationNote}>Цена в карточке — за материал без отделки. Возможность, цену и срок обработки подтвердит менеджер.</p>
        {oilSelected && <>
          <p>Выберите оттенок <a href={gnaturePalette} target="_blank" rel="noopener noreferrer">Gnature</a>:</p>
          <div className={styles.toneChoices}>
            {tones.map((tone) => <button key={tone[0]} type="button" className={styles.toneChoice}
              aria-pressed={toneId === tone[0]} onClick={() => setToneId(tone[0])}>
              <ToneSample tone={tone} /><span>{tone[1]}</span><small>{toneCode(tone[0])}</small>
            </button>)}
          </div>
        </>}
      </fieldset>}

        <button className={styles.addButton} type="button" disabled={!canAdd} onClick={addToCart}>{addedKey === selectionKey ? "Добавить ещё" : "Добавить в корзину"}</button>
        <div className={styles.addedConfirmation} role="status">{addedKey === selectionKey &&
          <>✓ Добавлено в корзину · <Link href="/cart">Перейти в корзину</Link></>}
        </div>
      </div>
      <aside className={styles.productPhoto} aria-label="Изображения выбранного товара">
        {selectedTone && <figure className={styles.finishPreview}>
          <ToneSample tone={selectedTone} hero />
          <figcaption>{toneCode(selectedTone[0])} · {selectedTone[1]}. Фото выкраса Gnature; оттенок на этой доске проверьте по физическому образцу.</figcaption>
        </figure>}
        {photos.length ? (
          <div className={styles.variantGallery}>
            {photos.map(({ src, exact }) => (
              <figure className={styles.variantPhoto} key={src}>
                <img className={styles.skuPhoto} src={src}
                  alt={exact ? `Фото товара ${selected.sku}` : `Фото: ${selected.species}, сорт ${selected.grade}`} loading="lazy" />
                <figcaption>{exact ? "Фото выбранного артикула" : "Фото породы и сорта, другой размер"}</figcaption>
              </figure>
            ))}
          </div>
        ) : generatedImage ? (
          <figure className={styles.variantPhoto}>
            <img className={styles.skuPhoto} src={generatedImage.path} alt={"Иллюстрация " + selected.title} loading="lazy" />
            <figcaption>Иллюстрация, созданная ИИ. Внешний вид древесины может отличаться.</figcaption>
          </figure>
        ) : klyaymerIllustration ? (
          <figure className={styles.variantPhoto}>
            <img className={styles.skuPhoto} src="/catalog-illustrations/klyaymer.webp"
              alt="Иллюстрация кляймера для вагонки" loading="lazy" />
            <figcaption>Иллюстрация. Внешний вид товара и упаковки может отличаться.</figcaption>
          </figure>
        ) : <>
          <span className={styles.photoMark} aria-hidden="true">＋</span>
          <strong>Фото пока нет</strong>
          <p>Для выбранного варианта фото ещё не добавлено.</p>
        </>}
      </aside>
    </article>
  );
}

export default function CatalogBrowser({ filters = {}, familyImages = {}, phone = businessPhone, title = "Каталог",
  intro = "Выберите категорию, затем профиль, породу, сорт и размер." }: {
  filters?: { task?: string; family?: string; material?: string; sku?: string };
  familyImages?: CatalogFamilyImages;
  phone?: typeof businessPhone; title?: string; intro?: string;
}) {
  const { task, family: requestedFamily, material, sku } = filters;
  const family = requestedFamily && familyName(requestedFamily);
  const taskTitle = task && Object.prototype.hasOwnProperty.call(catalogTasks, task) ? catalogTasks[task as CatalogTask].title : null;
  const activeFilters = Boolean(taskTitle || family || material || sku);
  const feed = useSiteCatalog();
  const [query, setQuery] = useState("");
  const [openCategory, setOpenCategory] = useState<string | null>(null);
  const [subtypeFilter, setSubtypeFilter] = useState({ category: "", label: "" });
  const cart = useSyncExternalStore(subscribeCart, cartSnapshotForClient, cartSnapshotForServer);
  const [lastAdded, setLastAdded] = useState("");
  const [cartError, setCartError] = useState("");
  const normalizedQuery = normalize(query);
  const visibleProducts = useMemo(
    () => (feed.status === "stale" ? feed.products : filterPublishedProducts(feed.products, feed.status, feed.mode, feed.items))
      .filter((product) => (!sku || sku === product.sku) && matchesCatalogSelection(product, { task, family, material })),
    [feed.products, feed.status, feed.mode, feed.items, task, family, material, sku],
  );

  const categories = useMemo(() => {
    const byCategory = new Map<string, ProductProfile[]>();
    if (!activeFilters && !normalizedQuery) {
      for (const name of priorityFamilies) byCategory.set(name, []);
    } else if (family && (priorityFamilies as readonly string[]).includes(family) && !normalizedQuery && !taskTitle && !material) {
      byCategory.set(family, []);
    }
    for (const profile of groupCatalogProfiles(visibleProducts)) {
      const matchesQuery = !normalizedQuery || profile.variants.some((product) => normalize([
        product.sku,
        product.title,
        product.category,
        displayCategory(product.category),
        familyName(product.category),
        catalogSubtype(product.category),
        product.species ?? "",
        product.dimensions ?? "",
        product.lengthLabel ?? "",
        product.grade ?? "",
        product.unit ?? "",
        ...product.specs,
      ].join(" ")).includes(normalizedQuery));
      if (!matchesQuery) continue;
      const group = familyName(profile.category);
      const current = byCategory.get(group) ?? [];
      current.push(profile);
      byCategory.set(group, current);
    }
    return [...byCategory.entries()].sort(([a], [b]) => sortCatalogFamilies(a, b))
      .map(([category, items]) => ({ category, profiles: items }));
  }, [activeFilters, family, material, normalizedQuery, taskTitle, visibleProducts]);

  const categorySignature = categories.map(({ category }) => category).join("|");
  const variantCount = categories.reduce((total, category) => total + category.profiles.reduce((count, profile) => count + profile.variants.length, 0), 0);
  const categoryCount = categories.length;
  const scopeTitle = taskTitle ?? family ?? material ?? sku;
  const activeCategory = categories.find(({ category }) => category === openCategory);
  const currentSubtypeLabel = activeCategory && subtypeFilter.category === activeCategory.category ? subtypeFilter.label : "";
  const collapseCategory = () => {
    setOpenCategory(null);
    setSubtypeFilter({ category: "", label: "" });
  };


  useEffect(() => {
    if (feed.status === "fresh" && (normalizedQuery || activeFilters)) {
      setOpenCategory((open) => categories.some(({ category }) => category === open) ? open : categories[0]?.category ?? null);
    }
  }, [normalizedQuery, activeFilters, categorySignature, feed.status]);



  function addToCart(line: Omit<CartLine, "id">) {
    const id = typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random()}`;
    if (!saveCart((current) => [...current, { ...line, id }])) {
      setCartError("Не удалось добавить позицию. В корзине может быть не более 100 строк.");
      return;
    }
    setCartError("");
    setLastAdded(`${line.title} · ${line.sku}`);
  }

  if (sku) {
    const product = visibleProducts.length === 1 ? visibleProducts[0] : undefined;
    const profile = product && groupCatalogProfiles([product])[0];
    return (
      <div className={styles.catalogBrowser}>
        <Breadcrumbs items={[{ label: "Каталог", href: "/catalog" }, { label: sku }]} />
        <Link className={styles.cartShortcut} href="/cart" aria-live="polite">Корзина · {cart.length}</Link>
        {cartError && <p className={styles.addStatus} role="alert">{cartError}</p>}
        {lastAdded && <p className={styles.addStatus} role="status">
          Добавлено: <strong>{lastAdded}</strong> · <Link href="/cart">Открыть корзину</Link>
        </p>}
        {profile && <div className={styles.profileGrid}>
          <ProductProfileCard key={sku} profile={profile} onAdd={addToCart} feedItems={feed.items} feedStatus={feed.status} />
        </div>}
        {feed.status === "loading" ? <p role="status">Загружаем карточку товара…</p>
          : feed.status !== "fresh" ? <p role="status">Не удалось обновить цены и наличие. <button type="button" onClick={feed.refresh}>Повторить</button></p>
            : !profile && <p role="status">Товар с этим артикулом сейчас недоступен. <Link href="/catalog">Перейти в каталог</Link></p>}
      </div>
    );
  }

  return (
    <div className={styles.catalogBrowser}>
      <Breadcrumbs items={[
        { label: "Каталог", href: "/catalog", onClick: collapseCategory },
        ...(scopeTitle ? [{ label: scopeTitle, onClick: collapseCategory }] : []),
        ...(activeCategory && activeCategory.category !== scopeTitle
          ? [{ label: activeCategory.category, onClick: () => setSubtypeFilter({ category: activeCategory.category, label: "" }) }] : []),
        ...(currentSubtypeLabel ? [{ label: currentSubtypeLabel }] : []),
      ]} />
      <div className={styles.catalogToolbar}>
        <label className={styles.searchField}>
          <span>Поиск по названию, размеру или коду товара</span>
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Например: планкен, 3 м, 20 × 140 мм"
          />
        </label>
        <Link className={styles.cartShortcut} href="/cart" aria-live="polite">Корзина · {cart.length}</Link>
      </div>
      {feed.mode === "synthetic" && process.env.NODE_ENV === "development" && (
        <p className={styles.syntheticBanner} role="status">ЛОКАЛЬНЫЙ ТЕСТ: показаны синтетические позиции и цены; CRM и ERP не изменяются.</p>
      )}


      {cartError && <p className={styles.addStatus} role="alert">{cartError}</p>}
      {lastAdded && (
        <p className={styles.addStatus} role="status">
          Добавлено: <strong>{lastAdded}</strong> · <Link href="/cart">Открыть корзину</Link>
        </p>
      )}

      <div className={styles.catalogHeading}>
        <h1>{taskTitle ?? family ?? title}</h1>
        <p className={styles.resultCount} aria-live="polite">
          Категорий: <strong>{categoryCount}</strong>
          {feed.status === "fresh" && <> · вариантов из каталога: <strong>{variantCount}</strong></>}
        </p>
      </div>
      {activeFilters && <p><Link href="/catalog">Показать весь каталог</Link></p>}
      <p className={styles.catalogIntro}>{intro}</p>
      {categories.length > 0 && feed.status !== "fresh" && (
        <p className={styles.catalogIntro} role="status">{feed.status === "loading"
          ? "Загружаем актуальные цены и наличие…"
          : <>Не удалось обновить цены и наличие. Выбор товара сохранён. <button type="button" onClick={feed.refresh}>Повторить</button>
            {feed.failureCode && <> · Код проверки: <code>{feed.failureCode}</code></>}</>}
        </p>
      )}

      {categories.length > 0 ? (
        <div className={styles.categoryGroups}>
          {categories.map(({ category, profiles }, index) => {
            const isOpen = openCategory === category;
            const variantsInCategory = profiles.reduce((total, profile) => total + profile.variants.length, 0);
            const panelId = `catalog-category-${index}`;
            const subtypes = groupCatalogSubtypes(profiles);
            const options = subtypes.filter(({ label }) => label);
            const currentSubtype = subtypeFilter.category === category && options.some(({ label }) => label === subtypeFilter.label) ? subtypeFilter.label : "";
            const beginsOtherFamilies = !activeFilters && !normalizedQuery && index === priorityFamilies.length;

            return (
              <Fragment key={category}>
              {beginsOtherFamilies && <h2 className={styles.otherFamilies}>Другие профили</h2>}
              <section className={isOpen ? `${styles.categoryGroup} ${styles.categoryGroupOpen}` : styles.categoryGroup}>
                <button
                  className={styles.categorySummary}
                  type="button"
                  aria-expanded={isOpen}
                  aria-controls={panelId}
                  onClick={() => setOpenCategory(isOpen ? null : category)}
                >
                  <CatalogFamilyPhoto family={category} images={familyImages} />
                  <span className={styles.categoryCopy}>
                    <span className={styles.categoryEyebrow}>Категория</span>
                    <span className={styles.categoryTitle}>{category}</span>
                    <span className={styles.variantCount}>{variantsInCategory > 0 ? `${variantsInCategory} точных вариантов` : "Посмотреть варианты"}</span>
                  </span>
                  <span className={`${styles.chevron}${isOpen ? ` ${styles.chevronOpen}` : ""}`} aria-hidden="true">⌄</span>
                </button>

                {isOpen && (
                  <div className={styles.categoryPanel} id={panelId}>
                    {profiles.length ? <>
                      {options.length > 1 && <div role="group" aria-label="Выбор профиля" className={styles.subtypeFilter}>
                        {[{ label: "" }, ...options].map(({ label }) => <button key={label} type="button" aria-pressed={currentSubtype === label}
                          onClick={() => setSubtypeFilter({ category, label })}>{label || "Все варианты"}</button>)}
                      </div>}
                      {subtypes.filter(({ label }) => !currentSubtype || label === currentSubtype).map(({ label, profiles: variants }) => (
                        <div key={label} className={styles.subtypeGroup}>
                          {label && !currentSubtype && options.length <= 1 && label !== category && <h3>{label}</h3>}
                          {!label && category === "Планкен" && <p>Для этих позиций профиль уточнит менеджер.</p>}
                          <div className={styles.profileGrid}>
                            {variants.map((profile) => <ProductProfileCard key={profile.key} profile={profile} onAdd={addToCart}
                              feedItems={feed.items} feedStatus={feed.status} />)}
                          </div>
                        </div>
                      ))}
                    </> : <p className={styles.catalogIntro}>{feed.status === "fresh" ? "Сейчас нет опубликованных вариантов." : "Цены и наличие пока не получены."}</p>}
                  </div>
                )}
              </section>
              </Fragment>
            );
          })}
        </div>
      ) : (
        <p className={styles.emptyState} role="status">
          {feed.status === "loading"
            ? "Загружаем актуальный каталог…"
            : feed.status !== "fresh" || !feed.mode
              ? <>Не удалось обновить цены и наличие. <button type="button" onClick={feed.refresh}>Повторить</button>
                {feed.failureCode && <> · Код проверки: <code>{feed.failureCode}</code></>}</>
              : taskTitle && !normalizedQuery ? "В этом направлении пока нет опубликованных позиций."
                : normalizedQuery
                ? "По запросу ничего не найдено. Попробуйте изменить запрос."
                : "Пока нет опубликованных позиций."}
        </p>
      )}

    </div>
  );
}
