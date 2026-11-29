# Site R28 — positive exact-variant cart-flow regression

Status: frozen local test candidate for independent review. `deployment_allowed=false`.

## Parent and scope

- Exact parent R27 manifest: `1e09298cb4cd6a44dd57ae50b0a5d1e541b1b55cf86ac7fd399762c060513902`.
- R27 is preserved byte-for-byte as `R27_READINESS_MANIFEST.json`; no R27 candidate file was edited.
- The only R28 application-source change is the development-only synthetic retail preview SKU, changed from an unmatched sample to exact display SKU `41KM-0015` (50×50 mm, 3 m). The fixture remains synthetic and contains no stock or availability.
- A new bound Node regression follows that item through the public catalog BFF, the existing fresh/exact variant display predicate and retail formatter, a cart line in canonical `м²`, and the same-origin stock-validation BFF with transport stubbed in-process.
- No dependencies were added. No live endpoint is called. No platform, ERP, CRM, order, reservation, or movement write is possible from this test.

## Verified and unverified

- The exact synthetic catalog-to-cart-and-validator regression is bound in `verification/R28_FLOW_TAP.txt` and `verification/R28_FLOW_RESULT.json`.
- The regression source-checks the existing card's fresh-price rendering and SKU/unit add-to-cart wiring. It exercises the BFF and cart validation helper with deterministic in-memory HTTP transport for the three accepted statuses and a timeout failure, checks browser responses for redaction, and confirms the cart snapshot is unchanged.
- `verification/site-r28-browser-scenario.md` contains the manual card/cart/browser-network scenario for the next approved same-host preview. It was not run because this environment has no DOM/browser automation dependency and no approved preview route.
- Docker image, Compose, visual browser, live mapping/tier/profile/token/feed and Production acceptance were not run and remain separate gates.
- This test-only candidate does not authorize a build or Production deployment.
