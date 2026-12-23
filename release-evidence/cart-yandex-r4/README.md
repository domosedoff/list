# Local site review: cart and Yandex export

Base Git commit `6ad880f752e4bcf9b5b95f7941685886af32c35a`. The running site was read from image `sha256:9a2d8466645cfc1601f4cb6b0b8f1962b94fa223b962ffebae171d5a45950025`. The parent candidate was R3, manifest `aed0701c27f90fa807dd574ad91095679cf0c442bfcf11286ec3fba6948fff2c`.

Release manifest SHA-256 `c14d514f3dcb0bf7c035cfe8c201f8a5f9002e4f2f685d70ad56104db7ed9fd0`. Source tree SHA-256 `1f4cb22a1160bdc9921d55a4c64a0da67b1c97c4df6263f391f038e9e5636294`, 161 files. The workflow verifies every payload file before building the image. Runtime secrets are excluded.

The cart keeps selections in the current tab and derives prices from the fresh platform feed. Stock validation remains a separate private server-side capability. Checkout is hard-disabled until a reviewed intake contract and configuration exist. The Yandex export is independently disabled by default and requires a bounded approved SKU list, exact matching photos, fresh prices and private stock validation. No generated photo or static price is used as a product source. The old static oil price list was removed from the active application.

Local evidence: 33 existing regression checks and 16 new checks passed. Next webpack production build and TypeScript passed. The production JS marker scan found no synthetic preview markers. All 161 payload hashes matched the build scratch. The local embedded-browser test used synthetic data and verified adding, increasing and deleting a cart item and recalculating its total. The mobile viewport, Docker image and real Yandex/CRM end-to-end acceptance remain open. The Docker workflow runs on PRs, but no local Docker executable was available.

Read-only production observation: `/yandex.xml` returned 404, `/cart` returned 200, and the site catalog returned 235 priced variants at the observed fresh snapshot. Only one exact photo binding was observed, without independent rights or image-size verification. The stock validator and checkout were off. Yandex configuration and credentials were absent. No production, platform, ERP, CRM or DNS writes were made. The observation does not establish current feed freshness or Yandex acceptance.

Next gates: verify the exact PR and CI image, approve actual product photos and the export allowlist, confirm a scoped read-only stock-validation capability, validate the generated XML in Yandex, and review a supported platform intake/consent contract before enabling CRM checkout. No production deployment is authorized by this candidate.
