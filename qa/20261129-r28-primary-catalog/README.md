# R28 primary catalog QA

This is an external QA-only harness. It does not modify frozen R28 and does not call Production or the platform over the network. The test stubs `fetch` in process and drives the actual R28 site catalog route.

It checks the positive path for the exact synthetic display row `41KM-0015` (50 × 50 mm, 3 m): the public catalog response carries the selected retail-tier DTO, exact SKU/dimensions match the site card, the UI source renders `formatRetailPrice(feedItem)` only for a fresh exact row, and the formatted sample is `1 234,50 ₽ / м²`. It then supplies an empty upstream catalog (the platform representation after zero-stock variants are omitted) and asserts the BFF and visible product set are empty.

The test also pins the exact R28 manifest and the five source files it exercises, checks the Platform R3 contract pins, and rejects stock, cost, wholesale, generic-price, and ERP identity fields in the browser-facing response. It deliberately imports no cart/stock-validation code.

## Run

From the frozen R28 candidate directory:

```powershell
node --experimental-strip-types --import=./verification/register-test-loader.mjs --test verification/site-r24-platform-pins.test.mjs verification/site-r23-catalog-filter.test.mjs ../qa/20261129-r28-primary-catalog/primary-catalog.test.mjs
```

Recorded from the clean PR worktree based at `27e023b86c5e836263b8f4296cdbd45cf086f17b`: Windows Node v22.16.0; 12 tests passed, 0 failed, 0 skipped (11 R24/R23 tests plus this focused positive catalog test). Node emitted experimental type-stripping and module-type performance warnings. This is synthetic route/formatter/source evidence, not a browser-DOM render, live API check, Docker build, or Production acceptance.

Pins: R28 readiness manifest `cf470aff440348235d6e029995534adb25f8cd1ca79fcde8045cae19c5add131`; test file SHA-256 is recorded in the handoff/journals for this iteration.

This repository copy is path-adjusted from the external QA package whose manifest SHA-256 is `53eb928b6a2ac35436f20ea8baf16cf3b21a5ae7b0aafdf3789e42e4a606668a`. The test assertions and R28 source pins are unchanged; the copy has its own QA manifest below. The original external QA artifact remains untouched.
