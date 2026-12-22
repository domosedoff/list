# Local browser QA — catalog family home r1

Date: 2026-12-05

## Exact input and isolation

- Candidate branch base: `6ad880f752e4bcf9b5b95f7941685886af32c35a`.
- R6 release manifest: `36599c0f8e65cdb07de3145eec711b6295fafff2b05e7b35261781316cad2568`.
- Preview source: the exact 76-file candidate copy; every copied file was compared with the working candidate before build (`76/76`, no mismatch).
- Runtime: Next.js 16.4.6, local synthetic fixture only, bound to `127.0.0.1:3431`.
- Environment: `LIST_SITE_SYNTHETIC_FIXTURE=all`; all other `LIST_SITE_*` variables were removed before process start. The route returned the development-only synthetic fixture before platform configuration/fetch. No Platform, ERP, CRM, intake or Production calls/writes were made.
- Browser: host-managed ChatGPT in-app browser. The captured browser viewport was 1264×720 pixels; the host exposed no viewport override.

## Observed flow

- `/` rendered the material/profile selectors and only the approved category-navigation links: `Терраса` and `Пол внутри`. No finish/color selector, facade/ceiling task tile or product-photo substitute appeared.
- `/catalog` rendered the 14 presentation families and 267 synthetic exact-source variants after the synthetic feed loaded. Expanding `Брусок` displayed its source category, source material, dimension/length selectors, local-only price label, `Фото пока нет`, and cart control.
- Searching exact snapshot SKU `41KM-0004` returned one matching synthetic row and displayed `1 234,50 ₽ / шт`. This is an artificial local test price, not a live Platform price.
- Searching `41KM-0015` returned no rows; that SKU is absent from this exact 267-SKU source snapshot. The UI did not invent a fallback row.
- The visible page text and accessibility tree contained no stock quantity or stock-status result. The price was explicitly marked synthetic. The cookie notice initially covered part of the card; dismissing it exposed the card layout.
- Route log observed `/`, `/catalog` and `/api/site/catalog` returning HTTP 200. The preview process was stopped afterwards; port 3431 has no listener.

## Limits

- This does not prove live-feed price coverage or zero-stock behavior against Production. Those are covered separately by source/HTTP regression tests and remain a live-data concern.
- The host browser viewport could not be set to the requested 1440×900 or 390×844. Neither target-size visual acceptance is claimed. A host-managed browser with an explicit viewport override is still required for those screenshots.
- Screenshot pixels were inspected in the host browser session; the CUA surface did not provide a local screenshot-file export.
