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

const bare = (unit: string) => unit.toLowerCase().replace(/[\s.]/gu, "");
const area = (unit: string) => ["м2", "м²", "m2", "m²"].includes(bare(unit));
export const isLinearPriceUnit = (unit: string) => ["погм", "мпог", "мп", "linear_m"].includes(bare(unit));

export function calculateLinePricing(item: PublicSiteCatalogItem, product: Product, displayUnit: string, requested: number) {
  const { amount_kopecks: rate, basis_unit: basis } = item.price;
  if (!Number.isSafeInteger(rate) || rate <= 0 || !Number.isFinite(requested) || requested <= 0 || requested > 1_000_000_000) return null;
  let unit = basis;
  if (product.kind === "timber") {
    if (area(basis) && area(displayUnit)) unit = "м²";
    else if (isLinearPriceUnit(basis) && isLinearPriceUnit(displayUnit)) unit = "пог. м";
    else return null; // Nominal width does not establish usable coverage or a linear-metre price.
  } else if (bare(basis) !== bare(displayUnit) || !Number.isSafeInteger(requested)) return null;

  const fixed = requested.toFixed(9);
  const basisQuantity = Number(fixed);
  if (basisQuantity <= 0) return null;
  const atoms = BigInt(fixed.replace(".", ""));
  const total = (BigInt(rate) * atoms + BigInt(500_000_000)) / BigInt(1_000_000_000);
  if (total > BigInt(Number.MAX_SAFE_INTEGER)) return null;
  return { unitKopecks: rate, lineKopecks: Number(total), unit, basisQuantity };
}
