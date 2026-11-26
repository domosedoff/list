# Site adapter r6 — local candidate

This candidate was copied from `20261125-public-site-api-adapter-r5` into a new versioned directory. The r5 directory and Production site were not changed.

## Exact contract pins

- Platform candidate: `site-publication-crm-catalog-mapping-20261125-r6`
- Platform release manifest SHA-256: `73091bc67c41a07c9cd74dbeb0954fff33162343585cb547b335f839fddad9ea`
- `PUBLIC_API_CONTRACT.md` SHA-256: `d789c1b0f0b79893303c68768b786f59b0f90f5cb5fba3ed64b0ca246b9bf5d`
- `PUBLIC_MAPPING_CONTRACT.md` SHA-256: `7c18eba6f9698df54522e58ea32a5604b3904ce3b6b8f14c165c5ec787e0fea7`
- Adapter ACK: `site-publication-crm-catalog-mapping-20261125-r6@d789c1b0f0b79893303c68768b786f59b0f90f5cb5fba3ed64b0ca246b9bf5d`

The r6 catalog DTO intentionally has no `schema_version` or upstream `freshness` field. The adapter derives freshness from `as_of`, `valid_until`, and its independent maximum-age setting. It rejects stale/invalid snapshots and never exposes numeric price or availability from a stale response. Catalog rows are accepted only from the server allowlist with exact SKU, dimensions, and returned ERP UOM; display labels are not sent as canonical UOMs. An empty catalog or an unmatched SKU becomes a contact-only manager inquiry.

The response parser matches the r6 fields already documented in the API contract. This candidate updates the exact contract pin and adds regressions for stale pins, empty mappings, r6-only error codes, and contract freshness behavior. Intake keeps the existing one-receipt/idempotent semantics, consent, requested options, and no-ERP-side-effects checks.

## Data and runtime boundary

The mapping contract says the local 244-item package is unaccepted and does not prove live ERP UOM, dimensions, price, stock, warehouse, or site-publication profile. Therefore this candidate does not claim live catalog data, does not use static or synthetic prices/stock as real values, and does not enable live API environment variables. Synthetic fixtures remain development-only and the route has a production guard.

No Production, DNS, ERP, CRM, or live API writes were made. No site release manifest has been created or frozen. The platform candidate is still a separate candidate; this local adapter work does not assert that it was installed or that a company publication profile exists.

## Verification status

- Synthetic adapter tests: 19/19 pass after the r6 pin and regression updates.
- Isolated Next 16.4.6 production webpack build: PASS, `BUILD_EXIT=0`, TypeScript PASS, 12/12 static pages generated. Synthetic marker scan of `.next/server` found no fixture SKU/contact/receipt/state strings.
- Browser QA is not complete. The first Turbopack preview failed because the isolated scratch was outside its module root. A webpack dev preview then started at `http://127.0.0.1:49322`, but the approved in-app browser returned `net::ERR_CONNECTION_TIMED_OUT`; native Yandex window accessibility was unavailable. I stopped only the preview session I started. No desktop visual check or exact 390×844 check was obtained; no tunnel, firewall, or browser security settings were changed.
- Live catalog mapping, site profile, API enablement, CRM intake, and Production publication: not performed and still separate gates.

## Portal readiness evidence and non-duplicating onboarding

On 2026-11-25 the site agent reported a read-only portal check: `41km_wood_zero_blank.csv` (233 timber rows) is selected in ERP Catalog, but there are no catalog versions, Offering cards, sync runs, or catalog-import audit rows; `/erp/catalog-map` has no active Catalog items/sets. The agent also reports prior ERP import evidence for 233 timber SKUs (199 positive movements + 34 zero rows) and 11 hardware SKUs. This thread did not repeat that ERP verification. Do not repeat the ERP inventory import: the selected 233-row file is not the full 244-item site catalog and its quantity column is not a live stock feed.

After the exact platform release is installed and reviewed, the non-duplicating path is:

1. Submit the full 21-category / 244-product site package once through the authorized Catalog import, using exact external SKU identifiers. First resolve the timber `source_unit` gap from verified ERP item records; the current local package has null UOM for timber, so those rows must remain unmappable until their exact base UOM is known.
2. Inspect the created sync run and every pending change. Require unique exact SKU matches, no duplicate or ambiguous variants, structured dimensions, and known exact Catalog/ERP UOM. Do not approve unresolved rows in bulk or infer identity from names, lots, or the 233-row stock file.
3. After owner review, explicitly approve the exact pending Catalog rows and apply that sync run once. Verify active Catalog external SKUs before the separate ERP mapping preview.
4. Preview and apply ERP links only against the exact SKU, item-level dimensions, and exact UOM. Complete any required dimension confirmations as audited owner actions; the mapping apply does not import stock or activate site publication.
5. Only after exact mapping, active prices, 41-й км warehouse scope, and an owner-configured publication profile are verified may the site feed display price/available quantity. Keep numeric fields hidden until those gates pass.

This evidence is agent-reported and read-only, not independently checked from this thread. No import, mapping, profile, inventory, API, CRM, or Production action was performed.

## Production executor release gate — 2026-11-25

The site agent reports that the separate platform r6 outer executor r1 (manifest SHA-256 `6e62c1bb7ba1141bdcc9c4a8a879f9ff845db15b334e406f2618e7b3ec3bf3c8`) received an independent NO-GO. Reported blockers include incomplete owner/mode checks for artifact/data/WAL paths, a lock inode race, partially self-attested proxy receipt evidence, and missing integrated automatic-rollback coverage. The frozen r1 is to remain unchanged while an executor r2 is prepared and reviewed. This site thread did not independently review that executor. Until an exact executor successor gets independent GO and is safely installed, do not submit the site package to Catalog sync and do not enable live feed. No catalog import, mapping, profile, site release, or Production action was performed here.

The site agent subsequently reported independent NO-GO for executor r2. Its exact 21-file manifest was checked; local checks were 16/17 PASS with one Windows symlink test skipped. An injected file-copy failure left `src/target.mjs.release-review-01.tmp`, which could cause rollback baseline verification to fail before service restart. A separate recommendation was to fsync the SQLite backup. The main developer was asked to keep r2 immutable and prepare versioned r3 with temp cleanup and a focused rollback regression. This thread did not independently run or review executor r2. Until a new exact r3 receives independent GO and safe installation, do not submit Catalog sync, map ERP items, or enable live publication. No Production/server/ERP/CRM/site changes were performed here.

Latest handoff from the site agent: executor r3 is bound to outer SHA-256 `848dc0abdb338f771dfba3edc1fe4c657096d318b0cc3b8c1ca21d4007756fc8` and inner SHA-256 `110dec4488df12df36e7dfb9026825ed9c776221679cf09938c27d54ba4b5582`, but remains mutable and pending exact review. Bound Windows checks reportedly passed syntax 5/5 and tests 19/21 (0 failed, 2 skipped), plus manifest immutability. POSIX file-and-parent fsync was not run because no Linux runner is available. This site thread did not independently inspect or run executor r3. Maintain hold on Catalog sync, ERP mapping, live feed, and site form until Linux fsync gate, immutable exact-SHA independent review, owner approval, and exact ERP/SKU/UOM mapping are complete. No Production/API/DNS/ERP/CRM changes were performed here.

The site agent later reported independent NO-GO for frozen executor r3 manifest SHA-256 `0961943b8145969a416fc04e34d0a0c9ac91033dc4484eaf600c8242b43d4032`. Its Linux 21/21 result is author-reported; the manifest verifier reportedly passes, but the reviewer found rollback snapshots/manifests/inventory/receipts are copied or `write_text`-created without fsync before service stop. A power loss during installation could leave rollback artifacts non-durable. Main developer was asked to prepare a new versioned executor with durable backup artifacts/receipts and a bound Linux sync-order regression. This site thread did not independently inspect or run executor r3. Keep catalog publication/mapping/feed/CRM intake on hold; no package upload/apply or ERP change is authorized by this status update. No Production action occurred here.

Latest handoff reports independent exact-SHA **GO for code review only** on platform executor r4: outer SHA-256 `df6a50c7311e0c215f9ad4a122a85913dc161a20e5ef8446274600cb23bad941`, inner SHA-256 `824a0c49cbad0b69cbbe0b043f257c4d0508a245ee03410fef389efb8010c648`, functional manifest SHA-256 `73091bc67c41a07c9cd74dbeb0954fff33162343585cb547b335f839fddad9ea`. This is not Production approval, installation, or fresh preflight, and the review result is agent-reported in this site thread. Keep site Catalog import, ERP mapping, live feed, and CRM intake disabled until the API is safely installed under a separate exact owner approval and fresh preflight, then exact SKU/UOM/dimensions/warehouse mapping is verified. No site data write or Production action occurred here.

## Current local adapter readiness — 2026-11-25

Owner has confirmed the exact platform functional SHA `73091bc67c41a07c9cd74dbeb0954fff33162343585cb547b335f839fddad9ea` and executor SHA `824a0c49cbad0b69cbbe0b043f257c4d0508a245ee03410fef389efb8010c648` (outer executor `df6a50c7311e0c215f9ad4a122a85913dc161a20e5ef8446274600cb23bad941`), as reported by the main developer. This supersedes the older owner-approval wording above; it does not mean the API is installed.

Read-only local source check: this r6 adapter pins API contract document SHA `d789c1b0f0b79893303c68768b786f59b0f90f5cb5fba3ed64b0ca246b9bf5d`. `getConfig` fails closed unless `LIST_SITE_API_ENABLED=true` and the exact contract ACK is configured; it also requires HTTPS endpoints (except localhost development), consent version for intake, and max feed age 1–300 seconds. The synthetic route is guarded by `NODE_ENV=development` plus an explicit synthetic-fixture flag. The actual site production environment was not inspected, so this is a source-level gate only.

Compared with r5, both snapshots contain 67 source files and the only source-path difference is `lib/site-public-api.ts`; r6 file SHA is `8653611927b456270be0136289f36c286f2f4243770f293d1f80fbd4baa3c7d4`, matching the frozen contract pin update already recorded. No code was edited and no tests/build/browser/API calls were run in this iteration. Historical aggregate source-tree hash reproduction did not match the prior handoff; do not use a new aggregate hash from this check. Production API remains uninstalled due unresolved root ingress/trusted-proxy gate; no Catalog sync, SKU/UOM mapping, publication profile, live price/stock, CRM intake or site deployment was performed. Main developer alone decides and executes Production changes.

## r7 local freshness fix — 2026-11-25

r7 is a new local candidate copied from r6; r6 remains unchanged. It changes only the client-side catalog expiry calculation: the visible feed now expires at the absolute contract `valid_until` timestamp, rather than deriving a lifetime from request start. This matters if a fresh response carries an `as_of` time older than the request: the client must not display price/availability beyond `valid_until`. A synthetic regression covers that case. Platform API contract/version and all mapping/intake semantics remain pinned to exact r6 (`site-publication-crm-catalog-mapping-20261125-r6`, manifest SHA `73091bc67c41a07c9cd74dbeb0954fff33162343585cb547b335f839fddad9ea`, API contract SHA `d789c1b0f0b79893303c68768b786f59b0f90f5cb5fba3ed64b0ca246b9bf5d`).

Verification run locally on the r7 source: synthetic Node suite 20/20 PASS; Next.js 16.4.6 webpack production build PASS, TypeScript PASS, all 12 routes generated; production server bundle scan found none of `SYNTH-WOOD-001`, `synthetic-preview-v1`, `12345678`. Build ran in an isolated temporary copy and that temp is scheduled for cleanup. No browser desktop/mobile UI QA in this iteration. No live API, production site env, DNS, ERP, CRM or Production was inspected or changed. The feature remains local-only; do not enable live integration until platform API install, proxy gate, exact ERP mapping/UOM/dimensions, warehouse profile and site release approvals are complete.

## r8 readiness revision — absolute expiry acceptance
This versioned readiness copy adds a deterministic regression around the actual expiry scheduler and visible catalog selector: when `valid_until` is reached, the expiry callback transitions feed state to stale and the selector exposes no items (therefore no numeric price/quantity). The timer rechecks the absolute deadline if invoked early and reschedules the remaining time. r7 is retained as-is from this revision point; its earlier readiness manifest was invalidated by a post-review edit before this r8 copy was made, so use only this r8 manifest for current evidence. This is local readiness only, not a release. Production env and live API have not been inspected or called.

### r8 verification status — 2026-11-25
- Synthetic adapter/expiry suite: 21/21 PASS, including deterministic expiry scheduler callback → stale feed state → no visible catalog items.
- TypeScript `tsc --noEmit`: PASS.
- Next 16.4.6 webpack build retry: BLOCKED, failed with Windows `EPERM` creating `.next/server/app/delivery` in the isolated scratch directory; no successful r8 build is claimed. An earlier r7 build predates the new state/timer regression and does not cover this snapshot.
- Browser desktop/mobile (390×844): not run. Production env/live API: not inspected/called. No Production, ERP, CRM, DNS or site data changed; feature flag remains off.

### r9 readiness status — 2026-11-25
This version addresses the r8 review: the hook's expiry callback and deterministic test now share `expireSnapshotState`; the test drives the shared scheduler to the absolute `valid_until`, applies the same pure transition used by the hook, and asserts the fresh catalog's SKU/price/quantity items are no longer visible after transition. Tests: 21/21 PASS. Next 16.4.6 webpack build, TypeScript and prerender: PASS, 12/12 routes. First sandboxed build attempt reproduced `EPERM` creating `.next/server/app/delivery`; the same isolated build succeeded under the approved elevated local build command, indicating a sandbox filesystem restriction rather than a candidate build failure. Production bundle marker scan: 0 synthetic markers. Browser desktop/mobile 390×844 remains unverified. Production env and live API were not inspected/called; no Production/site/ERP/CRM/DNS writes, feature flag remains off. Local readiness only, not a release.
