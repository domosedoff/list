import { getSitePublicationConfig, siteStockValidationConfigured } from "./site-public-api";

// The pinned sale/stock contract contains no reviewed intake operation.
// A future separately reviewed intake contract must supply this pin before enabling POST.
const INTAKE_CONTRACT_SHA256: string | null = null;

export function siteCheckoutVersion(): string | null {
  if (!INTAKE_CONTRACT_SHA256 || process.env.LIST_SITE_CHECKOUT_ENABLED !== "true") return null;
  const version = process.env.LIST_SITE_CONSENT_POLICY_VERSION ?? "";
  if (!/^[\w.-]{1,80}$/u.test(version)) return null;
  try { getSitePublicationConfig(); return version; } catch { return null; }
}

export function siteCartCapabilities() {
  return { checkoutVersion: siteCheckoutVersion(), validationEnabled: siteStockValidationConfigured() };
}
