import type { PublicSiteCatalogItem } from "./site-public-api";

export type SiteVariant = {
  sku: string;
  kind: string;
  dimensions: string | null;
  lengthM: number | null;
  unit: string | null;
};

function finitePositive(value: string): number | null {
  if (!/^\d+(?:[.,]\d+)?$/.test(value)) return null;
  const number = Number(value.replace(",", "."));
  return Number.isFinite(number) && number > 0 ? number : null;
}

function millimeters(dimension: { value: string; unit: string }): number | null {
  const value = finitePositive(dimension.value);
  if (value === null) return null;
  if (dimension.unit === "mm" || dimension.unit === "мм") return value;
  if (dimension.unit === "m" || dimension.unit === "м") return value * 1000;
  return null;
}

function meters(dimension: { value: string; unit: string }): number | null {
  const value = finitePositive(dimension.value);
  if (value === null) return null;
  if (dimension.unit === "m" || dimension.unit === "м") return value;
  if (dimension.unit === "mm" || dimension.unit === "мм") return value / 1000;
  return null;
}

export function matchesPublishedVariant(item: PublicSiteCatalogItem, product: SiteVariant): boolean {
  if (item.sku !== product.sku) return false;
  if (product.kind !== "timber") return product.dimensions === null && !product.lengthM && item.dimensions.length === 0;

  const size = product.dimensions?.match(/^\s*(\d+(?:[.,]\d+)?)\s*[×xх]\s*(\d+(?:[.,]\d+)?)\s*(?:мм|mm)\s*$/i);
  if (!size || !product.lengthM || item.dimensions.length !== 3) return false;
  const byKey = new Map(item.dimensions.map((dimension) => [dimension.key, dimension]));
  if (byKey.size !== 3 || !byKey.has("length") || !byKey.has("thickness") || !byKey.has("width")) return false;

  const expectedThickness = finitePositive(size[1]);
  const expectedWidth = finitePositive(size[2]);
  const actualThickness = millimeters(byKey.get("thickness")!);
  const actualWidth = millimeters(byKey.get("width")!);
  const actualLength = meters(byKey.get("length")!);
  return expectedThickness !== null && expectedWidth !== null
    && actualThickness !== null && actualWidth !== null && actualLength !== null
    && Math.abs(actualThickness - expectedThickness) < 0.000001
    && Math.abs(actualWidth - expectedWidth) < 0.000001
    && Math.abs(actualLength - product.lengthM) < 0.000000001;
}

export function hasCanonicalBaseUnit(item: PublicSiteCatalogItem): boolean {
  return Boolean(item.quantity.unit)
    && item.price.basis_unit === item.quantity.unit
    && item.quantity_input.units.includes(item.quantity.unit);
}

export function canonicalUnitForDisplay(item: PublicSiteCatalogItem, product: SiteVariant, displayUnit: string): string | null {
  if (!hasCanonicalBaseUnit(item)) return null;
  if (product.kind === "timber" && displayUnit === "м²") {
    return item.quantity.unit === "м2" || item.quantity.unit === "м²" ? item.quantity.unit : null;
  }
  return item.quantity.unit === displayUnit ? item.quantity.unit : null;
}

export function displayErpUnit(unit: string): string {
  return unit === "м2" ? "м²" : unit;
}
