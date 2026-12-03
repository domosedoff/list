# Pull request description — Catalog UX R1

## Base

- Base commit: `3ce34007d99c0f57c1dcdf027596f4dbb7da6f6a`
- Base R28 manifest: `cf470aff440348235d6e029995534adb25f8cd1ca79fcde8045cae19c5add131`
- This is a separate UX branch based on R28; R28 is not Production.

## What changes

- Rebuilds the catalog navigation around the current 267 exact SKU identities and 19 source categories; only the approved wagonka punctuation variants are normalized for display.
- Groups each existing category/profile as one card with exact species, section, grade, and length selectors. Selected options keep their exact SKU and dimensions. Separate profiles remain separate.
- Removes product-photo use from catalog cards and shows “Фото пока нет”. No task-based recommendations or CMS image contract are added.
- Preserves R28 API shapes and exact published-item matching. Price requires a fresh exact SKU/dimensions match. Stock remains server-side and no quantity or availability status is returned to the browser.
- Keeps checkout/intake disabled. No CRM/ERP requests or writes are made.

## Checks

- Candidate tests: 7/7 PASS.
- R28 baseline regression: 1/1 PASS; frozen R28 source unchanged.
- Isolated webpack build: PASS, TypeScript PASS, 12 routes, exit 0.
- Production bundle scan: PASS, no synthetic fixture markers.
- Desktop 1440×900 and mobile 390×844 visual checks completed against the local synthetic fixture; mobile document width 375 CSS px with no horizontal overflow.

## Important limits

- Local preview prices are synthetic and visibly labeled; they are not real prices.
- Read-only source identity audit does not establish active Catalog/Offering mappings or an enabled publication profile.
- Real product photos are not approved; cards intentionally show a placeholder.
- The source label “Листвинница” is preserved and needs confirmation from the content owner.
- No Production, DNS, ERP, CRM, CMS, live feed, or site-publication changes are included.
