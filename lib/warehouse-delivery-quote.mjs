/** Validate the platform route quote against the site's approved delivery tariff.
 * @param {unknown} value @param {number} rate @param {number} minimum
 */
export function approvedWarehouseQuote(value, rate, minimum) {
  if (!value || typeof value !== "object") return null;
  const { meters, rubles, rateRubPerKm, minimumRub } = /** @type {Record<string, unknown>} */ (value);
  if (typeof meters !== "number" || !Number.isSafeInteger(meters) || meters < 0 || meters > 500000
    || typeof rubles !== "number" || !Number.isSafeInteger(rubles)
    || !Number.isSafeInteger(rate) || rate <= 0 || !Number.isSafeInteger(minimum) || minimum < 0
    || rateRubPerKm !== rate || minimumRub !== minimum
    || rubles !== Math.max(minimum, Math.round(meters * rate / 1000))) return null;
  return { meters, rubles, rateRubPerKm: rate, minimumRub: minimum };
}
