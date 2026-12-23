/** Geometric area in square metres, rounded to the precision of the estimate field. */
export function rectangularArea(length: string, width: string): number | null {
  const parse = (raw: string) => {
    const value = raw.trim().replace(",", ".");
    if (value.length > 20 || !/^\d+(?:\.\d+)?$/u.test(value)) return null;
    const number = Number(value);
    return Number.isFinite(number) && number > 0 ? number : null;
  };
  const a = parse(length);
  const b = parse(width);
  if (a === null || b === null) return null;
  const area = a * b;
  if (!Number.isFinite(area) || area > Number.MAX_SAFE_INTEGER / 100) return null;
  const rounded = Math.round((area + Number.EPSILON) * 100) / 100;
  return rounded > 0 ? rounded : null;
}
