const pickupSkus = new Set(["41KM-0013", "41KM-0014"]);

export function isPickupPilotCart(lines: readonly unknown[]): boolean {
  const seen = new Set<string>();
  return lines.length > 0 && lines.length <= pickupSkus.size && lines.every(line => {
    if (!line || typeof line !== "object") return false;
    const {sku,unit,quantity} = line as Record<string, unknown>;
    if (typeof sku !== "string" || !pickupSkus.has(sku) || seen.has(sku)
      || unit !== "уп" || typeof quantity !== "string" || !/^1(?:\.0{1,9})?$/u.test(quantity)) return false;
    seen.add(sku);
    return true;
  });
}
