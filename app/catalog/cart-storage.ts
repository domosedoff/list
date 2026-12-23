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

export const MAX_CART_LINES = 100;
const STORAGE_KEY = "listvennitsa-cart-v2";
const MAX_STORAGE_CHARS = 128 * 1024;
const emptyCart: CartLine[] = [];
let cartSnapshot = emptyCart;
let initialized = false;
const listeners = new Set<() => void>();

function boundedText(value: unknown, limit: number): value is string {
  return typeof value === "string" && value.length <= limit && !/[\u0000-\u001f\u007f]/u.test(value);
}

function positive(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value > 0 && value <= 1_000_000_000;
}

export function isCartLine(value: unknown): value is CartLine {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const line = value as Partial<CartLine>;
  return boundedText(line.id, 100) && line.id.length > 0
    && boundedText(line.sku, 120) && /^[\p{L}\p{N}][\p{L}\p{N}._:/-]*$/u.test(line.sku)
    && boundedText(line.title, 240) && boundedText(line.dimensions, 80)
    && boundedText(line.length, 80) && (line.lengthM == null || positive(line.lengthM))
    && boundedText(line.grade, 80) && positive(line.quantity) && boundedText(line.unit, 32)
    && line.unit.length > 0 && (line.boards === null || (Number.isSafeInteger(line.boards) && Number(line.boards) > 0))
    && positive(line.roundedQuantity) && Array.isArray(line.finishes) && line.finishes.length <= 10
    && line.finishes.every((finish) => boundedText(finish, 80)) && boundedText(line.color, 80);
}

function validCart(value: unknown): value is CartLine[] {
  return Array.isArray(value) && value.length <= MAX_CART_LINES && value.every(isCartLine)
    && new Set(value.map((line) => line.id)).size === value.length;
}

// Store only the selection. Contact details, prices and validation results never enter storage.
function copyLine(line: CartLine): CartLine {
  const { id, sku, title, dimensions, length, lengthM, grade, quantity, unit, boards, roundedQuantity, finishes, color } = line;
  return { id, sku, title, dimensions, length, lengthM, grade, quantity, unit, boards, roundedQuantity,
    finishes: [...finishes], color };
}

function initialize() {
  if (initialized || typeof window === "undefined") return;
  initialized = true;
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY);
    if (!raw || raw.length > MAX_STORAGE_CHARS) return;
    const saved: unknown = JSON.parse(raw);
    if (saved && typeof saved === "object" && "version" in saved && saved.version === 2
      && "lines" in saved && validCart(saved.lines)) cartSnapshot = saved.lines.map(copyLine);
  } catch {
    // Storage can be blocked or contain an invalid old value. The in-memory cart still works.
  }
}

export function cartSnapshotForClient() {
  initialize();
  return cartSnapshot;
}

export const cartSnapshotForServer = () => emptyCart;

export function subscribeCart(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function readCart(): CartLine[] {
  initialize();
  return cartSnapshot.map(copyLine);
}

export function saveCart(cart: CartLine[] | ((current: CartLine[]) => CartLine[])): boolean {
  initialize();
  const next = typeof cart === "function" ? cart(cartSnapshot.map(copyLine)) : cart;
  if (!validCart(next)) return false;
  cartSnapshot = next.map(copyLine);
  if (typeof window !== "undefined") {
    try {
      if (cartSnapshot.length) window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ version: 2, lines: cartSnapshot }));
      else window.sessionStorage.removeItem(STORAGE_KEY);
    } catch {
      // The current tab keeps its in-memory selection when storage is unavailable.
    }
  }
  listeners.forEach((listener) => listener());
  return true;
}
