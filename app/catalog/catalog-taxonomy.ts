export type CatalogProductIdentity = {
  sku: string;
  kind: string;
  category: string;
  species?: string | null;
};

export type CatalogProfileGroup<T extends CatalogProductIdentity> = {
  key: string;
  category: string;
  kind: string;
  sourceCategories: string[];
  materials: string[];
  variants: T[];
};

export type CatalogFamily<T extends CatalogProductIdentity> = {
  key: string;
  label: string;
  kind: string;
  sourceCategories: string[];
  profiles: Array<CatalogProfileGroup<T>>;
};

export type CatalogNavigationProfile = {
  key: string;
  category: string;
  kind: string;
  sourceCategories: string[];
  materials: string[];
};

export type CatalogNavigationFamily = {
  key: string;
  label: string;
  kind: string;
  sourceCategories: string[];
  profiles: CatalogNavigationProfile[];
};

type CategoryPresentation = {
  familyKey: string;
  familyLabel: string;
  profileKey: string;
  profileLabel: string;
};

const wagonkaCategories = new Set(["Вагонка (штиль)", "Вагонка(штиль)"]);

const categoryPresentation: Record<string, CategoryPresentation> = {
  "Планкен": {
    familyKey: "planken",
    familyLabel: "Планкен",
    profileKey: "planken-unspecified",
    profileLabel: "Планкен — профиль не указан",
  },
  "Планкен (прямой)": {
    familyKey: "planken",
    familyLabel: "Планкен",
    profileKey: "planken-straight",
    profileLabel: "Планкен — прямой",
  },
  "Планкен (косой)": {
    familyKey: "planken",
    familyLabel: "Планкен",
    profileKey: "planken-slanted",
    profileLabel: "Планкен — косой",
  },
  "Рейка": {
    familyKey: "rail",
    familyLabel: "Рейка",
    profileKey: "rail-unspecified",
    profileLabel: "Рейка — тип не указан",
  },
  "Рейка декоративная": {
    familyKey: "rail",
    familyLabel: "Рейка",
    profileKey: "rail-decorative",
    profileLabel: "Рейка декоративная",
  },
  "Рейка строительная": {
    familyKey: "rail",
    familyLabel: "Рейка",
    profileKey: "rail-structural",
    profileLabel: "Рейка строительная",
  },
};

export function displayCategory(category: string): string {
  return category === "Вагонка(штиль)" ? "Вагонка (штиль)" : category;
}

function presentationForCategory(category: string): CategoryPresentation {
  const configured = categoryPresentation[category];
  if (configured) return configured;
  if (wagonkaCategories.has(category)) {
    return {
      familyKey: "wagonka-shtil",
      familyLabel: "Вагонка (штиль)",
      profileKey: "wagonka-shtil",
      profileLabel: "Вагонка (штиль)",
    };
  }
  const label = displayCategory(category);
  return {
    familyKey: `source:${category}`,
    familyLabel: label,
    profileKey: `source:${category}`,
    profileLabel: label,
  };
}

export function catalogProfileKey(kind: string, category: string): string {
  return JSON.stringify([kind, presentationForCategory(category).profileKey]);
}

function uniqueSorted(values: Array<string | null | undefined>): string[] {
  return [...new Set(values.filter((value): value is string => Boolean(value)))].sort((a, b) => a.localeCompare(b, "ru", { numeric: true }));
}

export function groupCatalogProfiles<T extends CatalogProductIdentity>(products: T[]): CatalogProfileGroup<T>[] {
  const groups = new Map<string, CatalogProfileGroup<T>>();
  for (const product of products) {
    const presentation = presentationForCategory(product.category);
    const key = catalogProfileKey(product.kind, product.category);
    const group = groups.get(key);
    if (group) {
      group.variants.push(product);
      if (!group.sourceCategories.includes(product.category)) group.sourceCategories.push(product.category);
      if (product.species && !group.materials.includes(product.species)) group.materials.push(product.species);
    } else {
      groups.set(key, {
        key,
        kind: product.kind,
        category: presentation.profileLabel,
        sourceCategories: [product.category],
        materials: product.species ? [product.species] : [],
        variants: [product],
      });
    }
  }
  return [...groups.values()]
    .map((group) => ({ ...group, sourceCategories: uniqueSorted(group.sourceCategories), materials: uniqueSorted(group.materials) }))
    .sort((left, right) => left.category.localeCompare(right.category, "ru", { numeric: true }));
}

export function groupCatalogFamilies<T extends CatalogProductIdentity>(products: T[]): CatalogFamily<T>[] {
  const families = new Map<string, CatalogFamily<T>>();
  for (const profile of groupCatalogProfiles(products)) {
    const presentation = presentationForCategory(profile.sourceCategories[0]);
    const key = JSON.stringify([profile.kind, presentation.familyKey]);
    const family = families.get(key);
    if (family) {
      family.profiles.push(profile);
      for (const category of profile.sourceCategories) {
        if (!family.sourceCategories.includes(category)) family.sourceCategories.push(category);
      }
    } else {
      families.set(key, {
        key,
        label: presentation.familyLabel,
        kind: profile.kind,
        sourceCategories: [...profile.sourceCategories],
        profiles: [profile],
      });
    }
  }
  return [...families.values()]
    .map((family) => ({
      ...family,
      sourceCategories: uniqueSorted(family.sourceCategories),
      profiles: [...family.profiles].sort((left, right) => left.category.localeCompare(right.category, "ru", { numeric: true })),
    }))
    .sort((left, right) => left.label.localeCompare(right.label, "ru", { numeric: true }));
}

export function buildCatalogNavigation<T extends CatalogProductIdentity>(products: T[]): CatalogNavigationFamily[] {
  return groupCatalogFamilies(products).map((family) => ({
    key: family.key,
    label: family.label,
    kind: family.kind,
    sourceCategories: family.sourceCategories,
    profiles: family.profiles.map(({ key, category, kind, sourceCategories, materials }) => ({
      key,
      category,
      kind,
      sourceCategories,
      materials,
    })),
  }));
}

export function mergeCatalogNavigation<T extends CatalogProductIdentity>(
  navigation: CatalogNavigationFamily[],
  publishedProducts: T[],
  feedStatus: "loading" | "fresh" | "stale" | "error",
): Array<Omit<CatalogNavigationFamily, "profiles"> & { profiles: Array<CatalogNavigationProfile & { variants: T[] }> }> {
  const activeProfiles = new Map<string, CatalogProfileGroup<T>>();
  if (feedStatus === "fresh") {
    for (const family of groupCatalogFamilies(publishedProducts)) {
      for (const profile of family.profiles) activeProfiles.set(profile.key, profile);
    }
  }
  return navigation.map((family) => ({
    ...family,
    profiles: family.profiles.map((profile) => ({
      ...profile,
      variants: activeProfiles.get(profile.key)?.variants ?? [],
    })),
  }));
}

export function sourceMaterialOptions<T extends CatalogProductIdentity>(products: T[]): string[] {
  return uniqueSorted(products.filter((product) => product.kind === "timber").map((product) => product.species));
}
