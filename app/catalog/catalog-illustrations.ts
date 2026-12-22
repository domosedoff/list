import { displayCategory } from "./catalog-taxonomy";

// Illustrations represent a profile and species, never a verified SKU photograph.
const illustrations: Record<string, string> = {
  "[\"Крепёж\",\"\"]": "/images/hardware-category-20261124.png",
  "[\"Брусок\",\"Листвинница\"]": "/images/larch-bar-illustration-20261124.png",
  "[\"Брусок\",\"Хвоя(ель,сосна)\"]": "/images/pine-bar-illustration-20261124.png",
  "[\"Вагонка (штиль)\",\"Ангарская сосна\"]": "/images/profile-wagon-angara-pine-20261124.png",
  "[\"Вагонка (штиль)\",\"Кедр\"]": "/images/profile-wagon-cedar-20261124.png",
  "[\"Вагонка (штиль)\",\"Листвинница\"]": "/images/profile-wagon-larch-20261124.png",
  "[\"Доска (прямая)\",\"Листвинница\"]": "/images/generated/board-straight.webp",
  "[\"Имитация\",\"Ангарская сосна\"]": "/images/profile-imitation-angara-pine-20261124.png",
  "[\"Имитация\",\"Листвинница\"]": "/images/profile-imitation-larch-20261124.png",
  "[\"Крашеная 245(3001)\",\"Ангарская сосна\"]": "/images/generated/board-painted.webp",
  "[\"Палубная доска\",\"Листвинница\"]": "/images/generated/deck-smooth.webp",
  "[\"Паркет\",\"Листвинница\"]": "/images/profile-parquet-larch-20261124.png",
  "[\"Планкен (косой)\",\"Листвинница\"]": "/images/generated/planken-beveled.webp",
  "[\"Планкен (прямой)\",\"Листвинница\"]": "/images/profile-planken-straight-larch-20261124.png",
  "[\"Планкен\",\"Листвинница\"]": "/images/generated/planken.webp",
  "[\"Пол\",\"Листвинница\"]": "/images/profile-flooring-larch-20261124.png",
  "[\"Рейка\",\"Хвоя(ель,сосна)\"]": "/images/profile-conifer-rail-20261124.png",
  "[\"Рейка декоративная\",\"Листвинница\"]": "/images/profile-decorative-larch-rail-20261124.png",
  "[\"Рейка строительная\",\"Листвинница\"]": "/images/profile-structural-larch-rail-20261124.png",
  "[\"Термо косой\",\"Листвинница\"]": "/images/generated/thermo-beveled.webp",
  "[\"Термопланкен(косой)\",\"Листвинница\"]": "/images/generated/thermo-planken.webp",
  "[\"Террасная доска\",\"Листвинница\"]": "/images/generated/terrace.webp",
};

export function catalogIllustration(category: string, species: string | null): string | null {
  return illustrations[JSON.stringify([displayCategory(category), species ?? ""])] ?? null;
}
