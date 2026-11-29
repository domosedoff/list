# Exact Catalog↔ERP mapping and site onboarding — contract

The mapping feature reuses the existing company-scoped Catalog Item, Offering, ERP item/link, transaction and audit tables. It creates no parallel catalog and is separate from public publication activation.

## Supported import and activation

The authorized route `POST /api/companies/{companyId}/catalog/import` accepts the bounded Catalog extraction JSON body, requires a company-manager session and CSRF token, and creates a sync run. `GET /api/companies/{companyId}/catalog/sync-runs` and `GET /api/sync-runs/{syncRunId}/changes` allow the owner to inspect it. Pending changes require an explicit owner action through `POST /api/catalog-changes/{changeId}/resolve` with `{ "action":"approve" }`; only then does `POST /api/sync-runs/{syncRunId}/apply` activate them. Default apply does not include unresolved pending rows. Each approval and apply is attributed to the authenticated actor. There is no implicit bulk approval in the import route.

The exact local package used by the synthetic import test contains 21 category rows and 244 unique product rows. Its 244 product rows are marked `needs_owner_input=true`, so the test stages them, confirms all 244 are pending, explicitly resolves each approval, applies the sync run and checks that 244 products become active. This exercises service functions on a synthetic DB; route registration/permissions remain separate from this service-level path. The local package is not an accepted Extraction package and has not been uploaded/applied to a company.

## Preview

Portal: `POST /companies/{companyId}/erp/catalog-map` with CSRF and `action=preview`.

Service: `previewCatalogErpMapping({ companyId, actorUserId })` returns `{ snapshotHash, counts, rows }` without writes. It considers active product Catalog rows only, resolves exact `catalog_items.external_id === erp_items.sku_code` within the same company, and reports duplicates, missing rows, inactive ERP items, conflicting links, unit and dimension mismatches. Lot observations and names are never used to infer variant identity.

Structured dimensions are read from either `attributes_json.variant_dimensions` or importer-normalized `attributes_json.facts.variant_dimensions`. Each dimension is a numeric value with an explicit unit. `facts.dimensions` display text and product names are not parsed. A missing `variant_dimensions` field means unknown dimensions and fails closed. An explicit empty array means dimensionless only when the exact ERP item has no item-level dimensions and the declared Catalog source/base UOM exactly matches ERP base UOM. Missing Catalog UOM is `catalog_uom_unknown` for both dimensioned and dimensionless rows; missing ERP UOM is `erp_uom_unknown`; neither can be applied. A different UOM is `catalog_uom_mismatch`. UOM comparison preserves the stored token (apart from treating an empty/whitespace-only value as unknown); visually similar Latin and Cyrillic strings remain different. Dimension confirmation cannot override any unknown or mismatched UOM. If item-level ERP dimensions are absent but Catalog dimensions are structured and both base UOM values are known and exactly equal, status is `dimensions_confirmation_required` and apply requires an explicit row confirmation. Public site publication is stricter: it requires the exact dimensions to be persisted on the ERP item after that audited confirmation. Existing links or matching price/lot variant dimensions do not bypass confirmation. An explicit empty Catalog dimension array remains publishable only when ERP item-level dimensions are also empty.

## Status codes

`eligible_exact`, `dimensions_confirmation_required`, `already_mapped`, `duplicate_catalog_sku`, `ambiguous_erp_sku`, `missing_erp_item`, `inactive_erp_item`, `catalog_dimensions_unknown`, `catalog_uom_unknown`, `erp_uom_unknown`, `catalog_uom_mismatch`, `dimension_mismatch`, `offering_link_conflict`, `erp_item_linked_elsewhere`, `duplicate_erp_link`, `shared_offering`.

Canonical uniqueness constraints remain enforced; the defensive duplicate/ambiguous states fail closed for imported or legacy records.

## Apply and rollback

Portal: same route, `action=apply`, exact `snapshot_hash`, random idempotency key, selected Catalog item IDs and explicit `confirm_dimensions` for rows that need it. Service: `applyCatalogErpMapping({ companyId, actorUserId, snapshotHash, idempotencyKey, rows })`.

Apply rechecks access, snapshot and row statuses inside one immediate transaction. It creates an Offering identity only for selected rows that need one, adds exact ERP links and explicitly confirmed item dimensions, and records actor/time/source plus batch audit. It does not import Catalog records, price, stock, lots, reservations, orders, site-publication items or enable a profile. Duplicate idempotency key with the same request returns the prior receipt; changed selection or stale snapshot conflicts without partial writes.

Rollback uses `action=rollback` and the batch ID. Only rows created by that batch are removed, and only while links, Offering and dimension state still match the recorded write set. A mismatch aborts the full rollback; repeated rollback returns the already-rolled-back result. Batch history and audit remain.

## Current static package and live-data boundary

Package r2 is an unaccepted local transformation of site product data: 244 unique SKU, 233 structured timber dimension sets (thickness/width/length in metres), 11 explicit dimensionless hardware items, and no commercial fields. Its dimensions match the separate local import CSV by exact SKU; that is not a live ERP mapping proof. Its timber `source_unit` is null. The independent synthetic ERP fixture carries 233 m2, 9 шт and 2 уп values and tests the code path, not Production truth.

Synthetic preview returns 233 `catalog_uom_unknown` timber rows because the local package has no source unit for them; none can be applied by confirming dimensions. The 11 `eligible_exact` hardware rows have an explicit package UOM that matches the independent synthetic ERP fixture. This is not evidence of live ERP units. Once Catalog and ERP units are both known and equal, a separate synthetic row proves that explicit dimension confirmation remains available. Live hardware base UOM, exact ERP row mapping, warehouse identity for 41-й км, live stock/price and per-row dimension confirmations remain unverified. Before any data apply, an owner must inspect the exact preview and confirm the exact write set. The static Catalog package approval does not approve ERP mapping, price, stock, warehouse scope or publication activation.
