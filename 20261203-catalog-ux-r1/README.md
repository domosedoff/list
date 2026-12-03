# Catalog UX R1

Status: local review candidate. Not installed or deployed.

## Exact base

- Repository: `domosedoff/list`
- Branch: `codex/listvennitsa-catalog-ux-20261203`
- Base commit: `3ce34007d99c0f57c1dcdf027596f4dbb7da6f6a`
- Base R28 readiness manifest SHA-256: `cf470aff440348235d6e029995534adb25f8cd1ca79fcde8045cae19c5add131`
- R28 is not the current Production version.

## UX scope

- Uses the 267 exact product identities from the approved 2026-12-03 assortment input: 19 source category labels, 267 unique SKUs, 256 timber and 11 hardware rows. Display punctuation is normalized only for the two approved wagonka category labels, producing 18 display categories.
- Groups variants by the existing product category/profile. Species, exact section, grade, and length are selectable; each selection resolves to the original SKU and dimensions. Distinct profile/category identities remain separate.
- Does not add application/task recommendations or unsupported product claims.
- Does not present unapproved illustrations as product photos. Product cards show “Фото пока нет”. No CMS gallery contract is introduced.
- Prices render only when an exact, fresh published feed item matches SKU and dimensions. The stock-validation request uses the exact canonical unit returned by that published item. The browser receives no stock quantity or stock status. Existing R28 API shapes are unchanged.
- Intake remains disabled in this UX candidate. No request is sent to CRM, ERP, or the platform.

## Local synthetic preview

`LIST_SITE_SYNTHETIC_FIXTURE=all` is accepted only with `NODE_ENV=development`; the fixture is excluded from production output. It supplies fake retail prices to all 267 identities for local UX review and contains no stock. The page labels this state “ЛОКАЛЬНЫЙ ТЕСТ”. Never interpret these values as customer prices.

Expected local route: `/catalog`. Do not deploy the candidate or use the synthetic fixture in Production.

## Verification evidence

- Candidate regression suite: 7/7 passed, including exact SKU/dimension selection, exact canonical UOM, no-stock-field browser response, and blocking absent or mismatched published variants.
- R28 baseline regression: 1/1 passed; the frozen R28 source was not modified.
- Isolated webpack production build: Next.js 16.4.6, TypeScript pass, 12 routes prerendered, exit 0.
- Production bundle scan: no synthetic preview markers in `.next/server` or `.next/static`.
- Desktop browser review at 1440×900: category grouping, SKU changes after species/section/length changes, next-category accordion collapse, and “Фото пока нет” were visible.
- Mobile browser review at 390×844: menu aligned to the right, category and product controls fit, variant length changed SKU, document width 375 CSS px, no horizontal overflow.
- Browser review used the development-only synthetic feed. It did not contact live API, CRM, or ERP.

## Source provenance and limits

- Content manifest SHA-256: `42c4a0a56c51f5bb7be5e84d8a44a30507dc56e70caf2c5f5bacac0869658362`.
- Read-only ERP identity audit SHA-256: `ffb9d254f21d7cf519da333885ad7d60971d8956141b5fa1c2e64a316dd2826f`; it reports exact SKU/UOM identity for the 267 source rows. It does not prove active Catalog/Offering mapping, selected price tier, or publication profile.
- The source species label “Листвинница” is preserved as supplied. It was not silently corrected; confirm the spelling in the source data before a content-only follow-up.
- Real product photography, live mapping/tier/profile acceptance, live endpoint behavior, mobile hardware-device testing, and Production acceptance remain unverified.

## Change set

Changed from the exact R28 source: catalog API preview route, catalog browser, product JSON, catalog CSS/page metadata, checkout unit selection, and synthetic preview fixture. Added category display taxonomy and server-side exact-variant preview metadata. Verification files are under `verification/`.
