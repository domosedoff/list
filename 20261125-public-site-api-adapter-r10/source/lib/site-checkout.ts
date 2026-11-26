import type { PublicSiteCatalogItem } from "./site-public-api";

export type SiteVariant = {
  sku: string;
  kind: string;
  dimensions: string | null;
  lengthM: number | null;
  unit: string | null;
};

export type SiteCheckoutLine = {
  sku: string;
  grade: string | null;
  quantity_input: { mode: "base_unit" | "manager_verification"; quantity: number; unit: string };
  finishes: string[];
  color: string;
};

type CartRequestLine = {
  sku: string;
  unit: string;
  quantity: number;
  roundedQuantity: number;
  grade: string;
  finishes: string[];
  color: string;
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

function plainQuantity(value: number): string | null {
  const text = String(value);
  return Number.isFinite(value) && /^(?:0|[1-9]\d*)(?:\.\d{1,9})?$/.test(text) && value > 0 ? text : null;
}

function addQuantities(left: number, right: number): number | null {
  const leftText = plainQuantity(left);
  const rightText = plainQuantity(right);
  if (!leftText || !rightText) return null;
  const precision = Math.max(leftText.split(".")[1]?.length ?? 0, rightText.split(".")[1]?.length ?? 0);
  const scale = 10 ** precision;
  const leftScaled = Math.round(left * scale);
  const rightScaled = Math.round(right * scale);
  if (!Number.isSafeInteger(leftScaled) || !Number.isSafeInteger(rightScaled)
    || !Number.isSafeInteger(leftScaled + rightScaled)) return null;
  return Number(((leftScaled + rightScaled) / scale).toFixed(precision));
}

export function buildSiteCheckout(
  cart: CartRequestLine[],
  feedStatus: "loading" | "fresh" | "stale" | "error",
  feedItems: Map<string, PublicSiteCatalogItem>,
  products: Map<string, SiteVariant>,
): { purpose: "product_request" | "contact_request"; items: SiteCheckoutLine[]; managerInquiry: boolean } {
  if (cart.length === 0) {
    return { purpose: "contact_request", items: [], managerInquiry: false };
  }
  if (feedStatus !== "fresh") {
    return { purpose: "contact_request", items: [], managerInquiry: true };
  }

  const skuOptions = new Map<string, string>();
  const grouped = new Map<string, SiteCheckoutLine>();
  for (const line of cart) {
    const item = feedItems.get(line.sku);
    const product = products.get(line.sku);
    if (!item || !product || !matchesPublishedVariant(item, product) || !plainQuantity(line.quantity)) {
      return { purpose: "contact_request", items: [], managerInquiry: true };
    }

    const linearRequest = product.kind === "timber" && line.unit === "пог. м";
    const unit = linearRequest ? "linear_m" : canonicalUnitForDisplay(item, product, line.unit);
    if (!unit) return { purpose: "contact_request", items: [], managerInquiry: true };
    const mode = linearRequest ? "manager_verification" : "base_unit";
    const options = { grade: line.grade || null, finishes: line.finishes, color: line.color };
    const optionsKey = JSON.stringify(options);
    const previousOptions = skuOptions.get(line.sku);
    if (previousOptions !== undefined && previousOptions !== JSON.stringify([mode, unit, optionsKey])) {
      return { purpose: "contact_request", items: [], managerInquiry: true };
    }
    skuOptions.set(line.sku, JSON.stringify([mode, unit, optionsKey]));

    const groupKey = JSON.stringify([line.sku, mode, unit, optionsKey]);
    const previous = grouped.get(groupKey);
    if (previous) {
      const quantity = addQuantities(previous.quantity_input.quantity, line.quantity);
      if (quantity === null) return { purpose: "contact_request", items: [], managerInquiry: true };
      previous.quantity_input.quantity = quantity;
    } else grouped.set(groupKey, {
      sku: line.sku,
      grade: line.grade || null,
      quantity_input: { mode, quantity: line.quantity, unit },
      finishes: line.finishes,
      color: line.color,
    });
  }

  return { purpose: "product_request", items: [...grouped.values()], managerInquiry: false };
}

export function hasUnresolvedCartLines(
  cartLength: number,
  checkout: { purpose: "product_request" | "contact_request"; items: SiteCheckoutLine[] },
): boolean {
  return cartLength > 0 && (checkout.purpose !== "product_request" || checkout.items.length === 0);
}

const PENDING_INTAKE_KEY = "listvennitsa-pending-intake-key-v2";
const IDEMPOTENCY_KEY_PATTERN = /^[A-Za-z0-9._:-]{16,128}$/;

export function getPendingIntakeKey(
  storage: Pick<Storage, "getItem" | "setItem">,
  createKey: () => string,
): string {
  const existing = storage.getItem(PENDING_INTAKE_KEY);
  if (existing !== null) {
    if (!IDEMPOTENCY_KEY_PATTERN.test(existing)) throw new Error("invalid_pending_intake_key");
    return existing;
  }
  const key = createKey();
  if (!IDEMPOTENCY_KEY_PATTERN.test(key)) throw new Error("invalid_generated_intake_key");
  storage.setItem(PENDING_INTAKE_KEY, key);
  return key;
}

export function clearPendingIntakeKey(storage: Pick<Storage, "removeItem">): void {
  storage.removeItem(PENDING_INTAKE_KEY);
}
