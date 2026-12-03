import type { CartLine } from "../catalog/cart-storage";

export type CartProductVariant = {
  kind: string;
  dimensions: string | null;
  lengthM: number | null;
};

function roundQuantity(value: number) {
  return Number(value.toFixed(3));
}

function boardArea(product: CartProductVariant) {
  if (!product.dimensions || !product.lengthM || product.lengthM <= 0) return null;
  const width = product.dimensions.match(/[×x]\s*([\d.,]+)\s*мм/i)?.[1];
  const widthMm = width ? Number(width.replace(",", ".")) : NaN;
  if (!Number.isFinite(widthMm) || widthMm <= 0) return null;
  return (widthMm / 1000) * product.lengthM;
}

export function cartQuantityStep(line: CartLine, product?: CartProductVariant) {
  if (line.unit === "пог. м") {
    return product?.kind === "timber" && product.lengthM && product.lengthM > 0 ? product.lengthM : null;
  }
  if (line.unit === "м²") {
    return product?.kind === "timber" ? boardArea(product) : null;
  }
  return 1;
}

export function cartQuantityAtMinimum(line: CartLine, product?: CartProductVariant) {
  const step = cartQuantityStep(line, product);
  return step === null || line.roundedQuantity <= step + 1e-9;
}

export function changeCartQuantity(line: CartLine, direction: -1 | 1, product?: CartProductVariant): CartLine {
  const step = cartQuantityStep(line, product);
  if (step === null) return line;

  if (product?.kind === "timber" && (line.unit === "пог. м" || line.unit === "м²")) {
    const boards = line.boards && line.boards > 0
      ? Math.max(1, Math.trunc(line.boards))
      : Math.max(1, Math.ceil(line.roundedQuantity / step - 1e-9));
    const nextBoards = Math.max(1, boards + direction);
    const quantity = roundQuantity(nextBoards * step);
    return { ...line, boards: nextBoards, quantity, roundedQuantity: quantity };
  }

  const quantity = Math.max(1, roundQuantity(line.roundedQuantity + direction));
  return { ...line, quantity, roundedQuantity: quantity };
}
