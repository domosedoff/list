"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { readCart, saveCart, type CartLine } from "./cart-storage";
import { displayCategory, mergeCatalogNavigation, type CatalogNavigationFamily } from "./catalog-taxonomy";
import { useSiteCatalog, type SiteCatalogProduct } from "../site-catalog";
import { filterPublishedProducts, findPublishedVariant, formatRetailPrice } from "../../lib/site-checkout";
import type { PublicSiteCatalogItem } from "../../lib/site-public-api";
import { formatSnapshotAsOf } from "../../lib/site-freshness";
import styles from "./catalog.module.css";

type CatalogProduct = SiteCatalogProduct;
type ProductProfile = {
  key: string;
  category: string;
  kind: string;
  sourceCategories: string[];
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
  snapshotAsOf,
  synthetic,
}: {
  profile: ProductProfile;
  onAdd: (line: Omit<CartLine, "id">) => void;
  feedItems: PublicSiteCatalogItem[];
  feedStatus: "loading" | "fresh" | "stale" | "error";
  snapshotAsOf: string | null;
  synthetic: boolean;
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
  const asOfLabel = formatSnapshotAsOf(snapshotAsOf);
  const priceUpdatedLabel = formatSnapshotAsOf(feedItem?.price.updated_at);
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

  const canAdd = feedStatus === "fresh" && Boolean(feedItem) && validQuantity && (!isTimber || boards !== null);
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

      {feedStatus === "fresh" && feedItem ? (
        <div className={styles.liveData} aria-label="Розничная цена из платформы">
          <div><span>Розничная цена</span><strong>{formatRetailPrice(feedItem)}</strong></div>
          {priceUpdatedLabel && <small>Цена обновлена <time dateTime={feedItem.price.updated_at}>{priceUpdatedLabel} МСК</time></small>}
          {asOfLabel && snapshotAsOf && <small>Каталог платформы на <time dateTime={snapshotAsOf}>{asOfLabel} МСК</time></small>}
          {synthetic && process.env.NODE_ENV === "development" && <small>Синтетическая цена локального теста</small>}
        </div>
      ) : feedStatus === "fresh" ? (
        <p className={styles.feedHint}>Розничная цена для этого точного варианта пока не опубликована.</p>
      ) : feedStatus === "stale" ? (
        <p className={styles.feedHint}>Данные о цене устарели; цена временно не отображается.</p>
      ) : feedStatus === "error" ? (
        <p className={styles.feedHint}>Розничная цена временно недоступна.</p>
      ) : null}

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
          <label>
            <span>Длина</span>
            <select value={selected.lengthM ?? ""} onChange={(event) => chooseLength(event.target.value)} disabled={lengths.length < 2}>
              {lengths.map(([length, label]) => <option key={length} value={length ?? ""}>{label}</option>)}
            </select>
          </label>
        </div>
      )}

      {profile.kind === "hardware" && (
        <label className={styles.productSelector}>
          <span>Позиция</span>
          <select value={selected.sku} onChange={(event) => setSelectedSku(event.target.value)}>
            {variants.map((variant) => <option key={variant.sku} value={variant.sku}>{variant.title}</option>)}
          </select>
        </label>
      )}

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

        <button className={styles.addButton} type="button" disabled={!canAdd} onClick={addToCart}>Добавить в корзину</button>
      </div>
      <aside className={styles.productPhoto} aria-label={`Фотография товара ${profile.category} отсутствует`}>
        <span className={styles.photoMark} aria-hidden="true">＋</span>
        <strong>Фото пока нет</strong>
        <p>Подтверждённое фото этой позиции ещё не добавлено.</p>
      </aside>
    </article>
  );
}

export default function CatalogBrowser({ navigation }: { navigation: CatalogNavigationFamily[] }) {
  const feed = useSiteCatalog();
  const [query, setQuery] = useState("");
  const [selectedSpecies, setSelectedSpecies] = useState("");
  const [selectedProfile, setSelectedProfile] = useState("");
  const [selectedCategories, setSelectedCategories] = useState<string[]>([]);
  const [queryReady, setQueryReady] = useState(false);
  const [openFamily, setOpenFamily] = useState<string | null>(null);
  const [cart, setCart] = useState<CartLine[]>([]);
  const [cartReady, setCartReady] = useState(false);
  const [lastAdded, setLastAdded] = useState("");
  const normalizedQuery = normalize(query);
  const visibleProducts = useMemo(
    () => filterPublishedProducts(feed.products, feed.status, feed.mode, feed.items),
    [feed.products, feed.status, feed.mode, feed.items],
  );

  const allProfiles = useMemo(() => navigation.flatMap((family) => family.profiles), [navigation]);
  const materialOptions = useMemo(
    () => [...new Set(allProfiles.flatMap((profile) => profile.materials))].sort((left, right) => left.localeCompare(right, "ru", { numeric: true })),
    [allProfiles],
  );
  const families = useMemo(() => {
    const merged = mergeCatalogNavigation(navigation, visibleProducts, feed.status);
    return merged.flatMap((family) => {
      const profiles = family.profiles.flatMap((profile) => {
        if (selectedProfile && profile.key !== selectedProfile) return [];
        if (selectedSpecies && !profile.materials.includes(selectedSpecies)) return [];
        if (selectedCategories.length && !profile.sourceCategories.some((category) => selectedCategories.includes(category))) return [];

        const shellText = normalize([
          family.label,
          profile.category,
          profile.kind,
          ...profile.sourceCategories,
          ...profile.materials,
        ].join(" "));
        const shellMatches = !normalizedQuery || shellText.includes(normalizedQuery);
        const matchesVariant = (product: CatalogProduct) => normalize([
          product.sku,
          product.title,
          product.category,
          displayCategory(product.category),
          product.species ?? "",
          product.dimensions ?? "",
          product.lengthLabel ?? "",
          product.grade ?? "",
          product.unit ?? "",
          ...product.specs,
        ].join(" ")).includes(normalizedQuery);
        const variantMatches = feed.status === "fresh" && Boolean(normalizedQuery) && profile.variants.some(matchesVariant);
        if (normalizedQuery && !shellMatches && !variantMatches) return [];

        const variants = profile.variants.filter((product) =>
          (!selectedSpecies || (product.species ?? "") === selectedSpecies)
          && (!normalizedQuery || shellMatches || matchesVariant(product)),
        );
        return [{ ...profile, variants }];
      });
      return profiles.length ? [{ ...family, profiles }] : [];
    });
  }, [feed.status, navigation, normalizedQuery, selectedCategories, selectedProfile, selectedSpecies, visibleProducts]);

  const familySignature = families.map((family) => family.key).join("|");
  const variantCount = families.reduce((total, family) => total + family.profiles.reduce((count, profile) => count + profile.variants.length, 0), 0);

  useEffect(() => {
    const hasFilter = Boolean(normalizedQuery || selectedProfile || selectedSpecies || selectedCategories.length);
    setOpenFamily(hasFilter ? families[0]?.key ?? null : null);
  }, [familySignature, normalizedQuery, selectedCategories.length, selectedProfile, selectedSpecies]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    setSelectedSpecies(params.get("species") ?? "");
    setSelectedProfile(params.get("profile") ?? "");
    setSelectedCategories(params.getAll("category"));
    setQuery(params.get("q") ?? "");
    setQueryReady(true);
  }, []);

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
        <label className={styles.filterField}>
          <span>Порода</span>
          <select value={selectedSpecies} onChange={(event) => setSelectedSpecies(event.target.value)}>
            <option value="">Все породы</option>
            {materialOptions.map((species) => <option key={species} value={species}>{species}</option>)}
          </select>
        </label>
        <label className={styles.filterField}>
          <span>Профиль / тип</span>
          <select value={selectedProfile} onChange={(event) => setSelectedProfile(event.target.value)}>
            <option value="">Все профили и типы</option>
            {allProfiles.filter((profile) => profile.kind === "timber").map((profile) => (
              <option key={profile.key} value={profile.key}>{profile.category}</option>
            ))}
          </select>
        </label>
        {feed.status === "fresh" && <Link className={styles.cartShortcut} href="/cart" aria-live="polite">Корзина · {cart.length}</Link>}
      </div>
      {feed.mode === "synthetic" && (
        <p className={styles.syntheticBanner} role="status">ЛОКАЛЬНЫЙ ТЕСТ: показаны синтетические позиции и цены; CRM и ERP не изменяются.</p>
      )}
      {(feed.status === "stale" || feed.status === "error") && <p className={styles.feedBanner} role="status">Каталог и цены временно недоступны.</p>}
      {feed.status === "loading" && <p className={styles.feedBanner} role="status">Загружаем опубликованные варианты каталога…</p>}
      {feed.status === "fresh" && lastAdded && (
        <p className={styles.addStatus} role="status">
          Добавлено: <strong>{lastAdded}</strong> · <Link href="/cart">Открыть корзину</Link>
        </p>
      )}

      <div className={styles.catalogHeading}>
        <h1>Каталог</h1>
        <p className={styles.resultCount} aria-live="polite">
          Семейств: <strong>{families.length}</strong>{feed.status === "fresh" ? <> · опубликованных вариантов: <strong>{variantCount}</strong></> : null}
        </p>
      </div>
      <p className={styles.catalogIntro}>Семейства и профили повторяют названия исходных категорий. SKU, размер, сорт и длина показываются только для свежих опубликованных вариантов.</p>

      {families.length > 0 ? (
        <div className={styles.categoryGroups}>
          {families.map((family, index) => {
            const isOpen = openFamily === family.key;
            const variantsInFamily = family.profiles.reduce((total, profile) => total + profile.variants.length, 0);
            const panelId = `catalog-family-${index}`;

            return (
              <section className={styles.categoryGroup} key={family.key}>
                <button
                  className={styles.categorySummary}
                  type="button"
                  aria-expanded={isOpen}
                  aria-controls={panelId}
                  onClick={() => setOpenFamily(isOpen ? null : family.key)}
                >
                  <span className={styles.categoryCopy}>
                    <span className={styles.categoryEyebrow}>Семейство</span>
                    <span className={styles.categoryTitle}>{family.label}</span>
                    <span className={styles.variantCount}>{feed.status === "fresh" ? `${variantsInFamily} опубликованных вариантов` : `${family.profiles.length} профилей / типов`}</span>
                  </span>
                  <span className={`${styles.chevron}${isOpen ? ` ${styles.chevronOpen}` : ""}`} aria-hidden="true">⌄</span>
                </button>

                {isOpen && (
                  <div className={styles.familyPanel} id={panelId}>
                    <div className={styles.familyProfiles}>
                      {family.profiles.map((profile) => (
                        <section className={styles.familyProfile} key={profile.key} aria-label={profile.category}>
                          <header className={styles.familyProfileHeading}>
                            <h2>{profile.category}</h2>
                            <small>Источник: {profile.sourceCategories.join(" · ")}</small>
                          </header>
                          {profile.variants.length ? (
                            <ProductProfileCard profile={profile} onAdd={addToCart}
                              feedItems={feed.items} feedStatus={feed.status}
                              snapshotAsOf={feed.catalog?.as_of ?? null} synthetic={feed.mode === "synthetic"} />
                          ) : (
                            <p className={styles.noPublishedVariants}>
                              {feed.status === "loading" ? "Загружаем опубликованные варианты…" : "Нет опубликованных вариантов."}
                            </p>
                          )}
                        </section>
                      ))}
                    </div>
                  </div>
                )}
              </section>
            );
          })}
        </div>
      ) : (
        <p className={styles.emptyState}>
          {queryReady && (normalizedQuery || selectedProfile || selectedSpecies || selectedCategories.length)
            ? "По выбранным параметрам ничего не найдено."
            : "Нет категорий для показа."}
        </p>
      )}

    </div>
  );
}
