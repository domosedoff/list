import { getSitePublicationConfig, siteStockValidationConfigured } from "./site-public-api";
import { INTAKE_REFERENCE } from "./site-intake-protocol";

// This acknowledgment must be set only after the exact platform deployment and profile are reviewed.
export function siteCheckoutVersion(): string | null {
  if (process.env.LIST_SITE_CHECKOUT_ENABLED !== "true" || process.env.LIST_SITE_RETAIL_FEED_ENABLED !== "true"
    || process.env.LIST_SITE_INTAKE_CONTRACT_ACK !== INTAKE_REFERENCE) return null;
  const version = process.env.LIST_SITE_CONSENT_POLICY_VERSION ?? "";
  if (!/^[\w.-]{1,80}$/u.test(version)) return null;
  try { getSitePublicationConfig(); return version; } catch { return null; }
}

export function siteCartCapabilities() {
  return { checkoutVersion: siteCheckoutVersion(), validationEnabled: siteStockValidationConfigured() };
}
