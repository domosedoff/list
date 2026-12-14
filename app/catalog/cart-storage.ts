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

const emptyCart: CartLine[] = [];
let cartSnapshot = emptyCart;
const listeners = new Set<() => void>();
export const cartSnapshotForClient = () => cartSnapshot;
export const cartSnapshotForServer = () => emptyCart;
export function subscribeCart(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
const LEGACY_CART_KEY = "listvennitsa-cart-v1";

function cloneCart(cart: CartLine[]): CartLine[] {
  return cart.map((line) => ({ ...line, finishes: [...line.finishes] }));
}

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
  if (typeof window !== "undefined") {
    try {
      window.sessionStorage.removeItem(LEGACY_CART_KEY);
    } catch {
      // The new cart remains memory-only if browser storage is unavailable.
    }
  }
  return cloneCart(cartSnapshot);
}

export function saveCart(cart: CartLine[] | ((current: CartLine[]) => CartLine[])) {
  cartSnapshot = cloneCart((typeof cart === "function" ? cart(cartSnapshot) : cart).filter(isCartLine));
  listeners.forEach(listener => listener());
}
