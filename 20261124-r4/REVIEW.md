# r4 review

- Base is the installed website source archive `20261124-1`; its SHA-256 is recorded in MANIFEST.json.
- Source diff: only catalog UI files, .dockerignore, deploy/compose.yaml image tag, and 15 category illustration assets; no base files removed.
- Public product data contains no prices or stock quantities. Cart is browser-local and does not submit a lead or reserve inventory.
- Build passed on the working tree whose 58 source files match this candidate byte-for-byte, except deploy/compose.yaml (not used by Next build). The exact isolated candidate build was blocked by Turbopack dependency-root resolution; this limitation is recorded.
- Browser QA verified desktop text, variant-to-SKU mapping, cart add/remove. Mobile viewport 390x844 passed before the final text-only edit; no CSS changed.
- This is an exact release candidate. Production installation still requires a fresh server preflight, lock, backup, image build, route/health checks and rollback pointer.