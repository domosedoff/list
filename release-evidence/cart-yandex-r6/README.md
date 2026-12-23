# Cart and Yandex export — draft R6

Site-only successor to the R5 draft. No production deployment or platform configuration is included.

The checkout adapter sends a single bounded request to the platform intake, and requires a confirmed receipt with no ERP order or reservation. Receipt recovery precedes retries with the same random key. Only the key and timestamp are retained in session storage. Unverified lines are sent together as a product verification request; no prices or availability are invented.

The historical reviewed intake contract and the currently used retail feed contract are pinned separately in the manifest. They have not been confirmed as one deployed, compatible profile. Checkout stays off until the platform owner confirms the exact installed contract, profile, consent text and version, and a controlled end-to-end acceptance is authorized.

The Yandex endpoint remains off by default. Export requires a scoped SKU allowlist, current exact platform prices, private read-only stock validation and approved images. Two AI-generated illustrations are bound to their exact source records and SHA-256 hashes. They are labeled as illustrations on the site and require explicit per-SKU hash approval before export. They do not establish that the other products have approved photos. No fallback price, stock token or image approval is shipped.

Local evidence: 33 existing site checks and 27 additional checks passed, including real XML parsing, missing image approval, unavailable stock and exact source image binding. The Next webpack production build and TypeScript passed. Browser and server JavaScript fixture-marker scans found no hits. A separate synthetic platform-handler run passed for verified shortage and unverified requests, with one linked intake/deal, receipt recovery and no ERP effects. That run used an isolated, synthetic platform database and an explicit test projection between the two contract shapes; it does not prove live compatibility.

Yandex cabinet onboarding was reached, but accepting the onboarding terms and submitting a feed were not performed. Actual Yandex validation, production checkout/CRM, live stock validation, approved photo coverage, privacy/consent approval and production image acceptance remain open. Docker and PR checks are provided by the draft workflow; review the exact resulting run before any release.

Reference: https://yandex.ru/support/merchants/ru/connect/assortiment.html
