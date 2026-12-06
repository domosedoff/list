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
  "Планкен": "Планкен",
  "Термо косой": "Планкен",
  "Термопланкен(косой)": "Планкен",
  "Палубная доска": "Палубная / террасная доска",
  "Террасная доска": "Палубная / террасная доска",
  "Паркетная доска": "Паркет",
};

export const priorityFamilies = [
  "Планкен", "Вагонка", "Палубная / террасная доска", "Брусок", "Паркет", "Крепёж", "Масло",
] as const;

export function isPublicCatalogCategory(category: string): boolean {
  return !/^крашен/iu.test(category.trim());
}

export function sortCatalogFamilies(left: string, right: string): number {
  const rank = (name: string) => {
    const index = (priorityFamilies as readonly string[]).indexOf(name);
    return index === -1 ? priorityFamilies.length : index;
  };
  return rank(left) - rank(right) || left.localeCompare(right, "ru");
}

export function catalogSubtype(category: string): string {
  switch (category) {
    case "Планкен (прямой)": return "Планкен прямой";
    case "Планкен (косой)": return "Планкен косой";
    case "Термо косой":
    case "Термопланкен(косой)": return "Термопланкен";
    case "Палубная доска": return "Гладкая";
    case "Террасная доска": return "Вельвет";
    default: return "";
  }
}

const subtypeOrder = ["Планкен прямой", "Планкен косой", "Термопланкен", "Гладкая", "Вельвет", ""];
export function groupCatalogSubtypes<T extends CatalogProductIdentity>(profiles: CatalogProfileGroup<T>[]) {
  return subtypeOrder.flatMap((label) => {
    const matches = profiles.filter(({ category }) => catalogSubtype(category) === label);
    return matches.length ? [{ label, profiles: matches }] : [];
  });
}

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
  return isPublicCatalogCategory(product.category)
    && (!task || (task.categories as readonly string[]).includes(product.category))
    && (!filters.family || familyName(product.category) === familyName(filters.family))
    && (!filters.material || correctedLarchName(product.species ?? "") === correctedLarchName(filters.material));
}
