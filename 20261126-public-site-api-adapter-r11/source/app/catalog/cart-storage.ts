export type CartLine = {
  id: string;
  sku: string;
  title: string;
  dimensions: string;
  length: string;
  lengthM?: number | null;
  grade: string;
  quantity: number;
  unit: string;
  boards: number | null;
  roundedQuantity: number;
  finishes: string[];
  color: string;
};

const CART_KEY = "listvennitsa-cart-v1";

export function isCartLine(value: unknown): value is CartLine {
  if (!value || typeof value !== "object") return false;
  const line = value as Partial<CartLine>;
  return typeof line.id === "string"
    && typeof line.sku === "string"
    && typeof line.title === "string"
    && typeof line.dimensions === "string"
    && typeof line.length === "string"
    && (line.lengthM === undefined || line.lengthM === null || (typeof line.lengthM === "number" && Number.isFinite(line.lengthM) && line.lengthM > 0))
    && typeof line.grade === "string"
    && typeof line.quantity === "number"
    && typeof line.unit === "string"
    && (line.boards === null || typeof line.boards === "number")
    && typeof line.roundedQuantity === "number"
    && Array.isArray(line.finishes)
    && line.finishes.every((finish) => typeof finish === "string")
    && typeof line.color === "string";
}

export function readCart(): CartLine[] {
  try {
    const saved: unknown = JSON.parse(window.sessionStorage.getItem(CART_KEY) ?? "[]");
    return Array.isArray(saved) ? saved.filter(isCartLine) : [];
  } catch {
    return [];
  }
}

export function saveCart(cart: CartLine[]) {
  try {
    window.sessionStorage.setItem(CART_KEY, JSON.stringify(cart));
  } catch {
    // The cart remains usable in memory when browser storage is unavailable.
  }
}
