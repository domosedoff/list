# r6 review

- Base is the installed isolated release `20261124-r5` (58 source files, image tag `listvennitsa-site:20261124-3`).
- r6 adds the standalone `/cart` route and shared tab-scoped cart storage; header/catalog links point to it. The inline cart section and visible image-caption badge were removed.
- Exact diff from r5: three added files and four modified files, no removals. Product data and images are unchanged. No prices, inventory, reservations, CRM submission, ERP integration, or business records are added.
- Build evidence: exact app source copy built with Next.js 16.4.6; `BUILD_EXIT=0`, 12 routes prerendered including `/cart`. The deployment will rebuild from the exact archive and smoke-test `/`, `/catalog`, and `/cart` in a temporary container before promotion.
- Local visual QA was blocked by the Windows sandbox/browser bridge. Production HTTPS currently returns 200 for `/` and `/catalog`; the new `/cart` path will receive a server-side smoke check during deployment. User interaction and mobile layout remain to be checked in the live browser.
- Release image tag is `listvennitsa-site:20261124-4`; deployment replaces only the isolated `listvennitsa-site` container/current symlink and retains r5 as rollback.
- The local cart does not create an order, CRM lead, reservation, or inventory movement. It states this limitation to visitors.
