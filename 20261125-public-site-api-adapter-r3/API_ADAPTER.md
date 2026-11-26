# Public site API adapter candidate r3

This is a new local candidate copied from site r6 and adapted to the provisional API contract in platform candidate `site-erp-publication-crm-intake-20261125-r2`, manifest SHA-256 `91f9ae95cbaa4f4f1b40345b9f91331ccd8cfd5e890a22b3033b9bc95ff4dbf7`. The API candidate remains `provisional_local_candidate` with `deployment_allowed=false`; independent review did not reproduce its loopback E2E because the local sandbox returned `EACCES 127.0.0.1`. This site candidate is not approved for live use.

## API mapping

- `GET /api/public/site/{publicId}/catalog` is called only from the site server. The adapter expects the contract's `ok`, `as_of`, `valid_until`, `currency`, dimensions array, decimal-string `quantity.available` with precision/UOM, and `price.amount_minor` with currency/base-UOM. Kopecks are converted to an exact two-decimal ruble string. The adapter preserves SKU and dimensions. It requires the price and quantity units to match.
- A snapshot is usable only while `valid_until` is in the future and `as_of` is within the configured `LIST_SITE_MAX_FEED_AGE_SECONDS` (1–300 seconds). Expired/old timestamps and the upstream `catalog_snapshot_stale` error produce an empty stale result with no numeric values. Invalid contract data fails closed.
- `POST /api/public/site/{publicId}/intake` maps the form to `purpose`, `display_name`, contact, consent `policy_version`, `lines[{sku, quantity, unit, requested_options}]`, and the empty spam-trap field. The exact SKU is authoritative for variant/dimensions; dimensions, length, board count, price, stock, warehouse and ERP IDs are not sent. Finish/color/grade are bounded CRM preferences, never item selectors.
- Base-unit requests preserve a positive decimal string for server validation. `linear_m` is accepted only with `manager_verification`; it does not receive client-side price/shortage calculations. Contact-only requests send no lines.
- The adapter preserves only safe upstream error codes, including stale snapshot, rate limit and idempotency conflict. A valid receipt requires `ok=true`, an opaque `receipt_id`, a known status, replay/shortage/verification flags, and both `order_created=false` and `reservation_created=false`.

## Enablement and current limits

Live API calls remain disabled unless `LIST_SITE_API_ENABLED=true` and the candidate-pinned `LIST_SITE_API_CONTRACT_VERSION` is set, along with server-only `LIST_SITE_API_BASE_URL`, `LIST_SITE_PUBLIC_ID`, `LIST_SITE_ORIGIN`, and `LIST_SITE_MAX_FEED_AGE_SECONDS`; POST additionally requires `LIST_SITE_CONSENT_VERSION`. The adapter currently pins `site-erp-publication-crm-intake-20261125-r2@91f9ae95cbaa4f4f1b40345b9f91331ccd8cfd5e890a22b3033b9bc95ff4dbf7`. The platform r2 manifest remains provisional with deployment disabled, so this pin is for local DTO integration only and must not enable live calls. No values or credentials are included here. These settings must not be enabled until the platform contract is independently cleared, installed, and the site's exact SKU mappings/profile are ready.

The catalog and cart UI are wired to the site's server routes, but there is no active platform profile or Catalog/Offering/ERP mapping. Therefore this candidate cannot show live prices/availability or create real CRM deals. It does not import catalog data or create ERP orders, reservations, movements or payments. No Production, ERP, CRM or DNS changes are part of this candidate.

## Local synthetic preview

For local UI review only, run the site with Next.js development mode and `LIST_SITE_SYNTHETIC_FIXTURE=true`. Optional `LIST_SITE_SYNTHETIC_FEED_STATE=stale` or `error` previews stale/unavailable states. The UI labels sample values as synthetic; intake receipts are held in process memory and never call CRM or ERP. Remove the flag after review. Do not put these variables in Production.

Both API routes check the literal `NODE_ENV === "development"` and the explicit opt-in before dynamically importing the fixture module. The production build was run with the opt-in flag deliberately set; the compiled server bundle contained none of the fixture markers (`12345678`, `123456.78`, `synthetic-preview-v1`, `syntheticSitePreview`, `syntheticSiteIntake`, `synthetic_feed_error`). This is the required gate that prevents the demo values and mock receipt implementation from entering the production bundle/default route.

Local verification covers minor-unit conversion, exact dimensions/quantity precision, `valid_until` plus independent max-age, stale errors with no numeric data, linear-metre manager verification, requested options preservation, one receipt on replay, idempotency conflict and absence of ERP side effects. Current adapter tests pass 9/9. Production build, full UI acceptance, desktop/mobile browser QA and live backend E2E are separate gates; this adapter's runtime API test remains synthetic-only.

## Current verification status — 2026-11-25 05:50:56 MSK

This addendum supersedes the earlier local verification status above; it does not change the API contract or enable live calls.

- The r3 source directory contains 66 files and has deterministic source-tree SHA-256 47683e197c99ed3b4b5443a566d2e6c33ba8cc11e753db43b311c59a3c04f408. The hash input is sorted relative paths, two spaces, lowercase per-file SHA-256, UTF-8 without BOM, LF terminated.
- Runtime and verification ACK pin API r2 manifest SHA-256 91f9ae95cbaa4f4f1b40345b9f91331ccd8cfd5e890a22b3033b9bc95ff4dbf7. The old r1 pin remains only as an intentional rejection test.
- The current site adapter test suite passes 12/12. Isolated explicit-webpack build q3 exited 0; compile, TypeScript, and all 12 prerendered routes passed, and six synthetic fixture markers were absent from the production server bundle.
- Desktop local synthetic preview and form receipt were checked. The stale snapshot hid numeric price and stock and directed the visitor to manager verification. The synthetic receipt explicitly said no CRM deal was created. A separate preview was also checked by the site agent and reported the same local-only result.
- Exact 390x844 mobile viewport remains unverified. The current host CUA surface exposes no viewport setter; this is an open visual acceptance item, not a pass.
- The earlier platform API r2 EACCES/no-reproduction note is superseded by the independent disposable-SQLite runner result: HTTP E2E 1/1 and ten invalid-quantity cases returned HTTP 400 with zero deal delta. The platform API candidate nevertheless remains provisional with deployment_allowed=false.
- Live site API remains disabled. Active Catalog/Offering/SKU mapping is not established; this note does not claim live prices, availability, CRM creation, or Production readiness. No Production, DNS, ERP, or live CRM changes were made.
- This is an append-only status correction. No r3 source files or verification tests were changed for this documentation update; no release manifest or publication was created.

