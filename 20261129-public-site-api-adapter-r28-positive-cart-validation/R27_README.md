# Лиственница — R27 cumulative site integration candidate

Status: local candidate only; `deployment_allowed=false`. No live site configuration, profile, credential, feed, mapping, price, or stock was changed.

## Exact parents and scope

- Current live site parent is R6: `MANIFEST.json` SHA-256 `ea849ca74edfef808bc65c4b68e3ed699ef4c75331567398106862a3dd93eab2`; the owner-reported running image is `listvennitsa-site:20261129-logo-r6`, image ID `sha256:a921a3a2b9e11ad5a73a9a790699438ce3a9a7085639681be436a4112010dc86`.
- R26 remains frozen and unchanged at `R26_READINESS_MANIFEST.json` SHA-256 `973c0e4795f7180fa8fc7b5c69e63ffd2bd9b179c115d2f45cdaa7b33c87c066`. R27 carries the reviewed R26 retail feed, positive-stock-only publication, hidden-stock browser DTO, server-to-server validation and mobile cart changes on top of R6's logo/site baseline.
- R27 retains all 63 R6 source files (50 byte-identical, 13 adapted), and all 75 R26 source files except the generated `tsconfig.tsbuildinfo` artifact. Four R26/R6 merge files are intentionally reconciled: `app/layout.tsx`, `app/site-interactions.tsx`, `deploy/compose.yaml`, and `styles.css`; the two R6 logo assets are retained. The combined source has 76 files.
- Platform dependency is the installed R3 release: manifest `cec27210872b9bfaf0d8f3b3dbb376145bf41c1b28be2f0f6e847550fcf7fc08`, API contract `d33442585f26a61d0be21e732fc08bf964cf1c9c4ac9b5bcbf77b67f9813a83e`, mapping contract `7c18eba6f9698df54522e58ea32a5604b3904ce3b6b8f14c165c5ec787e0fea7`.
- Unique image tag: `listvennitsa-site:20261129-r27`. The Compose service remains `up --no-build`; the exact source must be built and the final image identity reviewed before any restart.
- The R6 request form is retained as a local-only non-submitting form. CRM intake, order, reservation and stock changes remain disabled.

## Verification and live gates

- `node verification/run-r27-tests.mjs` runs the inherited retail/privacy/runtime guard tests, the mobile cart regression, and the R27 merge checks. It writes only local test evidence; no platform endpoint is called.
- Source tree contains 76 files. The bound local suite passes 40/40 Node synthetic tests and 7/7 Python runtime-guard tests; exact result and TAP hashes are recorded in `verification/R27_SYNTHETIC_RESULT.json` and `verification/R27_SYNTHETIC_TAP.txt`.
- Exact-source Next 16.4.6 build passed on Node 22.16.0 / TypeScript 5.9.3 in a disposable 76-file scratch copy. It generated 12 static pages; build output SHA-256 `a1eef16d8ae9b9020cdcbbb2d22213ef10cbd7be10be6a7aead5cd96714b99ca`. The scratch was removed and the frozen candidate source remained unchanged. This was a local Next build, not a Docker image build.
- Live 41-й км Catalog→Offering→ERP mapping, canonical UOM/dimensions, warehouse, grants, selected sale tier and posted actual receipt cost remain unverified. Historical CSV/SKU crosswalk is not live mapping evidence.
- The site runtime's no-token health transport check from the current R6 container returned HTTP 200 with no redirect on 2026-11-29; the exact owner-reported note is copied as `R6_LIVE_PLATFORM_HEALTH_SMOKE.md` (SHA-256 `b6f2c96179922a7c3624ae2a6d02425b21b4e27870d76299f04577be61a699d1`). This does not prove R27 catalog/token acceptance.
- Feed, profile and token remain off. No browser visual acceptance is claimed.
- No R27 Docker build, resolved base digest, final image ID/RepoDigest, Compose render, or R27 browser/mobile runtime acceptance is claimed yet. The local desktop runtime has no Docker/Podman. The production host was reported at 97% disk use and is not used as a build runner.
- Before release, use an approved builder with fresh disk headroom; verify exact source, Compose runtime env-file safety, image digests, browser/mobile/network privacy, exact live mapping/tier/cost, and read-only stock validation. Main KB Platform developer remains the sole Production releaser.
