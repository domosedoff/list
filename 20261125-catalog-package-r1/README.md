# Local site catalog import candidate r1

This is a local conversion of the deployed site's static r6 catalog JSON into the payload shape accepted by the platform's authenticated Catalog Import route (`POST /api/companies/:companyId/catalog/import`). It is **not** a Site Extraction/Ingestion package and was not uploaded or imported.

## Contents

- `catalog-import.json`: 244 product variants keyed by the site's stable SKU plus 21 generated profile categories. Timber rows retain the exact dimensions, length and grade from r6. Product `external_id` is the site's SKU, not a verified ERP item or variant ID.
- `build-catalog-import.mjs`: reproducibly builds the payload and runs the platform importer against an in-memory synthetic database. It refuses to overwrite an existing output.

The source file is `clients/listvennitsa/site-candidates/20261124-r6/source/app/catalog/catalog-products.json`, SHA-256 `df97ddc9ef2b8f970b4b5770750be2cc38cfa51222f1d1b90993fa13f0cc28ee`. A local comparison against the saved v2 CSVs found 244/244 unique SKU matches; for all 233 timber rows, dimensions and length matched, and grades matched where the CSV name encoded a grade. This is a source-file comparison, not a live ERP join. The generated payload contains 265 catalog records total (244 products + 21 categories), no prices, availability, stock, reserves, lots or ERP internal IDs. `catalog_complete` is false, so the payload does not claim to be a full live ERP snapshot or request removal of omitted records. Products are marked as requiring owner review because live ERP mapping is unverified.

## Verification

`node build-catalog-import.mjs` passed against the local platform snapshot `kb-prod-reconcile-final-20261023/src/db.mjs`: the in-memory importer retained all 244 unique product SKUs and 21 categories, assigned each product a category, and created no price/availability observations. This validates payload shape and importer behavior only; it does not validate live ERP matches or prices/stock.

## Limits before any import

The platform's Site Extraction worker fetches HTML and extracts JSON-LD; it does not execute the site's React code or convert arbitrary client-side JSON into 244 products. The manual Knowledge Intake route accepts a different schema (`schema_version: 1.0`) and accepting it also stages a catalog sync and queues structuring. Do not represent this local JSON conversion as a fetched webpage snapshot.

The Catalog Import route writes a sync run when submitted. It does not prove or create the Catalog Item → Offering → ERP SKU mapping needed for the live website feed; those links must be established and verified through the platform's supported workflow. This artifact was not submitted, no portal records were created, and no Production/ERP/CRM/site data changed.
