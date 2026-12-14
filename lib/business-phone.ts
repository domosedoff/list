export type BusinessPhone = { label: string; href: string };

export const businessPhone: BusinessPhone = {
  label: "+7 (968) 961-41-41",
  href: "tel:+79689614141",
} as const;

export function resolveBusinessPhone(value: string | undefined): BusinessPhone {
  const label = value?.trim() || "";
  const digits = label.replace(/\D/gu, "");
  return /^[+\d() -]+$/u.test(label) && /^[78]\d{10}$/u.test(digits)
    ? { label, href: `tel:+7${digits.slice(1)}` }
    : businessPhone;
}
