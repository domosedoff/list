export const catalogFamilyVisuals = {
  "Брусок": { id: "bar", illustration: "larch-bar-illustration-20261124.png" },
  "Вагонка": { id: "lining", illustration: "profile-wagon-larch-20261124.png" },
  "Доска (прямая)": { id: "straight-board", illustration: "family-boards.svg" },
  "Имитация бруса": { id: "timber-imitation", illustration: "profile-imitation-larch-20261124.png" },
  "Крашеная 245(3001)": { id: "painted-board", illustration: "family-painted.svg" },
  "Крепёж": { id: "hardware", illustration: "hardware-category-20261124.png" },
  "Палубная доска": { id: "deck-board", illustration: "family-boards.svg" },
  "Палубная / террасная доска": { id: "terrace-board", illustration: "family-terrace.svg" },
  "Паркет": { id: "parquet", illustration: "profile-parquet-larch-20261124.png" },
  "Масло": { id: "oil", illustration: "finishing-oil.png" },
  "Планкен": { id: "planken", illustration: "profile-planken-straight-larch-20261124.png" },
  "Половая доска": { id: "floorboard", illustration: "profile-flooring-larch-20261124.png" },
  "Рейка": { id: "rail", illustration: "profile-decorative-larch-rail-20261124.png" },
  "Термо косой": { id: "thermo-slanted", illustration: "family-thermo.svg" },
  "Термопланкен(косой)": { id: "thermo-planken", illustration: "profile-thermo-planken-larch-20261124.png" },
  "Террасная доска": { id: "terrace-board", illustration: "family-terrace.svg" },
} as const;

type FamilyVisual = typeof catalogFamilyVisuals[keyof typeof catalogFamilyVisuals];
export type CatalogFamilyPhotoKey = `catalog.${FamilyVisual["id"]}.photo`;
export type CatalogFamilyImages = Partial<Record<CatalogFamilyPhotoKey, string>>;
export const catalogFamilyPhotoKeys = [...new Set(Object.values(catalogFamilyVisuals)
  .map(({ id }): CatalogFamilyPhotoKey => `catalog.${id}.photo`))];
export const fallbackFamilyIllustration = "family-boards.svg";

export function selectCatalogFamilyImages(images: CatalogFamilyImages): CatalogFamilyImages {
  return Object.fromEntries(catalogFamilyPhotoKeys.flatMap((key) => images[key] ? [[key, images[key]]] : []));
}
