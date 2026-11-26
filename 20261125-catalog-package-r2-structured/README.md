# Structured Livenitsa catalog package r2

This is a new local data candidate derived from the unchanged r1 site catalog package and the 41-km import CSV. It is not an accepted Site Extraction package ID and has not been uploaded or applied.

- Source site package: clients/listvennitsa/site-candidates/20261125-catalog-package-r1/catalog-import.json (SHA-256 e26e2df38ec16c46bf0d0bd9ee1e74369df92e0c33cafd47cbd609397fbefb0d)
- Dimension enrichment: clients/listvennitsa/import_batches/41km_2026-11-23_v2/41km_wood.csv (SHA-256 3ae95c1baeb058e4346e8f25e59e82b4f45298fd2b4b3410673e8577bd883d91)
- Exact SKU join: 233/233 timber records; thickness, width and length match the separate CSV columns for all rows.
- Timber dimensions are explicit in metres under facts.variant_dimensions; grade remains a descriptive fact.
- The 11 hardware records carry source units from the matching hardware CSV (9 шт, 2 уп) and an explicit empty dimension array. Live ERP base UOM still needs direct verification before publication.
- No price, stock quantity, lot, reservation, internal ERP identifier, CRM data, or mapping confirmation was copied.
- Package SHA-256: 9e92bda0c9e87e664635cbd4fa23419dc76be1b481e0836d34ecd4751efe7ccb

Do not POST this file to Production until the platform mapping code accepts the importer-normalized facts shape, exact SKU/UOM preview is reviewed, and live release preflight is complete. The package itself does not activate a site feed.
