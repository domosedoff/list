"use client";

import Link from "next/link";
import { Fragment, useEffect, useMemo, useState } from "react";
import { readCart, saveCart, type CartLine } from "./cart-storage";
import { catalogTasks, catalogSubtype, displayCategory, familyName, groupCatalogProfiles, groupCatalogSubtypes, matchesCatalogSelection, priorityFamilies, sortCatalogFamilies, type CatalogTask } from "./catalog-taxonomy";
import { oilPriceList } from "./oil-price-list";
import { useSiteCatalog, type SiteCatalogProduct } from "../site-catalog";
import { filterPublishedProducts, findPublishedVariant, formatRetailPrice } from "../../lib/site-checkout";
import type { PublicSiteCatalogItem } from "../../lib/site-public-api";
import { CatalogFamilyPhoto } from "./catalog-family-photo";
import type { CatalogFamilyImages } from "../../lib/site-family-images";
import { photosForVariant } from "./variant-photos";
import styles from "./catalog.module.css";
import { businessPhone } from "../../lib/business-phone";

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

function getWidthMm(dimensions: string | null | undefined) {
  const match = dimensions?.match(/[×x]\s*([\d.,]+)\s*мм/i);
  return match ? Number(match[1].replace(",", ".")) : null;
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
  const [selectedSku, setSelectedSku] = useState(variants[0]?.sku ?? "");
  const [measurement, setMeasurement] = useState<"linear" | "area">("linear");
  const [quantityInput, setQuantityInput] = useState("1");
  const selected = variants.find((variant) => variant.sku === selectedSku) ?? variants[0];

  useEffect(() => {
    if (!variants.some((variant) => variant.sku === selectedSku)) {
      setSelectedSku(variants[0]?.sku ?? "");
    }
  }, [selectedSku, variants]);

  if (!selected) return null;

  const feedItem = findPublishedVariant(feedItems, selected);
  const photos = feedStatus === "fresh" && feedItem ? photosForVariant(selected, variants) : [];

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
  const widthMm = getWidthMm(selected.dimensions);
  const requested = Number(quantityInput.replace(",", "."));
  const validQuantity = Number.isFinite(requested) && requested > 0;
  let boards: number | null = null;
  let rounded = 0;
  let unitLabel = selected.unit || "шт";

  if (validQuantity && isTimber && lengthM > 0) {
    if (measurement === "linear") {
      boards = Math.ceil(requested / lengthM - 1e-9);
      rounded = roundQuantity(boards * lengthM);
      unitLabel = "пог. м";
    } else if (widthMm && widthMm > 0) {
      const areaPerBoard = (widthMm / 1000) * lengthM;
      boards = Math.ceil(requested / areaPerBoard - 1e-9);
      rounded = roundQuantity(boards * areaPerBoard);
      unitLabel = "м²";
    }
  } else if (validQuantity) {
    rounded = Math.ceil(requested);
  }

  const canAdd = validQuantity && (!isTimber || boards !== null);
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
      finishes: [],
      color: "",
    });
  }

  return (
    <article className={styles.productCard}>
      <div className={styles.productConfiguration}>
        <div className={styles.productMeta}>
          <span className={styles.productKind}>{selected.species || "Крепёж"}</span>
          <span className={styles.sku}>{selected.sku}</span>
        </div>
        <h3>{profile.category}</h3>
        <p className={styles.productName}>{selected.title}</p>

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
          {feedStatus === "fresh" && feedItem ? <strong>{formatRetailPrice(feedItem)}</strong>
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
            <select value={measurement} onChange={(event) => setMeasurement(event.target.value as "linear" | "area")}>
              <option value="linear">Погонные метры</option>
              <option value="area" disabled={!widthMm}>Квадратные метры</option>
            </select>
          </label>
        ) : (
          <div className={styles.unitValue}><span>Единица</span><strong>{selected.unit || "шт"}</strong></div>
        )}
      </div>

      <p className={styles.calculation} aria-live="polite">{calculation}</p>
      {isTimber && measurement === "linear" && (
        <p className={styles.calculationNote}>Для погонных метров менеджер отдельно подтвердит количество и доступность; сравнение с ERP в м² не выполняется.</p>
      )}

      {isTimber && <p className={styles.calculationNote}>Подтверждённые варианты отделки для этой позиции пока не опубликованы.</p>}

        <button className={styles.addButton} type="button" disabled={!canAdd} onClick={addToCart}>Добавить в корзину</button>
      </div>
      <aside className={styles.productPhoto} aria-label="Фотографии выбранного товара">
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
        ) : <>
          <span className={styles.photoMark} aria-hidden="true">＋</span>
          <strong>Фото пока нет</strong>
          <p>Для выбранного варианта фото ещё не добавлено.</p>
        </>}
      </aside>
    </article>
  );
}

export default function CatalogBrowser({ filters = {}, familyImages = {} }: {
  filters?: { task?: string; family?: string; material?: string };
  familyImages?: CatalogFamilyImages;
}) {
  const { task, family: requestedFamily, material } = filters;
  const family = requestedFamily && familyName(requestedFamily);
  const taskTitle = task && Object.prototype.hasOwnProperty.call(catalogTasks, task) ? catalogTasks[task as CatalogTask].title : null;
  const activeFilters = Boolean(taskTitle || family || material);
  const feed = useSiteCatalog();
  const [query, setQuery] = useState("");
  const [openCategory, setOpenCategory] = useState<string | null>(null);
  const [subtypeFilter, setSubtypeFilter] = useState({ category: "", label: "" });
  const [cart, setCart] = useState<CartLine[]>([]);
  const [cartReady, setCartReady] = useState(false);
  const [lastAdded, setLastAdded] = useState("");
  const normalizedQuery = normalize(query);
  const visibleProducts = useMemo(
    () => filterPublishedProducts(feed.products, feed.status, feed.mode, feed.items)
      .filter((product) => matchesCatalogSelection(product, { task, family, material })),
    [feed.products, feed.status, feed.mode, feed.items, task, family, material],
  );

  const oilRows = !taskTitle && !material && (!family || family === "Масло")
    ? oilPriceList.filter(({ title, code, packages }) => !normalizedQuery
      || normalize(["Масло Gnature", title, code, ...packages.map(([pack]) => pack)].join(" ")).includes(normalizedQuery))
    : [];
  const categories = useMemo(() => {
    const byCategory = new Map<string, ProductProfile[]>();
    if (!activeFilters && !normalizedQuery) {
      for (const name of priorityFamilies) byCategory.set(name, []);
    } else if (family && (priorityFamilies as readonly string[]).includes(family) && !normalizedQuery && !taskTitle && !material) {
      byCategory.set(family, []);
    }
    if (oilRows.length) byCategory.set("Масло", []);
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
  }, [activeFilters, family, material, normalizedQuery, oilRows.length, taskTitle, visibleProducts]);

  const categorySignature = categories.map(({ category }) => category).join("|");
  const variantCount = categories.reduce((total, category) => total + category.profiles.reduce((count, profile) => count + profile.variants.length, 0), 0);
  const categoryCount = categories.length;

  useEffect(() => {
    if (normalizedQuery || activeFilters) setOpenCategory(categories[0]?.category ?? null);
  }, [normalizedQuery, activeFilters, categorySignature]);

  useEffect(() => {
    setCart(readCart());
    setCartReady(true);
  }, []);

  useEffect(() => {
    if (cartReady) saveCart(cart);
  }, [cart, cartReady]);

  function addToCart(line: Omit<CartLine, "id">) {
    const id = typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random()}`;
    setCart((current) => [...current, { ...line, id }]);
    setLastAdded(`${line.title} · ${line.sku}`);
  }

  return (
    <div className={styles.catalogBrowser}>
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


      {lastAdded && (
        <p className={styles.addStatus} role="status">
          Добавлено: <strong>{lastAdded}</strong> · <Link href="/cart">Открыть корзину</Link>
        </p>
      )}

      <div className={styles.catalogHeading}>
        <h1>{taskTitle ?? family ?? "Каталог"}</h1>
        <p className={styles.resultCount} aria-live="polite">
          Категорий: <strong>{categoryCount}</strong>
          {feed.status === "fresh" && <> · вариантов из каталога: <strong>{variantCount}</strong></>}
        </p>
      </div>
      {activeFilters && <p><Link href="/catalog">Показать весь каталог</Link></p>}
      <p className={styles.catalogIntro}>Выберите категорию, затем профиль, породу, сорт и размер.</p>
      {categories.length > 0 && feed.status !== "fresh" && family !== "Масло" && (
        <p className={styles.catalogIntro} role="status">{feed.status === "loading"
          ? "Загружаем актуальные цены и наличие…"
          : <>Не удалось обновить цены и наличие. Попробуем снова автоматически. Уточнить товар: <a href={businessPhone.href}>{businessPhone.label}</a>.</>}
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
                    <span className={styles.variantCount}>{category === "Масло"
                      ? "Gnature · цены по прайсу"
                      : variantsInCategory > 0 ? `${variantsInCategory} точных вариантов` : "Посмотреть варианты"}</span>
                  </span>
                  <span className={`${styles.chevron}${isOpen ? ` ${styles.chevronOpen}` : ""}`} aria-hidden="true">⌄</span>
                </button>

                {isOpen && (
                  <div className={styles.categoryPanel} id={panelId}>
                    {category === "Масло" ? (
                      <div className={styles.oilCatalog}>
                        <p>Цены указаны за упаковку по прайсу. Актуальное наличие и заказ уточнит менеджер: <a href={businessPhone.href}>{businessPhone.label}</a>.</p>
                        <div className={styles.profileGrid}>{oilRows.map(({ title, code, packages }) => (
                          <section className={styles.oilCard} key={title + code}>
                            <h3>{title}{code ? ` Gnature ${code}` : ""}</h3>
                            <dl>{packages.map(([pack, price]) => <div key={pack}><dt>{pack}</dt><dd>{formatQuantity(price)} ₽</dd></div>)}</dl>
                          </section>
                        ))}</div>
                      </div>
                    ) : profiles.length ? <>
                      {options.length > 1 && <div role="group" aria-label="Выбор профиля" className={styles.subtypeFilter}>
                        {[{ label: "" }, ...options].map(({ label }) => <button key={label} type="button" aria-pressed={currentSubtype === label}
                          onClick={() => setSubtypeFilter({ category, label })}>{label || "Все варианты"}</button>)}
                      </div>}
                      {subtypes.filter(({ label }) => !currentSubtype || label === currentSubtype).map(({ label, profiles: variants }) => (
                        <div key={label} className={styles.subtypeGroup}>
                          {label && <h3>{label}</h3>}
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
              ? <>Не удалось обновить цены и наличие. Попробуем снова автоматически. Если нужно уточнить товар сейчас, позвоните: <a href={businessPhone.href}>{businessPhone.label}</a>.</>
              : taskTitle && !normalizedQuery ? "В этом направлении пока нет опубликованных позиций."
                : normalizedQuery
                ? "По запросу ничего не найдено. Попробуйте изменить запрос."
                : "Пока нет опубликованных позиций."}
        </p>
      )}

    </div>
  );
}
