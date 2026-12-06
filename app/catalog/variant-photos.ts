type Variant = {
  sku: string;
  kind: string;
  category: string;
  species: string | null;
  grade: string | null;
  photo?: string;
};

const assetUrl = /^\/api\/site\/content\/[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/u;

/** Exact SKU first, then published examples of the same material and grade in this product profile. */
export function photosForVariant(selected: Variant, variants: readonly Variant[]) {
  const photos: { src: string; exact: boolean }[] = [];
  const add = (src: string | undefined, exact: boolean) => {
    if (src && assetUrl.test(src) && !photos.some((photo) => photo.src === src)) photos.push({ src, exact });
  };
  add(selected.photo, true);
  if (selected.kind === "timber" && selected.species && selected.grade) {
    for (const variant of variants) {
      if (photos.length >= 4) break;
      if (variant.sku === selected.sku || variant.kind !== selected.kind || variant.category !== selected.category
        || variant.species !== selected.species || variant.grade !== selected.grade) continue;
      add(variant.photo, false);
    }
  }
  return photos;
}
