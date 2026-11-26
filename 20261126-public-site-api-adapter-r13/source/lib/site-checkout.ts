import type { PublicSiteCatalogItem, PublicSiteIntakeDraft } from "./site-public-api";
import type { CartLine } from "../app/catalog/cart-storage";

export type SiteVariant = {
  sku: string;
  kind: string;
  dimensions: string | null;
  lengthM: number | null;
  unit: string | null;
};

export type SiteCheckoutLine = {
  sku: string;
  quantity_input: { mode: "base_unit" | "manager_verification"; quantity: number; unit: string };
  requested_options?: { finish?: string; color?: string; grade?: string };
} | {
  site_sku: string;
  display_name?: string;
  attributes?: Array<{ key: string; value: string; unit?: string }>;
  quantity: number;
  unit: string;
  requested_options?: { finish?: string; color?: string; grade?: string };
};

type CartRequestLine = Pick<CartLine,
  "sku" | "title" | "dimensions" | "lengthM" | "unit" | "quantity" | "roundedQuantity" | "grade" | "finishes" | "color"
>;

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
): { purpose: "product_request" | "product_verification_request" | "contact_request"; items: SiteCheckoutLine[]; managerInquiry: boolean; blocked: boolean } {
  if (cart.length === 0) {
    return { purpose: "contact_request", items: [], managerInquiry: false, blocked: false };
  }
  if (cart.length > 20) {
    return { purpose: "contact_request", items: [], managerInquiry: true, blocked: true };
  }

  const verificationItems = (): Array<SiteCheckoutLine | null> => cart.map((line) => {
    const siteSku = line.sku.trim();
    const displayName = line.title.trim();
    const unit = line.unit.trim();
    if (!/^[A-Za-z0-9._:-]{1,80}$/.test(siteSku) || !plainQuantity(line.quantity)
      || !unit || unit.length > 40 || displayName.length > 160 || line.finishes.join(", ").length > 80
      || line.color.length > 80 || line.grade.length > 80) return null;
    const attributes = [
      ...(line.dimensions ? [{ key: "Размер", value: line.dimensions }] : []),
      ...(line.lengthM && Number.isFinite(line.lengthM) && line.lengthM > 0
        ? [{ key: "Длина", value: String(line.lengthM), unit: "m" }] : []),
    ];
    const requestedOptions = {
      ...(line.finishes.length ? { finish: line.finishes.join(", ") } : {}),
      ...(line.color ? { color: line.color } : {}),
      ...(line.grade ? { grade: line.grade } : {}),
    };
    return {
      site_sku: siteSku,
      ...(displayName ? { display_name: displayName } : {}),
      ...(attributes.length ? { attributes } : {}),
      quantity: line.quantity,
      unit,
      ...(Object.keys(requestedOptions).length ? { requested_options: requestedOptions } : {}),
    };
  });

  const managerCheckout = (): { purpose: "product_verification_request"; items: SiteCheckoutLine[]; managerInquiry: true; blocked: boolean } => {
    const items = verificationItems();
    const validItems = items.filter((line): line is SiteCheckoutLine => line !== null && "site_sku" in line);
    return {
      purpose: "product_verification_request",
      items: validItems,
      managerInquiry: true,
      blocked: validItems.length !== items.length,
    };
  };

  if (feedStatus !== "fresh") return managerCheckout();

  const skuOptions = new Map<string, string>();
  const grouped = new Map<string, Extract<SiteCheckoutLine, { sku: string }>>();
  for (const line of cart) {
    const item = feedItems.get(line.sku);
    const product = products.get(line.sku);
    if (!item || !product || !matchesPublishedVariant(item, product) || !plainQuantity(line.quantity)) {
      return managerCheckout();
    }

    const linearRequest = product.kind === "timber" && line.unit === "пог. м";
    const unit = linearRequest ? "linear_m" : canonicalUnitForDisplay(item, product, line.unit);
    if (!unit) return managerCheckout();
    const mode = linearRequest ? "manager_verification" : "base_unit";
    const options = { grade: line.grade || null, finishes: line.finishes, color: line.color };
    const optionsKey = JSON.stringify(options);
    const previousOptions = skuOptions.get(line.sku);
    if (previousOptions !== undefined && previousOptions !== JSON.stringify([mode, unit, optionsKey])) {
      return managerCheckout();
    }
    skuOptions.set(line.sku, JSON.stringify([mode, unit, optionsKey]));

    const groupKey = JSON.stringify([line.sku, mode, unit, optionsKey]);
    const previous = grouped.get(groupKey);
    if (previous) {
      const quantity = addQuantities(previous.quantity_input.quantity, line.quantity);
      if (quantity === null) return managerCheckout();
      previous.quantity_input.quantity = quantity;
    } else grouped.set(groupKey, {
      sku: line.sku,
      quantity_input: { mode, quantity: line.quantity, unit },
      ...((line.finishes.length || line.color || line.grade) ? { requested_options: {
        ...(line.finishes.length ? { finish: line.finishes.join(", ") } : {}),
        ...(line.color ? { color: line.color } : {}),
        ...(line.grade ? { grade: line.grade } : {}),
      } } : {}),
    });
  }

  return { purpose: "product_request", items: [...grouped.values()], managerInquiry: false, blocked: false };
}

export function hasUnresolvedCartLines(
  cartLength: number,
  checkout: { purpose: "product_request" | "product_verification_request" | "contact_request"; items: SiteCheckoutLine[]; blocked?: boolean },
): boolean {
  return cartLength > 0 && (checkout.blocked === true || checkout.items.length === 0
    || (checkout.purpose !== "product_request" && checkout.purpose !== "product_verification_request"));
}

export function buildSiteIntakeDraft(
  cart: CartRequestLine[],
  feedStatus: "loading" | "fresh" | "stale" | "error",
  feedItems: Map<string, PublicSiteCatalogItem>,
  products: Map<string, SiteVariant>,
  contact: { name: string; phone?: string; email?: string },
  consentVersion: string,
  message = "",
): PublicSiteIntakeDraft | null {
  const checkout = buildSiteCheckout(cart, feedStatus, feedItems, products);
  if (hasUnresolvedCartLines(cart.length, checkout) || cart.length > 20 || !contact.name.trim()
    || (!contact.phone?.trim() && !contact.email?.trim()) || !consentVersion || message.length > 2000) return null;
  return {
    purpose: checkout.purpose,
    contact,
    consent: { accepted: true, version: consentVersion },
    ...(message.trim() ? { message: message.trim() } : {}),
    items: checkout.items,
  };
}

