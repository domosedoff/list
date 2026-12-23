# Local site review: cart and Yandex export

Base Git commit `6ad880f752e4bcf9b5b95f7941685886af32c35a`. The running site was read from image `sha256:9a2d8466645cfc1601f4cb6b0b8f1962b94fa223b962ffebae171d5a45950025`. The preceding R4 commit is dabfe6001e83f1234759ed5ed93c740a688ac735, manifest c14d514f3dcb0bf7c035cfe8c201f8a5f9002e4f2f685d70ad56104db7ed9fd0. Its parent was R3, manifest `aed0701c27f90fa807dd574ad91095679cf0c442bfcf11286ec3fba6948fff2c`.

Release manifest SHA-256 `61c3abfc42dbf98ec0f6ca65ce58cc5df4909060f54db72724b1dacda5517dc6`. Source tree SHA-256 `e87afab1a37137a3325e8de2fbc24bfcbed659d50412c61db937be5c6046317e`, 165 files. The workflow verifies every payload file before building the image. Runtime secrets are excluded.

The cart keeps selections in the current tab and derives prices from the fresh platform feed. Stock validation remains a separate private server-side capability. Checkout is hard-disabled until a reviewed intake contract and configuration exist. The Yandex export is independently disabled by default and requires a bounded approved SKU list, exact matching photos, fresh prices and private stock validation. No generated photo or static price is used as a product source. The old static oil price list was removed from the active application.

Local evidence: 33 existing regression checks and 19 new checks passed. Next webpack production build and TypeScript passed. The production JS marker scan found no synthetic preview markers. All 165 payload hashes matched the build scratch. The local embedded-browser test of R5 used synthetic data and verified adding, increasing and deleting a cart item and recalculating its total. The three false-beam profiles were visible. The initial navigation timed out while compiling, then the tab loaded successfully. The mobile viewport, Docker image and real Yandex/CRM end-to-end acceptance remain open. The Docker workflow runs on PRs, but no local Docker executable was available.

Read-only production observation: `/yandex.xml` returned 404, `/cart` returned 200, and the site catalog returned 235 priced variants at the observed fresh snapshot. Only one exact photo binding was observed, without independent rights or image-size verification. The stock validator and checkout were off. Yandex configuration and credentials were absent. No production, platform, ERP, CRM or DNS writes were made. The observation does not establish current feed freshness or Yandex acceptance.

Next gates: authorize the public repository transfer or use an approved private destination, create a draft PR and verify its CI image, approve actual product photos and the export allowlist, confirm a scoped read-only stock-validation capability, validate the generated XML in Yandex, and review a supported platform intake/consent contract before enabling CRM checkout. No production deployment is authorized by this candidate.

Delivery correction: the live finishing page displayed 150 RUB/km, while the requested tariff is 300 RUB/km with a 3000 RUB minimum. The candidate uses the requested rate, checks platform quotes against it and rejects mismatched or stale-tariff signed quotes. Real delivery routing was not called.

The false-beam landing now explicitly shows the requested G, P and closed O cross-sections with diagrams. The page asks for dimensions for confirmation.
