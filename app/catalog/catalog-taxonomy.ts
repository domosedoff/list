export type CatalogProductIdentity = {
  sku: string;
  kind: string;
  category: string;
};

export type CatalogProfileGroup<T extends CatalogProductIdentity> = {
  key: string;
  category: string;
  kind: string;
  variants: T[];
};

export function displayCategory(category: string): string {
  return category === "Вагонка(штиль)" ? "Вагонка (штиль)" : category;
}

export function groupCatalogProfiles<T extends CatalogProductIdentity>(products: T[]): CatalogProfileGroup<T>[] {
  const groups = new Map<string, CatalogProfileGroup<T>>();
  for (const product of products) {
    const category = displayCategory(product.category);
    const key = JSON.stringify([product.kind, category]);
    const group = groups.get(key);
    if (group) group.variants.push(product);
    else groups.set(key, { key, kind: product.kind, category, variants: [product] });
  }
  return [...groups.values()].sort((left, right) => left.category.localeCompare(right.category, "ru", { numeric: true }));
}

const families: Record<string, string> = {
  "Вагонка (штиль)": "Вагонка",
  "Планкен (прямой)": "Планкен",
  "Планкен (косой)": "Планкен",
  "Рейка декоративная": "Рейка",
  "Рейка строительная": "Рейка",
  "Имитация": "Имитация бруса",
  "Пол": "Половая доска",
  "Паркет": "Паркетная доска",
};

export const catalogTasks = {
  terrace: { title: "Терраса", categories: ["Террасная доска", "Палубная доска"] },
  indoorFloor: { title: "Пол внутри", categories: ["Пол", "Паркет"] },
  facade: { title: "Фасад", categories: [] },
  ceiling: { title: "Потолок", categories: [] },
  falseBeams: { title: "Фальшбалки", categories: [] },
} as const;

export type CatalogTask = keyof typeof catalogTasks;
export function familyName(category: string): string {
  const display = displayCategory(category);
  return Object.prototype.hasOwnProperty.call(families, display) ? families[display] : display;
}

export function correctedLarchName(value: string): string {
  return value.replace(/Листвинница/giu, (word) => word === word.toLowerCase() ? "лиственница" : "Лиственница");
}

export function matchesCatalogSelection(
  product: CatalogProductIdentity & { species: string | null },
  filters: { task?: string; family?: string; material?: string },
): boolean {
  const task = filters.task && Object.prototype.hasOwnProperty.call(catalogTasks, filters.task) ? catalogTasks[filters.task as CatalogTask] : null;
  return (!task || (task.categories as readonly string[]).includes(product.category))
    && (!filters.family || familyName(product.category) === filters.family)
    && (!filters.material || correctedLarchName(product.species ?? "") === correctedLarchName(filters.material));
}
