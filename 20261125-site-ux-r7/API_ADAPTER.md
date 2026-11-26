# Site UX candidate — integration hold

This candidate is based on installed site release `20261124-r6`. It changes only the local cart presentation and narrow mobile header layout. API adapter files copied during an earlier preparation pass were removed; no API route, synthetic fixture, live catalog feed, or CRM submit is included in this candidate.

The platform developer reports platform candidate r7 (`712f92e4e0d14a5c177cda0c7e431ebec36d1b18bccb33fc0357a6378214b237`) received independent NO-GO and is preparing r8. Do not connect this site candidate to r7 or enable a site API flag. After an exact reviewed r8 contract and a verified 41-й км catalog/profile mapping are available, prepare a new site version for receipt, idempotent replay, CRM display, consent, and zero ERP side effects.

The cart remains browser-session-local. It supports SKU title fallback, quantity controls, line removal, and clear-cart. Its note must continue to say that real submission is not connected until the platform gate passes.
