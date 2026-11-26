"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import type catalogData from "./catalog-products.json";
import { readCart, saveCart, type CartLine } from "./cart-storage";
import { useSiteCatalog } from "../site-catalog";
import { canonicalUnitForDisplay, displayErpUnit, matchesPublishedVariant } from "../../lib/site-checkout";
import type { PublicSiteCatalogItem } from "../../lib/site-public-api";
import styles from "./catalog.module.css";

type CatalogProduct = (typeof catalogData.products)[number];
type ProductProfile = {
  key: string;
  category: string;
  kind: string;
  species: string;
  variants: CatalogProduct[];
};
const FINISH_OPTIONS = ["Шлифовка", "Масло", "Покраска", "Брашировка"];
const CATEGORY_IMAGES: Record<string, { src: string; alt: string }> = {
  "Брусок": { src: "/images/lengths-and-batches.png", alt: "Пиломатериалы разных сечений и длин" },
  "Рейка": { src: "/images/direction-facade.jpg", alt: "Деревянные рейки в фасадной облицовке" },
  "Рейка строй": { src: "/images/direction-lumber.jpg", alt: "Пиломатериалы для строительных работ" },
  "Доска (прямая)": { src: "/images/direction-lumber.jpg", alt: "Доски из лиственницы в штабеле" },
  "Рейка декоративная": { src: "/images/direction-facade.jpg", alt: "Деревянная фасадная отделка" },
  "Планкен (прямой)": { src: "/images/direction-facade.jpg", alt: "Фасад из деревянного планкена" },
  "Планкен (косой)": { src: "/images/direction-facade.jpg", alt: "Деревянная фасадная облицовка" },
  "Термопланкен(косой)": { src: "/images/direction-facade.jpg", alt: "Фасадная облицовка из дерева" },
  "Имитация": { src: "/images/direction-facade.jpg", alt: "Деревянная облицовка фасада" },
  "Вагонка (штиль)": { src: "/images/direction-facade.jpg", alt: "Деревянная обшивка фасада" },
  "Палубная доска": { src: "/images/direction-lumber.jpg", alt: "Доски для настила" },
  "Террасная доска": { src: "/images/direction-lumber.jpg", alt: "Доски для террасы" },
  "Паркет": { src: "/images/direction-finishing.jpg", alt: "Образцы деревянной отделки" },
  "Пол": { src: "/images/direction-finishing.jpg", alt: "Деревянные напольные покрытия" },
  "Крашеная 245(3001)": { src: "/images/direction-finishing.jpg", alt: "Образцы окрашенной деревянной отделки" },
  "Крепёж": { src: "/images/hardware-category-20261124.png", alt: "Крепёж для монтажа деревянных изделий" },
};
const PROFILE_IMAGES: Record<string, { src: string; alt: string }> = {
  [JSON.stringify(["timber", "Брусок", "Лиственница"])]: { src: "/images/larch-bar-illustration-20261124.png", alt: "Иллюстрация бруска из лиственницы" },
  [JSON.stringify(["timber", "Брусок", "Хвоя"])]: { src: "/images/pine-bar-illustration-20261124.png", alt: "Иллюстрация бруска из хвойной древесины" },
  [JSON.stringify(["timber", "Вагонка (штиль)", "Ангарская сосна"])]: { src: "/images/profile-wagon-angara-pine-20261124.png", alt: "Иллюстрация вагонки штиль из ангарской сосны" },
  [JSON.stringify(["timber", "Вагонка (штиль)", "Кедр"])]: { src: "/images/profile-wagon-cedar-20261124.png", alt: "Иллюстрация вагонки штиль из кедра" },
  [JSON.stringify(["timber", "Вагонка (штиль)", "Лиственница"])]: { src: "/images/profile-wagon-larch-20261124.png", alt: "Иллюстрация вагонки штиль из лиственницы" },
  [JSON.stringify(["timber", "Доска (прямая)", "Лиственница"])]: { src: "/images/hero-warehouse.png", alt: "Иллюстрация доски из лиственницы на складе" },
  [JSON.stringify(["timber", "Имитация", "Ангарская сосна"])]: { src: "/images/profile-imitation-angara-pine-20261124.png", alt: "Иллюстрация имитации бруса из ангарской сосны" },
  [JSON.stringify(["timber", "Имитация", "Лиственница"])]: { src: "/images/profile-imitation-larch-20261124.png", alt: "Иллюстрация имитации бруса из лиственницы" },
  [JSON.stringify(["timber", "Крашеная 245(3001)", "Ангарская сосна"])]: { src: "/images/direction-finishing.jpg", alt: "Иллюстрация тонированных образцов деревянной отделки" },
  [JSON.stringify(["timber", "Палубная доска", "Лиственница"])]: { src: "/images/direction-lumber.jpg", alt: "Иллюстрация досок для настила из лиственницы" },
  [JSON.stringify(["timber", "Паркет", "Лиственница"])]: { src: "/images/profile-parquet-larch-20261124.png", alt: "Иллюстрация паркета из лиственницы" },
  [JSON.stringify(["timber", "Планкен (косой)", "Лиственница"])]: { src: "/images/direction-facade.jpg", alt: "Иллюстрация фасадной отделки планкеном" },
  [JSON.stringify(["timber", "Планкен (прямой)", "Лиственница"])]: { src: "/images/profile-planken-straight-larch-20261124.png", alt: "Иллюстрация прямого планкена из лиственницы" },
  [JSON.stringify(["timber", "Пол", "Лиственница"])]: { src: "/images/profile-flooring-larch-20261124.png", alt: "Иллюстрация пола из лиственницы" },
  [JSON.stringify(["timber", "Рейка декоративная", "Лиственница"])]: { src: "/images/profile-decorative-larch-rail-20261124.png", alt: "Иллюстрация декоративных реек из лиственницы" },
  [JSON.stringify(["timber", "Рейка строй", "Ангара сосна"])]: { src: "/images/profile-structural-angara-pine-rail-20261124.png", alt: "Иллюстрация строительной рейки из сосны" },
  [JSON.stringify(["timber", "Рейка строй", "Лиственница"])]: { src: "/images/profile-structural-larch-rail-20261124.png", alt: "Иллюстрация строительной рейки из лиственницы" },
  [JSON.stringify(["timber", "Рейка", "Хвоя"])]: { src: "/images/profile-conifer-rail-20261124.png", alt: "Иллюстрация строительной рейки из хвойной древесины" },
  [JSON.stringify(["timber", "Термопланкен(косой)", "Лиственница"])]: { src: "/images/profile-thermo-planken-larch-20261124.png", alt: "Иллюстрация термопланкена из лиственницы" },
  [JSON.stringify(["timber", "Террасная доска", "Лиственница"])]: { src: "/images/lengths-and-batches.png", alt: "Иллюстрация террасной доски из лиственницы" },
  [JSON.stringify(["hardware", "Крепёж", ""])]: { src: "/images/hardware-category-20261124.png", alt: "Иллюстрация крепежа для деревянных изделий" },
};

function normalize(value: string) {
  return value.toLocaleLowerCase("ru-RU").replace(/ё/g, "е").replace(/\s+/g, " ").trim();
}

function formatQuantity(value: number) {
  return new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 3 }).format(value);
}

function formatPrice(amountRub: string) {
  const amount = Number(amountRub);
  return Number.isFinite(amount) ? `${new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 2 }).format(amount)} ₽` : "";
}

function roundQuantity(value: number) {
  return Number(value.toFixed(3));
}

function getProfileKey(product: CatalogProduct) {
  return JSON.stringify([
    product.kind,
    product.category,
    product.species ?? "",
  ]);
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
  synthetic,
}: {
  profile: ProductProfile;
  onAdd: (line: Omit<CartLine, "id">) => void;
  feedItems: Map<string, PublicSiteCatalogItem>;
  feedStatus: "loading" | "fresh" | "stale" | "error";
  synthetic: boolean;
}) {
  const variants = profile.variants;
  const [selectedSku, setSelectedSku] = useState(variants[0]?.sku ?? "");
  const [measurement, setMeasurement] = useState<"linear" | "area">("linear");
  const [quantityInput, setQuantityInput] = useState("1");
  const [finishes, setFinishes] = useState<string[]>([]);
  const [paintColor, setPaintColor] = useState("");
  const selected = variants.find((variant) => variant.sku === selectedSku) ?? variants[0];

  useEffect(() => {
    if (!variants.some((variant) => variant.sku === selectedSku)) {
      setSelectedSku(variants[0]?.sku ?? "");
    }
  }, [selectedSku, variants]);

  if (!selected) return null;

  const feedItem = feedItems.get(selected.sku);

  const image = PROFILE_IMAGES[profile.key] ?? CATEGORY_IMAGES[profile.category];
  const dimensions = [...new Set(variants.map((variant) => variant.dimensions).filter((value): value is string => Boolean(value)))].sort((a, b) => a.localeCompare(b, "ru", { numeric: true }));
  const grades = [...new Set(variants.filter((variant) => variant.dimensions === selected.dimensions).map((variant) => variant.grade ?? ""))].sort((a, b) => a.localeCompare(b, "ru", { numeric: true }));
  const lengths = [...new Map(
    variants
      .filter((variant) => variant.dimensions === selected.dimensions && sameGrade(variant.grade, selected.grade))
      .map((variant) => [variant.lengthM, variant.lengthLabel ?? `${variant.lengthM} м`]),
  )].sort(([left], [right]) => Number(left) - Number(right));
  const isTimber = selected.kind === "timber";
  const feedVariantMatches = Boolean(feedItem && matchesPublishedVariant(feedItem, selected));
  const selectedBaseUnit = feedItem && feedVariantMatches ? canonicalUnitForDisplay(feedItem, selected, isTimber && measurement === "linear" ? "пог. м" : isTimber ? "м²" : selected.unit || "шт") : null;
  const showLiveData = Boolean(feedItem && feedVariantMatches && selectedBaseUnit && (!isTimber || measurement === "area"));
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
    const variant = variants.find((item) => item.dimensions === selected.dimensions && sameGrade(item.grade, selected.grade) && item.lengthM === length);
    if (variant) setSelectedSku(variant.sku);
  }

  function chooseGrade(value: string) {
    const candidates = variants.filter((item) => item.dimensions === selected.dimensions && (item.grade ?? "") === value);
    const variant = closestVariant(candidates, selected, ["lengthM"]);
    if (variant) setSelectedSku(variant.sku);
  }

  function chooseDimensions(value: string) {
    const candidates = variants.filter((item) => item.dimensions === value);
    const variant = closestVariant(candidates, selected, ["grade", "lengthM"]);
    if (variant) setSelectedSku(variant.sku);
  }

  function toggleFinish(finish: string) {
    setFinishes((current) => current.includes(finish)
      ? current.filter((item) => item !== finish)
      : [...current, finish]);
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
      finishes,
      color: finishes.includes("Покраска") ? paintColor.trim() : "",
    });
  }

  return (
    <article className={styles.productCard}>
      {image && (
        <div className={styles.profileImage}>
          <Image src={image.src} alt={`${image.alt}; не фотография конкретной позиции`} fill sizes="(max-width: 760px) 100vw, 50vw" />
        </div>
      )}
      <div className={styles.productMeta}>
        <span className={styles.productKind}>{selected.species || "Крепёж"}</span>
        <span className={styles.sku}>{selected.sku}</span>
      </div>
      <h3>{profile.kind === "hardware" ? "Крепёж" : selected.title}</h3>

      {showLiveData && feedItem && selectedBaseUnit ? (
        <div className={styles.liveData} aria-label="Цена и доступное количество из ERP">
          <div><span>Цена</span><strong>{formatPrice(feedItem.price.amount_rub)} / {displayErpUnit(selectedBaseUnit)}</strong></div>
          <div><span>Доступно</span><strong>{feedItem.quantity.available} {displayErpUnit(selectedBaseUnit)}</strong></div>
            {synthetic && <small>Синтетические данные локального теста</small>}
            {selected.kind === "timber" && <small>Цена указана за м², наличие сверяется по введённым м². Округление ≈ до целых досок — ориентир; отгрузку подтвердит менеджер.</small>}
        </div>
      ) : feedStatus === "fresh" ? (
        <p className={styles.feedHint}>{!feedItem || !feedVariantMatches
          ? "Параметры этой позиции пока не сопоставлены точно; цену и наличие подтвердит менеджер."
          : isTimber && measurement === "linear"
            ? "Для погонного запроса цена и наличие не показываются; количество проверит менеджер."
            : "Единица ERP не совпала с выбранной; цену и наличие подтвердит менеджер."}</p>
      ) : null}

      {isTimber && (
        <div className={styles.selectorGrid}>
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

      {isTimber && (
        <fieldset className={styles.finishes}>
          <legend>Отделка · по желанию</legend>
          <div className={styles.finishOptions}>
            {FINISH_OPTIONS.map((finish) => (
              <label key={finish}>
                <input type="checkbox" checked={finishes.includes(finish)} onChange={() => toggleFinish(finish)} />
                <span>{finish}</span>
              </label>
            ))}
          </div>
          {finishes.includes("Покраска") && (
            <label className={styles.colorField}>
              <span>Пожелание по цвету или коду</span>
              <input value={paintColor} onChange={(event) => setPaintColor(event.target.value)} placeholder="Например, код RAL или название" />
              <small>Доступные краски, образец и стоимость подтвердит менеджер.</small>
            </label>
          )}
        </fieldset>
      )}

      <button className={styles.addButton} type="button" disabled={!canAdd} onClick={addToCart}>Добавить в корзину</button>
    </article>
  );
}

export default function CatalogBrowser({ products }: { products: CatalogProduct[] }) {
  const feed = useSiteCatalog();
  const [query, setQuery] = useState("");
  const [openCategory, setOpenCategory] = useState<string | null>(null);
  const [cart, setCart] = useState<CartLine[]>([]);
  const [cartReady, setCartReady] = useState(false);
  const [lastAdded, setLastAdded] = useState("");
  const normalizedQuery = normalize(query);

  const categories = useMemo(() => {
    const profiles = new Map<string, ProductProfile>();
    for (const product of products) {
      const key = getProfileKey(product);
      const current = profiles.get(key);
      if (current) current.variants.push(product);
      else profiles.set(key, {
        key,
        category: product.category,
        kind: product.kind,
        species: product.species ?? "",
        variants: [product],
      });
    }

    const byCategory = new Map<string, ProductProfile[]>();
    for (const profile of profiles.values()) {
      const matchesQuery = !normalizedQuery || profile.variants.some((product) => normalize([
        product.sku,
        product.title,
        product.category,
        product.species ?? "",
        product.dimensions ?? "",
        product.lengthLabel ?? "",
        product.grade ?? "",
        product.unit ?? "",
        ...product.specs,
      ].join(" ")).includes(normalizedQuery));
      if (!matchesQuery) continue;
      const current = byCategory.get(profile.category) ?? [];
      current.push(profile);
      byCategory.set(profile.category, current);
    }
    return [...byCategory.entries()].map(([category, items]) => ({ category, profiles: items }));
  }, [normalizedQuery, products]);

  const categorySignature = categories.map(({ category }) => category).join("|");
  const variantCount = categories.reduce((total, category) => total + category.profiles.reduce((count, profile) => count + profile.variants.length, 0), 0);
  const profileCount = categories.reduce((total, category) => total + category.profiles.length, 0);

  useEffect(() => {
    setOpenCategory(normalizedQuery ? categories[0]?.category ?? null : null);
  }, [normalizedQuery, categorySignature]);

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
      {feed.mode === "synthetic" && (
        <p className={styles.syntheticBanner} role="status">ЛОКАЛЬНЫЙ ТЕСТ: показанные цена и остаток вымышлены, взяты из синтетического примера. В CRM и ERP ничего не записывается.</p>
      )}
      {feed.status === "stale" && <p className={styles.feedBanner} role="status">Снимок каталога устарел. Цены и остатки скрыты; наличие уточнит менеджер.</p>}
      {feed.status === "error" && <p className={styles.feedBanner} role="status">Синхронизация ERP недоступна. Цены и остатки скрыты; заявку можно передать менеджеру после восстановления связи.</p>}
      {lastAdded && (
        <p className={styles.addStatus} role="status">
          Добавлено: <strong>{lastAdded}</strong> · <Link href="/cart">Открыть корзину</Link>
        </p>
      )}

      <div className={styles.catalogHeading}>
        <h1>Категории</h1>
        <p className={styles.resultCount} aria-live="polite">
          Найдено видов: <strong>{profileCount}</strong> · вариантов: <strong>{variantCount}</strong>
        </p>
      </div>

      {categories.length > 0 ? (
        <div className={styles.categoryGroups}>
          {categories.map(({ category, profiles }, index) => {
            const isOpen = openCategory === category;
            const image = (profiles[0] && PROFILE_IMAGES[profiles[0].key]) ?? CATEGORY_IMAGES[category] ?? {
              src: "/images/direction-lumber.jpg",
              alt: "Доски из лиственницы на складе",
            };
            const variantsInCategory = profiles.reduce((total, profile) => total + profile.variants.length, 0);
            const panelId = `catalog-category-${index}`;

            return (
              <section className={styles.categoryGroup} key={category}>
                <button
                  className={styles.categorySummary}
                  type="button"
                  aria-expanded={isOpen}
                  aria-controls={panelId}
                  onClick={() => setOpenCategory(isOpen ? null : category)}
                >
                  <span className={styles.categoryCopy}>
                    <span className={styles.categoryEyebrow}>Категория</span>
                    <span className={styles.categoryTitle}>{category}</span>
                    <span className={styles.variantCount}>{profiles.length} видов · {variantsInCategory} вариантов</span>
                  </span>
                  <span className={styles.categoryImage}>
                    <Image src={image.src} alt={image.alt} fill sizes="(max-width: 760px) 92px, 250px" />
                  </span>
                  <span className={`${styles.chevron}${isOpen ? ` ${styles.chevronOpen}` : ""}`} aria-hidden="true">⌄</span>
                </button>

                {isOpen && (
                  <div className={styles.categoryPanel} id={panelId}>
                    <div className={styles.profileGrid}>
                      {profiles.map((profile) => {
                        return <ProductProfileCard key={profile.key} profile={profile} onAdd={addToCart}
                          feedItems={feed.itemsBySku}
                          feedStatus={feed.status} synthetic={feed.mode === "synthetic"} />;
                      })}
                    </div>
                  </div>
                )}
              </section>
            );
          })}
        </div>
      ) : (
        <p className={styles.emptyState}>Ничего не найдено. Попробуйте изменить запрос.</p>
      )}

    </div>
  );
}
