# R3 public API and staff-workflow contract

Candidate only. The exact 89-file baseline aggregate is `8fada78a0cd2e7be5669e35be39fa1db725be9cab45e477720d04dde6ee063d4`. No Production install, live mapping/profile, token provisioning, or public feed activation is claimed.

## Public catalog

`GET /api/public/site/{public_id}/catalog` returns the current safe catalog snapshot:

```json
{
  "ok": true,
  "as_of": "ISO-8601 timestamp",
  "valid_until": "ISO-8601 timestamp",
  "items": [
    {
      "sku": "public SKU",
      "name": "catalog display name",
      "dimensions": [],
      "price": {
        "amount_kopecks": 12345,
        "currency": "RUB",
        "basis_unit": "m²",
        "updated_at": "ISO-8601 timestamp"
      }
    }
  ]
}
```

The server uses the profile's exact sellable warehouse to compute canonical available stock, including the existing reservation, confirmed-order allocation, and quality-hold rules. It serializes only variants whose exact available quantity is positive. A zero variant is omitted; when no variant for an item is positive, that item is omitted. Mixed items include only positive variants. Numeric quantity, `available`, stock/in-stock booleans, and availability/status fields are never included in the public object.

The only published price comes from the single active Sale tier explicitly selected in the profile. The site response never includes supplier cost, a non-selected tier, wholesale label/value, generic quotation price, or internal ERP/warehouse/lot identifiers. A selected-tier price exists only when there is a positive latest actual cost for the same exact item and canonical dimensions. Generic prices are neither migrated nor used as fallback.

Publication requires an enabled profile, valid freshness, exact same-company active Catalog → Offering → ERP mapping, exact SKU/base UOM/dimensions, required mapping provenance, active selected tier, and positive canonical stock. Missing/ambiguous mapping, stale stock, unknown or mismatched UOM/dimensions, missing actual cost, non-positive actual cost, or conflicting same-time latest receipt costs fail closed. Different actual costs among same-time latest receipt lines suppress the exact variant. Equal-cost duplicates remain priceable and are covered by the synthetic suite.

## Sale tiers and actual purchase cost

Finance-authorized staff (`erp.finance.manage`) maintain named Sale 1…N tiers. Each tier has a percentage markup and fixed nominal amount. The profile explicitly selects one active tier ID. Tier changes, activation, and deactivation are audited and company-scoped. The candidate currently bounds tiers to 50 and stores percentage as basis points and nominal value as RUB kopecks.

For an exact variant, the implementation calculates:

```text
round_half_up(actual_receipt_cost_kopecks × (1 + markup_percent / 100))
+ fixed_nominal_markup_kopecks
```

The actual purchase cost is attached to an individual posted receipt line/lot and requires separate `erp.purchase.cost.manage` permission. Planned purchase-order cost is retained only as a planning value and is never copied into the actual field. A non-positive actual cost may be retained internally but cannot produce a public price. The owner confirmed on 2026-11-27 that the percentage-derived amount rounds to kopecks using half-up; the fixed nominal markup is added after that rounding.

Purchase-order lines require an exact canonical variant tuple chosen from the company's item dimensions, lot history, or current confirmed mapping. The tuple is stored on the PO line and copied to the received lot. A latest receipt-line/lot tuple mismatch blocks publication. Same-time conflicting actual costs for one exact variant block that variant until the source evidence is unambiguous.

The existing `erp.stock.adjust` flow remains the only manual stock correction path. It records ledger movements; R2 adds no direct balance edit and no blanket grant. Current live company/user grants still require verification before use.

## Server-side stock validation

The separate `POST /api/public/site/{public_id}/stock-validation` endpoint is bearer-authenticated for server-to-server use and remains read-only. The input is bounded to exact SKU, canonical dimensions, requested quantity, and unit. It returns coarse per-line result codes to the authenticated site server only; the BFF must not forward those codes, stock quantities, or stock status to browser JSON/UI. It creates no CRM contact/deal, intake, consent, ERP order, reservation, allocation, or stock movement. Intake remains default-off and any future submission/reservation flow is a separate release decision.

## Profile and release gates

Enabling a profile requires selecting one existing active Sale tier along with the exact warehouse, origin, and mapped items. R2 does not create a 41-й км mapping/profile, seed prices/costs, rotate a live token, or enable a feed. Before any release, verify live Catalog/Offering/ERP SKU/UOM/dimensions and authorized company grants read-only; separately review any data writes and the exact deployment manifest. The site adapter, image build, desktop/mobile browser acceptance, stale/fresh behavior, and public feed remain separate gates.

Only the main platform developer decides and performs the platform Production deployment. Synthetic checks and manifest verification do not establish live platform/site acceptance.
