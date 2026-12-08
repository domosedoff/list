export function contactPolicyVersion() {
  const version = process.env.LIST_SITE_CONSENT_POLICY_VERSION ?? "";
  return process.env.LIST_SITE_CONTACT_ENABLED === "true" && /^[\w.-]{1,80}$/u.test(version) ? version : null;
}
