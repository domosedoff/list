export type DiscountRule = { minimum: number; rate: number };

export function parseRetailDiscountRules(value: unknown): DiscountRule[] | null {
  const rules = (value as {rules?:unknown})?.rules;
  if (!Array.isArray(rules) || rules.length > 20 || rules.some(rule => !rule || !Number.isSafeInteger(rule.minimum) ||
      rule.minimum <= 0 || !Number.isSafeInteger(rule.rate) || rule.rate <= 0 || rule.rate > 10000)) return null;
  const sorted: DiscountRule[] = rules.slice().sort((a,b)=>a.minimum-b.minimum);
  return sorted.some((rule,i)=> i>0 && rule.minimum === sorted[i-1].minimum) ? null : sorted;
}

export function priceCart(amounts: (number | null)[], rules: DiscountRule[] | null) {
  if (!amounts.length || amounts.some(n => n === null || !Number.isSafeInteger(n) || n < 0)) return null;
  const subtotal = amounts.reduce<number>((sum, n) => sum + (n ?? 0), 0);
  if (!Number.isSafeInteger(subtotal)) return null;
  const rule = (rules ?? []).filter(({minimum})=>subtotal>=minimum).at(-1);
  const discount = Number((BigInt(subtotal) * BigInt(rule?.rate ?? 0) + BigInt(5000)) / BigInt(10000));
  return { subtotal, discount, total: subtotal - discount, rate: rule?.rate ?? 0 };
}
