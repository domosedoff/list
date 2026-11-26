"use client";

import Image from "next/image";
import { useEffect, useMemo, useState } from "react";
import type catalogData from "./catalog-products.json";
import styles from "./catalog.module.css";

type CatalogProduct = (typeof catalogData.products)[number];
type ProductProfile = {
  key: string;
  category: string;
  kind: string;
  title: string;
  species: string;
  dimensions: string;
  variants: CatalogProduct[];
};
type CartLine = {
  id: string;
  sku: string;
  title: string;
  dimensions: string;
  length: string;
  grade: string;
  quantity: number;
  unit: string;
  boards: number | null;
  roundedQuantity: number;
  finishes: string[];
  color: string;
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

function normalize(value: string) {
  return value.toLocaleLowerCase("ru-RU").replace(/ё/g, "е").replace(/\s+/g, " ").trim();
}

function formatQuantity(value: number) {
  return new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 3 }).format(value);
}

function roundQuantity(value: number) {
  return Number(value.toFixed(3));
}

function getProfileKey(product: CatalogProduct) {
  return JSON.stringify([
    product.kind,
    product.category,
    product.species ?? "",
    product.dimensions ?? "",
    product.kind === "hardware" ? product.title : "",
  ]);
}

function getWidthMm(dimensions: string | null | undefined) {
  const match = dimensions?.match(/[×x]\s*([\d.,]+)\s*мм/i);
  return match ? Number(match[1].replace(",", ".")) : null;
}

function ProductProfileCard({
  profile,
  onAdd,
}: {
  profile: ProductProfile;
  onAdd: (line: Omit<CartLine, "id">) => void;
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

  const image = CATEGORY_IMAGES[profile.category] ?? {
    src: "/images/direction-lumber.jpg",
    alt: "Доски из лиственницы на складе",
  };

  const lengths = [...new Map(
    variants
      .filter((variant) => variant.grade === selected.grade)
      .map((variant) => [variant.lengthM, variant.lengthLabel ?? `${variant.lengthM} м`]),
  )].sort(([left], [right]) => Number(left) - Number(right));
  const grades = [...new Set(
    variants
      .filter((variant) => variant.lengthM === selected.lengthM)
      .map((variant) => variant.grade)
      .filter((grade): grade is string => Boolean(grade)),
  )];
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
      ? measurement === "linear"
        ? `${formatQuantity(requested)} пог. м → ${boards} ${boards === 1 ? "доска" : "досок"} × ${formatQuantity(lengthM)} м = ${formatQuantity(rounded)} пог. м`
        : `${formatQuantity(requested)} м² → ${boards} ${boards === 1 ? "доска" : "досок"} × ${formatQuantity(lengthM)} м = около ${formatQuantity(rounded)} м² по номинальной ширине ${formatQuantity(widthMm ?? 0)} мм`
      : !isTimber
        ? `${formatQuantity(rounded)} ${unitLabel}`
        : "Для этого размера расчёт площади уточнит менеджер.";

  function chooseLength(value: string) {
    const length = Number(value);
    const variant = variants.find((item) => item.lengthM === length && item.grade === selected.grade);
    if (variant) setSelectedSku(variant.sku);
  }

  function chooseGrade(value: string) {
    const variant = variants.find((item) => item.grade === value && item.lengthM === selected.lengthM);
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
      <div className={styles.profileImage}>
        <Image src={image.src} alt={image.alt} fill sizes="(max-width: 760px) 100vw, 50vw" />
        <span className={styles.imageCaption}>Иллюстрация категории</span>
      </div>
      <div className={styles.productMeta}>
        <span className={styles.productKind}>{selected.species || "Крепёж"}</span>
        <span className={styles.sku}>{selected.sku}</span>
      </div>
      <h3>{selected.title}</h3>
      {profile.dimensions && <p className={styles.dimensions}>Сечение: {profile.dimensions}</p>}

      {isTimber && (
        <div className={styles.selectorGrid}>
          <label>
            <span>Длина</span>
            {lengths.length > 1 ? (
              <select value={selected.lengthM ?? ""} onChange={(event) => chooseLength(event.target.value)}>
                {lengths.map(([length, label]) => <option key={length} value={length ?? ""}>{label}</option>)}
              </select>
            ) : <strong>{selected.lengthLabel}</strong>}
          </label>
          <label>
            <span>Сорт</span>
            {grades.length > 1 ? (
              <select value={selected.grade ?? ""} onChange={(event) => chooseGrade(event.target.value)}>
                {grades.map((grade) => <option key={grade} value={grade}>{grade}</option>)}
              </select>
            ) : <strong>{selected.grade || "Не указан"}</strong>}
          </label>
        </div>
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
      {isTimber && measurement === "area" && (
        <p className={styles.calculationNote}>Площадь предварительная: полезную ширину профиля подтвердит менеджер.</p>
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
  const [query, setQuery] = useState("");
  const [openCategory, setOpenCategory] = useState<string | null>(null);
  const [cart, setCart] = useState<CartLine[]>([]);
  const normalizedQuery = normalize(query);

  const visibleProducts = useMemo(() => {
    if (!normalizedQuery) return products;
    return products.filter((product) => normalize([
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
  }, [normalizedQuery, products]);

  const categories = useMemo(() => {
    const profiles = new Map<string, ProductProfile>();
    for (const product of visibleProducts) {
      const key = getProfileKey(product);
      const current = profiles.get(key);
      if (current) current.variants.push(product);
      else profiles.set(key, {
        key,
        category: product.category,
        kind: product.kind,
        title: product.title,
        species: product.species ?? "",
        dimensions: product.dimensions ?? "",
        variants: [product],
      });
    }

    const byCategory = new Map<string, ProductProfile[]>();
    for (const profile of profiles.values()) {
      const current = byCategory.get(profile.category) ?? [];
      current.push(profile);
      byCategory.set(profile.category, current);
    }
    return [...byCategory.entries()].map(([category, items]) => ({ category, profiles: items }));
  }, [visibleProducts]);

  const categorySignature = categories.map(({ category }) => category).join("|");
  const variantCount = visibleProducts.length;
  const profileCount = categories.reduce((total, category) => total + category.profiles.length, 0);

  useEffect(() => {
    setOpenCategory(normalizedQuery ? categories[0]?.category ?? null : null);
  }, [normalizedQuery, categorySignature]);

  function addToCart(line: Omit<CartLine, "id">) {
    const id = typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random()}`;
    setCart((current) => [...current, { ...line, id }]);
  }

  return (
    <div className={styles.catalogBrowser}>
      <label className={styles.searchField}>
        <span>Поиск по названию, размеру или коду товара</span>
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Например: планкен, 3 м, 20 × 140 мм"
        />
      </label>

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
            const image = CATEGORY_IMAGES[category] ?? {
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
                    <span className={styles.imageCaption}>Иллюстрация категории</span>
                  </span>
                  <span className={`${styles.chevron}${isOpen ? ` ${styles.chevronOpen}` : ""}`} aria-hidden="true">⌄</span>
                </button>

                {isOpen && (
                  <div className={styles.categoryPanel} id={panelId}>
                    <div className={styles.profileGrid}>
                      {profiles.map((profile) => <ProductProfileCard key={profile.key} profile={profile} onAdd={addToCart} />)}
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

      <section className={styles.cart} aria-labelledby="catalog-cart-title">
        <div className={styles.cartHeading}>
          <h2 id="catalog-cart-title">Корзина</h2>
          <span>{cart.length} {cart.length === 1 ? "позиция" : "позиций"}</span>
          {cart.length > 0 && <button type="button" onClick={() => setCart([])}>Очистить</button>}
        </div>
        {cart.length ? (
          <ul className={styles.cartList}>
            {cart.map((line) => (
              <li key={line.id}>
                <div>
                  <strong>{line.title}</strong>
                  <span>{[line.dimensions, line.length, line.grade && `Сорт ${line.grade}`, line.sku].filter(Boolean).join(" · ")}</span>
                  <span>
                    {line.boards !== null
                      ? `${line.quantity} ${line.unit} → ${line.boards} досок, около ${formatQuantity(line.roundedQuantity)} ${line.unit}`
                      : `${formatQuantity(line.roundedQuantity)} ${line.unit}`}
                  </span>
                  {line.finishes.length > 0 && <span>Отделка: {line.finishes.join(", ")}{line.color ? ` · цвет: ${line.color}` : ""}</span>}
                </div>
                <button type="button" aria-label={`Удалить ${line.title} из корзины`} onClick={() => setCart((current) => current.filter((item) => item.id !== line.id))}>Удалить</button>
              </li>
            ))}
          </ul>
        ) : (
          <p className={styles.emptyCart}>Пока пусто. Выберите длину, сорт и количество в категории.</p>
        )}
        <p className={styles.cartNote}>Корзина пока хранится только в открытой странице. Заявка не отправляется, остаток не резервируется; цены и наличие уточнит менеджер.</p>
      </section>
    </div>
  );
}
