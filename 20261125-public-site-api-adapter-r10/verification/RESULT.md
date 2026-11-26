# r10 local review candidate — 2026-11-26

Status: frozen local review snapshot only. It is not a deployment package or Production approval.

## Scope

- Base UI: UX r8 source tree `124bb313a298dcc081141fd1ff2eb959b33d0ee61822cd0199d6b6f1e0fc64b9`; r8 and previous r9 folders were not modified.
- Platform pin: r9 manifest `4dbb98eff44eceebbf95602f03e058263709e94acdcb682a64bbb15c13cd265e`; API contract `4d8382ca93e2cecb36db630ef459e04a9b0d24dd8fc51605542e791483ea31ce`; mapping contract `7c18eba6f9698df54522e58ea32a5604b3904ce3b6b8f14c165c5ec787e0fea7`.
- Cart sends raw requested `line.quantity`; whole-board rounding is a display estimate. The estimator is marked `≈` and labeled for accessibility. It is not sent as `rounded_quantity` or `board_count`.
- Success requires the actual r9 receipt marker `order_intake_created: true`, a receipt ID, and explicit `order_created: false` / `reservation_created: false`.
- A non-empty cart whose SKU/dimensions/UOM cannot be resolved from a fresh exact catalog is blocked locally. It is not silently submitted as an empty `contact_request`; the browser cart remains, and the UI says the product request was not sent. Empty contact-only requests remain supported.
- Mobile header CSS retains the <=410px right alignment rule for `.menu-toggle`.

## Verification

- Synthetic adapter suite: `node --experimental-strip-types --test verification/site-public-api.test.mjs` — 24/24 pass, 0 fail/skip. Covers raw base-UOM and linear_m quantity paths, exact UOM, r9 DTO/receipt, replay/conflict, stale/missing mapping, unresolved-cart blocking, and mobile menu CSS rule.
- Production build: Next.js 16.4.6 direct `build --webpack`, isolated scratch, narrow elevated local run — exit 0; TypeScript passed; 12/12 static routes generated. Source files in the build input matched current r10 source 69/69 by SHA-256.
- Server bundle scan for synthetic fixture markers (`SYNTH-WOOD-001`, `synthetic-preview-v1`, `12345678`, `Synthetic visitor`, `LIST_SITE_SYNTHETIC_FEED_STATE`) — no matches.
- Browser acceptance is blocked, not passed. In-app browser opening `http://127.0.0.1:43187/catalog` timed out; ordinary shell loopback request was denied and the narrowly escalated local HTTP request timed out. The owned preview process was stopped. No desktop screenshot, visual interaction proof, or exact 390x844 mobile viewport result exists. CSS source check is not device QA.

## Open integration gates

- Last project/site-agent status reports that the platform r9 API is not installed. I did not independently query Production/API/profile state in this run; no Production feed or intake endpoint was called.
- Exact active Offering/SKU/dimensions/UOM mapping and the 41-й км publication profile were not rechecked in this run; prior project evidence says the active catalog map was empty. Treat live readiness as unverified.
- A separate mutable platform candidate was reported in progress for safe manager intake of unverified product lines. Its exact DTO/hash and review are not available here, so this r10 remains pinned to frozen r9 and does not assume that new contract.
- When feed/mapping is stale, absent, or ambiguous, this r9 API contract cannot persist the non-empty basket as structured lines in a manager contact-only request. r10 therefore fails closed and retains only the local browser cart. A platform contract that safely stores the requested line snapshot during verification is still needed for CRM follow-up without losing the cart.
- No live CRM deal, platform cart record, ERP order, reservation, movement, payment, or shipment was created. Synthetic fixture uses only local fake values.

This manifest is for independent review of the local code and test files. The local preview explicitly had live API configuration disabled; this run did not inspect Production environment flags. It does not authorize enabling live integration, DNS changes, or publication.
