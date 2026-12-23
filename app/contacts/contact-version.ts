export function contactConfiguration(): { version: string; endpoint: string } | null {
  const version = process.env.LIST_SITE_CONSENT_POLICY_VERSION ?? "";
  const endpoint = process.env.LIST_SITE_RU_CONTACT_URL;
  if (process.env.LIST_SITE_CONTACT_ENABLED !== "true" || !/^[\w.-]{1,80}$/u.test(version) ||
      endpoint !== "https://forms-list.complexmedia.ru/contact") return null;
  return { version, endpoint };
}
