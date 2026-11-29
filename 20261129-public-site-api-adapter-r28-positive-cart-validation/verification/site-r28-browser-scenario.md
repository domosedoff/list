# R28 browser scenario — exact retail item to cart

Status: prepared, not run. This is for a future isolated preview only; do not point it at the Production site.

## Preview prerequisites

- Serve the exact R28 `source/` snapshot on an isolated Linux runner with the approved dependency environment.
- The host-managed browser must share the runner's network namespace, or use an owner-approved private loopback-only preview route.
- Start in development mode with only `LIST_SITE_SYNTHETIC_FIXTURE=true` among `LIST_SITE_*` variables. Do not provide the platform bearer token or any live profile values. The catalog route then returns the synthetic fixture without calling the platform; validation must fail closed with the generic unavailable response.
- Bind the preview to loopback. Do not expose it publicly, tunnel it, or use the Production VPS as the builder.

## Steps and expected results

1. Open `/catalog` in the host-managed browser. The page must show the local synthetic-data banner.
2. Expand `Брусок` and locate SKU `41KM-0015`. Its exact local variant is `50 × 50 мм`, length `3 м`; the card shows the synthetic retail value `1 234,50 ₽ / м²` and the per-card synthetic-price label.
3. In that card choose `Квадратные метры`, enter `0,15`, and click `Добавить в корзину`.
4. Open the cart. Confirm one line for `41KM-0015`, unit `м²`, and the retail price. The cart contains no stock amount or availability status.
5. Click `Проверить корзину` while the platform token/feed config is absent. The browser receives only the generic unavailable message; the same cart line remains. There must be no CRM, ERP order, reservation, or movement request.
6. In the browser Network panel inspect `/api/site/catalog` and `/api/site/stock-validation`: the catalog response has only the selected retail-price DTO and display allowlist; the validation response has only `{error:"validation_unavailable"}`. Neither response contains stock quantity/status, cost, wholesale/generic price, internal warehouse/ERP IDs, or a token.

The Node regression exercises the same exact variant and same-origin BFF with stubbed transport for all accepted validator statuses and a hostile timeout. The browser scenario covers card rendering and the visible fail-closed/cart-preservation path once an approved preview topology is available.
