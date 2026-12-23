/**
 * Keep each private validation request within the platform's 100-line limit.
 * @param {Array<{sku: string}>} lines
 * @param {(batch: any[]) => Promise<{ok: boolean, checked_at: string, valid_until: string, statusBySku: Record<string, string>}>} check
 */
export async function checkStockBatches(lines, check) {
  if (!lines.length || lines.length > 300 || new Set(lines.map(line => line.sku)).size !== lines.length) return null;
  let start = Infinity, expiry = Infinity;
  const statuses = Object.create(null);
  for (let offset = 0; offset < lines.length; offset += 100) {
    const batch = lines.slice(offset, offset + 100);
    const result = await check(batch);
    const checked = Date.parse(result?.checked_at), until = Date.parse(result?.valid_until);
    if (result?.ok !== true || !Number.isFinite(checked) || !Number.isFinite(until) || until <= checked
      || !result.statusBySku || batch.some(line => !Object.hasOwn(result.statusBySku, line.sku))) return null;
    start = Math.min(start, checked);
    expiry = Math.min(expiry, until);
    for (const line of batch) statuses[line.sku] = result.statusBySku[line.sku];
  }
  if (expiry <= start) return null;
  return { ok: true, checked_at: new Date(start).toISOString(), valid_until: new Date(expiry).toISOString(), statusBySku: statuses };
}
