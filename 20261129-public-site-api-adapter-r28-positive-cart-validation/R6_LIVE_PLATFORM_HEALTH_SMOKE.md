# R6 live HTTPS health smoke — read-only evidence

Date: 2026-11-29 06:07 MSK. Run from the approved SSH alias `kb-leadbot-prod` as leadbot, using `docker exec` in the currently running site container. Container observed at run time: `listvennitsa-site:20261129-logo-r6`, image ID `sha256:a921a3a2b9e11ad5a73a9a790699438ce3a9a7085639681be436a4112010dc86`, state running/healthy.

One Node built-in `fetch` GET to the exact `https://kb.complexmedia.ru/api/health`; `redirect: manual`; 8-second timeout; no Authorization header/token/body; response body canceled after headers. Observed JSON: `{"status":200,"redirected":false,"url":"https://kb.complexmedia.ru/api/health","content_type":"application/json; charset=utf-8"}`. TLS certificate validation used Node defaults. No environment values, product data, mapping, price, stock, profiles or feed state were read. No intended persistent write; the request may appear in ordinary HTTP access logs.

This proves only that the current site R6 container can reach Platform R3 health over HTTPS without a token. R6 is the visual/logo-only release, not the commerce adapter. It does not test `/api/public/site/{id}/catalog`, bearer validation, selected tier, 41-й км mapping, positive-stock filtering, the R26/R27 source, or browser privacy/acceptance. R26 remains local/off; site integration is not yet accepted.
