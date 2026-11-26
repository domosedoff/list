# r5 review

- Base: installed isolated website release `20261124-r4`; r5 source is 58 files, with exactly two changes: the catalog quantity summary and the image tag in deploy compose.
- The catalog now presents the rounded final order quantity in both the product card and basket. Board-count arithmetic remains internal to the calculation; canonical SKU, chosen dimensions, length, grade, finishes, and add/remove behavior are unchanged.
- Product JSON is byte-identical to r4; no prices, stock, reservations, CRM submission, or ERP integration were added.
- `npm run build` passed (Next 16.4.6; 10 routes). Browser preview on desktop passed: 1 m² showed only `К заказу: 1,104 м²` plus the existing width caveat; adding to basket showed only `К заказу: 1,104 м²`; clearing reset the cart to 0. Mobile 390x844 was passed before this text-only change; no CSS changed.
- Production was not changed during local candidate preparation. A new exact manifest and fresh server preflight are required before deployment.