# Public site API adapter candidate r1

This candidate is a local copy of site r6 plus a server-side adapter scaffold for the proposed platform endpoints:

- `GET /api/public/site/{publicId}/catalog`
- `POST /api/public/site/{publicId}/intake`

The paths and DTOs are drafts, not a frozen platform contract. The adapter is disabled by default and also requires `LIST_SITE_API_CONTRACT_VERSION=reviewed-v1`; do not set that value until the platform publishes a reviewed contract and exact E2E evidence. No endpoint is called by the current UI, and this candidate does not display prices or stock or submit CRM requests.

The only expected server settings are `LIST_SITE_API_ENABLED` (default false), `LIST_SITE_API_CONTRACT_VERSION`, `LIST_SITE_API_BASE_URL`, `LIST_SITE_PUBLIC_ID`, `LIST_SITE_ORIGIN`, `LIST_SITE_CONSENT_VERSION`, and `LIST_SITE_MAX_FEED_AGE_SECONDS`. Feed is unavailable if the max-age setting is absent/invalid. A response with stale status, a future timestamp beyond the 60-second clock-skew allowance, or age above this configured limit returns no item values even if upstream labels it fresh. This candidate includes no values or credentials for these settings.

## Safety behavior in the scaffold

- The backend URL and public site ID are server environment settings; there is no client-visible API key or tenant/warehouse selector.
- Feed requests are uncached and bounded by timeout/response size. Stale responses return no item values. Price and quantity are exposed only when their unit exactly equals the ERP base unit. Missing/mismatched data stays unavailable; it is never changed to zero.
- Intake accepts only contact consent and exact SKU/variant fields, quantity, unit, finishes and color. It drops price, stock, reserve, warehouse and ERP internal IDs from client input. The platform must resolve SKU, base unit, price, stock, shortage and CRM deal server-side.
- Intake requires same-origin POST, a configured consent version and caller-supplied stable `Idempotency-Key`; no automatic retries are made. The receipt is accepted only when the platform explicitly reports a created/existing CRM deal. No ERP order, reserve, movement or payment is requested.
- The backend remains responsible for tenant/warehouse scope, authorization policy, spam/rate limits and idempotent CRM creation.

The proposed feed contract expects `schema_version=public-site-v1`, `freshness`, `as_of`, and items keyed by SKU with exact dimensions/length/grade, `base_unit`, confirmed price and sellable quantity in that same unit. The platform must scope the public site ID to the configured warehouse and compute sellable quantity after reservations/allocations and quality holds; the client cannot select a warehouse. Intake uses `schema_version=public-site-intake-v1` and an item-level mode of `base_unit` or `manager_verification`. For linear-meter requests the future UI must send manager verification and show no computed price or shortage. These DTOs are provisional and must be reconciled with the platform's frozen contract before enabling the feature.

## Scope and next step

Only this candidate directory was modified. r6, Production site/API, ERP, CRM and DNS were not changed. No package or dependency was added. Build/browser/E2E were not run in this step. After the platform manifest and schema are reviewed, update this adapter to the exact contract, connect the UI to live fresh data, implement shortage/stale intake flow, then perform synthetic E2E and desktop/mobile QA before any release. Include a fixture where upstream says fresh but as_of exceeds LIST_SITE_MAX_FEED_AGE_SECONDS; expected result is stale with an empty items list and no price/quantity values. This fixture has not been run.
