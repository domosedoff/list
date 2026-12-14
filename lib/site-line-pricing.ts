import type { PublicSiteCatalogItem } from "./site-public-api";

type Product = { kind: string; dimensions: string | null; lengthM: number | null };
const fmt = new Intl.NumberFormat("ru-RU", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function formatSiteMoney(kopecks: number): string {
  return fmt.format(kopecks / 100) + " ₽";
}

export function widthInMillimeters(dimensions: string | null): number | null {
  const match = dimensions?.match(/[×xх]\s*([\d.,]+)\s*(?:мм|mm)/iu);
  const width = match ? Number(match[1].replace(",", ".")) : NaN;
  return Number.isFinite(width) && width > 0 ? width : null;
}

export function calculateLinePricing(item: PublicSiteCatalogItem, product: Product, displayUnit: string, roundedQuantity: number) {
  const { amount_kopecks: rate, basis_unit: basis } = item.price;
  if (!Number.isSafeInteger(rate) || rate <= 0 || !Number.isFinite(roundedQuantity) || roundedQuantity <= 0) return null;
  const bare = (s: string) => s.toLowerCase().replace(/[\s.]/gu, "");
  const area = (s: string) => ["м2", "м²", "m2", "m²"].includes(bare(s));
  const linear = (s: string) => ["погм", "мпог", "мп"].includes(bare(s));
  let factor = 1;
  let unit = basis;
  if (product.kind === "timber") {
    const conversion = area(basis) && linear(displayUnit) || linear(basis) && area(displayUnit);
    if (conversion) {
      const width = (widthInMillimeters(product.dimensions) ?? 0) / 1000;
      if (width <= 0) return null;
      factor = area(basis) ? width : 1 / width;
    } else if (!(area(basis) && area(displayUnit)) && !(linear(basis) && linear(displayUnit)) && bare(basis) !== bare(displayUnit)) {
      return null;
    }
    unit = area(displayUnit) ? "м²" : linear(displayUnit) ? "пог. м" : basis;
  } else if (bare(basis) !== bare(displayUnit)) {
    return null;
  }
  // Convert the entire quantity before rounding money so a displayed unit rate rounded to kopecks never compounds rounding.
  const basisQuantity = Number((roundedQuantity * factor).toFixed(9));
  const unitKopecks = Math.round(rate * factor + 1e-8);
  const lineKopecks = Math.round(rate * basisQuantity + 1e-8);
  return Number.isSafeInteger(lineKopecks) && basisQuantity > 0 ? { unitKopecks, lineKopecks, unit, basisQuantity } : null;
}
