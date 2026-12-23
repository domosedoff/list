// Generated illustrations, not photographs. Each is bound to one exact catalog variant.
const images = Object.freeze({
  "41KM-0098": { path: "/catalog-illustrations/generated-41km-0098.webp", sha256: "950bb6f5c8f09fe0843d9d4eae0a8b9a0146788c270ae4ee363f6021860c382f",
    category: "Планкен (прямой)", species: "Листвинница", dimensions: "20 × 140 мм", lengthM: 4, grade: "Экстра" },
  "INV-4B96E984DF5EAA74": { path: "/catalog-illustrations/generated-inv-4b96e984df5eaa74.webp", sha256: "cc2aa8eb74e9ce4c093b1b586d5a5a15ca382c41c207de9a3e07c182a6bbd5ca",
    category: "Планкен (косой)", species: "Листвинница", dimensions: "20 × 140 мм", lengthM: 4, grade: "Экстра" },
});

/** @param {{sku:string,category:string,species?:string|null,dimensions?:string|null,lengthM?:number|null,grade?:string|null}} product */
export function generatedProductImage(product) {
  if (!Object.hasOwn(images, product.sku)) return null;
  const image = images[product.sku];
  return image.category === product.category && image.species === product.species
    && image.dimensions === product.dimensions && image.lengthM === product.lengthM
    && image.grade === product.grade ? image : null;
}

/** @param {{sku:string,category:string,species?:string|null,dimensions?:string|null,lengthM?:number|null,grade?:string|null,photo?:string}} product */
export function isBoundGeneratedImage(product) {
  return generatedProductImage(product)?.path === product.photo && typeof product.photo === "string";
}
