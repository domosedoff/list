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
