## Draft PR — R6-root catalog UX and fail-closed Platform price adapter

### Scope

This branch restores the exact installed R6 application source at the deploy root, then applies the selected read-only R28 Platform adapter and catalog UX. The local R6 concept mock is used only as a navigation reference; it is not copied as a bundle and R28 is not described as Production.

The 267 current SKU identities and 19 source categories are retained. The UI groups a family only while each selected option resolves to its exact SKU and dimensions. Only the approved `Вагонка(штиль)` display punctuation is normalized; source links remain intact. Distinct rail, planken, deck and flooring identities remain separate. No approved real product photos are available, so the UI says `Фото пока нет`.

### Safety and data behavior

- A visible/active priced option requires exactly one fresh Platform price matching the exact SKU and full dimensions/length, from the configured Platform tier. Missing, stale, malformed or ambiguous rows fail closed. Static assortment data is never a price fallback.
- Inventory quantity and inventory status are never returned to the browser. Availability validation is server-side and returns only a generic next step.
- CRM intake and receipt endpoints are hard-disabled. No order, reservation, CRM request or payment is created.
- Local synthetic fixtures require development mode, contain no real price or inventory values, and are removed in the Docker build stage before runtime copy.

### Exact pins

- Repository/base: `domosedoff/list`, `main@27e023b86c5e836263b8f4296cdbd45cf086f17b`.
- Installed R6 manifest: `ea849ca74edfef808bc65c4b68e3ed699ef4c75331567398106862a3dd93eab2`; archive SHA-256 `2c7d1a68416f07ad33ef4be7f5b4c7f4fb5bb463db7f64e5b0347d2beab63cdc` (63 source files).
- Reviewed R28 readiness manifest: `cf470aff440348235d6e029995534adb25f8cd1ca79fcde8045cae19c5add131`; selected candidate source manifest file SHA-256 `bd1c293a7a25cb22ef92e449bbe5c9e890163889dec3836a9267fc557c9fc4f7`.
- Platform pins: release `cec27210872b9bfaf0d8f3b3dbb376145bf41c1b28be2f0f6e847550fcf7fc08`, API contract `d33442585f26a61d0be21e732fc08bf964cf1c9c4ac9b5bcbf77b67f9813a83e`, mapping contract `7c18eba6f9698df54522e58ea32a5604b3904ce3b6b8f14c165c5ec787e0fea7`.
- Release manifest: `RELEASE_MANIFEST.json`, SHA-256 `36599c0f8e65cdb07de3145eec711b6295fafff2b05e7b35261781316cad2568`; source tree SHA-256 `09fb18e517bddacb0775cdba51cdcd7d33ddbcc18d3495cdc2b5d93bfeb2acd5` (76 Docker-context files).
- Exact copy of the installed R6 source manifest: `release-evidence/r6-catalog-ux-r1/R6_SOURCE_MANIFEST.json`, SHA-256 `ea849ca74edfef808bc65c4b68e3ed699ef4c75331567398106862a3dd93eab2`.

### Verification

- `node verification/r6-catalog-ux/run-tests.mjs`: 33/33 pass; includes the 267-SKU identity, exact dimensions, no-feed/no-price visibility, stale/error hiding, no browser inventory fields, disabled intake and production synthetic guard.
- `npm run build -- --webpack`: exit 0; TypeScript passed; 12 static pages prerendered. Build ID `9FHWxZhKhLDzAlmN1whRq`; output tree SHA-256 `0a3d66d4e001ae7823737d8542c521162f8a35f991f6302c4de12118846bba23`.
- Synthetic payload scan: 7 fixture-specific markers had 0 hits in compiled `.next/server` output (excluding `*.nft.json` trace metadata) and `.next/static`. One trace JSON contains only the fixture filename as path metadata; Docker removes both fixture source files before runtime copy. Docker image contents were not inspected.
- `git diff --check`: pass.
- Browser preview: `127.0.0.1:32199` timed out in the approved in-app browser. Desktop and mobile 390×844 visual acceptance are unverified.
- Docker CLI unavailable; no image build/inspection is claimed.

### External gates

Main developer's latest read-only Platform status: 267 products / 19 categories; mapping preview has 11 rows already mapped and 256 requiring ERP dimension confirmation; no selected Sale tier and publication feed off. This does not verify active exact pricing for the full catalog. No Production or Portal changes were made.

This PR is draft and is not approved to merge or deploy. Independent exact-commit review and later Platform mapping/tier/feed acceptance are required; visual acceptance remains open.