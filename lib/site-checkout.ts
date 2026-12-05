import type { CartLine } from "../app/catalog/cart-storage";
import type { PublicSiteCatalogItem, PublicSiteDimension, StockValidationLine } from "./site-public-api";

export const MAX_STOCK_VALIDATION_LINES = 100;

export type SiteVariant = {
  sku: string;
  kind: string;
  dimensions: string | null;
  lengthM: number | null;
  unit: string | null;
};

type CartRequestLine = Pick<CartLine, "sku" | "dimensions" | "lengthM" | "unit" | "quantity">;

function positiveDecimal(value: string): number | null {
  if (!/^\d+(?:[.,]\d+)?$/u.test(value)) return null;
  const number = Number(value.replace(",", "."));
  return Number.isFinite(number) && number > 0 ? number : null;
}

function millimeters(dimension: PublicSiteDimension): number | null {
  const value = positiveDecimal(dimension.value);
  if (value === null) return null;
  if (dimension.unit === "mm" || dimension.unit === "мм") return value;
  if (dimension.unit === "m" || dimension.unit === "м") return value * 1000;
  return null;
}

function meters(dimension: PublicSiteDimension): number | null {
  const value = positiveDecimal(dimension.value);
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
  const thickness = positiveDecimal(size[1]);
  const width = positiveDecimal(size[2]);
  const actualThickness = millimeters(byKey.get("thickness")!);
  const actualWidth = millimeters(byKey.get("width")!);
  const actualLength = meters(byKey.get("length")!);
  return thickness !== null && width !== null && actualThickness !== null && actualWidth !== null && actualLength !== null
    && Math.abs(actualThickness - thickness) < 0.000001
    && Math.abs(actualWidth - width) < 0.000001
    && Math.abs(actualLength - product.lengthM) < 0.000000001;
}

export function findPublishedVariant(items: PublicSiteCatalogItem[], product: SiteVariant): PublicSiteCatalogItem | null {
  const matches = items.filter((item) => matchesPublishedVariant(item, product));
  return matches.length === 1 ? matches[0] : null;
}

export function filterPublishedProducts<T extends SiteVariant>(
  products: T[],
  feedStatus: string,
  feedMode: string | null,
  items: PublicSiteCatalogItem[],
): T[] {
  if (feedStatus !== "fresh" || (feedMode !== "live" && feedMode !== "synthetic")) return [];
  return products.filter((product) => findPublishedVariant(items, product) !== null);
}

function stockDimensions(product: SiteVariant, published: PublicSiteCatalogItem | null): PublicSiteDimension[] | null {
  if (published) return published.dimensions;
  if (product.kind !== "timber") return product.dimensions === null && !product.lengthM ? [] : null;
  const size = product.dimensions?.match(/^\s*(\d+(?:[.,]\d+)?)\s*[×xх]\s*(\d+(?:[.,]\d+)?)\s*(?:мм|mm)\s*$/i);
  if (!size || !product.lengthM || !Number.isFinite(product.lengthM) || product.lengthM <= 0) return null;
  const thickness = positiveDecimal(size[1]);
  const width = positiveDecimal(size[2]);
  if (thickness === null || width === null) return null;
  return [
    { key: "length", value: String(product.lengthM), unit: "m" },
    { key: "thickness", value: String(thickness), unit: "mm" },
    { key: "width", value: String(width), unit: "mm" },
  ];
}

function quantityText(value: number): string | null {
  const text = String(value);
  return Number.isFinite(value) && value > 0 && text.length <= 32 && /^\d+(?:\.\d{1,9})?$/u.test(text) ? text : null;
}

export function buildStockValidationRequest(
  cart: CartRequestLine[],
  products: Map<string, SiteVariant>,
  publicItems: PublicSiteCatalogItem[],
): { lines: StockValidationLine[]; blocked: false; error: null } | { lines: []; blocked: true; error: "line_limit_exceeded" | "invalid_cart" } {
  if (cart.length > MAX_STOCK_VALIDATION_LINES) return { lines: [], blocked: true, error: "line_limit_exceeded" };
  if (cart.length === 0) return { lines: [], blocked: true, error: "invalid_cart" };
  const lines: StockValidationLine[] = [];
  for (const line of cart) {
    const sku = line.sku.trim();
    const product = products.get(sku);
    const quantity = quantityText(line.quantity);
    const displayUnit = line.unit.trim();
    const published = product ? findPublishedVariant(publicItems, product) : null;
    const dimensions = product ? stockDimensions(product, published) : null;
    const unit = product?.kind === "timber" && displayUnit === "пог. м"
      ? displayUnit
      : published?.price.basis_unit ?? "";
    if (!/^[\p{L}\p{N}][\p{L}\p{N}._:/-]{0,119}$/u.test(sku) || !product || !quantity || !dimensions
      || !published || !unit || unit.length > 32) return { lines: [], blocked: true, error: "invalid_cart" };
    lines.push({ sku, dimensions, quantity, unit });
  }
  return { lines, blocked: false, error: null };
}

export function formatRetailPrice(item: PublicSiteCatalogItem): string {
  const rubles = item.price.amount_kopecks / 100;
  const formatted = new Intl.NumberFormat("ru-RU", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(rubles);
  return `${formatted} ₽ / ${item.price.basis_unit}`;
}

export function parseStockValidationBrowserResponse(status: number, value: unknown): "success" | "line_limit_exceeded" | "unavailable" {
  if (!value || typeof value !== "object" || Array.isArray(value)) return "unavailable";
  const record = value as Record<string, unknown>;
  const keys = Object.keys(record);
  if (status === 200 && keys.length === 2 && keys.includes("ok") && keys.includes("next_step")
    && record.ok === true && record.next_step === "manager_confirmation") return "success";
  if (status === 413 && keys.length === 2 && keys.includes("error") && keys.includes("max_lines")
    && record.error === "line_limit_exceeded" && record.max_lines === MAX_STOCK_VALIDATION_LINES) return "line_limit_exceeded";
  if (status === 503 && keys.length === 1 && keys[0] === "error" && record.error === "validation_unavailable") return "unavailable";
  return "unavailable";
}

export async function requestStockValidation(
  lines: StockValidationLine[],
  fetcher: typeof fetch = fetch,
  signal?: AbortSignal,
): Promise<"success" | "line_limit_exceeded" | "unavailable"> {
  try {
    const response = await fetcher("/api/site/stock-validation", {
      method: "POST",
      credentials: "same-origin",
      cache: "no-store",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ lines }),
      signal,
    });
    return parseStockValidationBrowserResponse(response.status, await response.json());
  } catch {
    return "unavailable";
  }
}
