import { canonicalUnitForDisplay, matchesPublishedVariant, type SiteVariant } from "./site-catalog-variant.ts";
import type { PublicSiteCatalogItem } from "./site-public-api";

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
  grade: string;
  finishes: string[];
  color: string;
};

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
  if (feedStatus !== "fresh" || cart.length === 0) {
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
    }
    else grouped.set(groupKey, {
      sku: line.sku,
      grade: line.grade || null,
      quantity_input: { mode, quantity: line.quantity, unit },
      finishes: line.finishes,
      color: line.color,
    });
  }

  return { purpose: "product_request", items: [...grouped.values()], managerInquiry: false };
}
