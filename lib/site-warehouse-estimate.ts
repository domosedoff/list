export function warehouseEstimateEnabled() {
  return process.env.LIST_SITE_WAREHOUSE_ESTIMATE_ENABLED === "true" &&
    /^[A-Za-z0-9_-]{32,128}$/u.test(process.env.LIST_SITE_WAREHOUSE_ESTIMATE_TOKEN ?? "");
}
