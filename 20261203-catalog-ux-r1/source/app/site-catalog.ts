"use client";

import { useEffect, useState } from "react";
import type { PublicSiteCatalog, PublicSiteCatalogItem } from "../lib/site-public-api";
import { expireSnapshotState, remainingSnapshotLifetimeMs, scheduleSnapshotExpiry, visibleSnapshotItems } from "../lib/site-freshness";

export type SiteCatalogProduct = {
  sku: string;
  kind: string;
  category: string;
  title: string;
  species: string | null;
  dimensions: string | null;
  lengthM: number | null;
  lengthLabel: string | null;
  grade: string | null;
  unit: string | null;
  specs: string[];
  image: string;
};

type FeedState = {
  status: "loading" | "fresh" | "stale" | "error";
  mode: "live" | "synthetic" | null;
  catalog: PublicSiteCatalog | null;
  products: SiteCatalogProduct[];
};

const initialState: FeedState = { status: "loading", mode: null, catalog: null, products: [] };

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function exactKeys(value: Record<string, unknown>, keys: string[]): boolean {
  const actual = Object.keys(value);
  return actual.length === keys.length && keys.every((key) => Object.hasOwn(value, key));
}

function validBrowserCatalog(value: unknown): value is PublicSiteCatalog {
  if (!isRecord(value) || !exactKeys(value, ["freshness", "as_of", "valid_until", "items"])
    || (value.freshness !== "fresh" && value.freshness !== "stale")
    || (value.as_of !== null && typeof value.as_of !== "string")
    || (value.valid_until !== null && typeof value.valid_until !== "string")
    || !Array.isArray(value.items) || value.items.length > 1000) return false;
  if (value.freshness === "stale") return value.items.length === 0;
  return value.items.every((item) => {
    if (!isRecord(item) || !exactKeys(item, ["sku", "name", "dimensions", "price"])
      || typeof item.sku !== "string" || typeof item.name !== "string" || !Array.isArray(item.dimensions)
      || !isRecord(item.price) || !exactKeys(item.price, ["amount_kopecks", "currency", "basis_unit", "updated_at"])
      || !Number.isSafeInteger(item.price.amount_kopecks) || (item.price.amount_kopecks as number) <= 0
      || item.price.currency !== "RUB" || typeof item.price.basis_unit !== "string" || typeof item.price.updated_at !== "string") return false;
    return item.dimensions.every((dimension) => isRecord(dimension) && exactKeys(dimension, ["key", "value", "unit"])
      && typeof dimension.key === "string" && typeof dimension.value === "string" && typeof dimension.unit === "string");
  });
}

function validBrowserProducts(value: unknown): value is SiteCatalogProduct[] {
  if (!Array.isArray(value) || value.length > 1000) return false;
  return value.every((item) => isRecord(item) && exactKeys(item, [
    "sku", "kind", "category", "title", "species", "dimensions", "lengthM", "lengthLabel", "grade", "unit", "specs", "image",
  ])
    && typeof item.sku === "string" && item.sku.length <= 120
    && typeof item.kind === "string" && typeof item.category === "string" && typeof item.title === "string"
    && (item.species === null || typeof item.species === "string")
    && (item.dimensions === null || typeof item.dimensions === "string")
    && (item.lengthM === null || (typeof item.lengthM === "number" && Number.isFinite(item.lengthM)))
    && (item.lengthLabel === null || typeof item.lengthLabel === "string")
    && (item.grade === null || typeof item.grade === "string")
    && (item.unit === null || typeof item.unit === "string")
    && Array.isArray(item.specs) && item.specs.length <= 30 && item.specs.every((spec) => typeof spec === "string")
    && typeof item.image === "string" && item.image.startsWith("/images/"));
}

export function useSiteCatalog() {
  const [feed, setFeed] = useState<FeedState>(initialState);

  useEffect(() => {
    let disposed = false;
    let cancelExpiry: (() => void) | undefined;
    let markExpired: (() => void) | undefined;

    async function load() {
      setFeed(initialState);
      try {
        const response = await fetch("/api/site/catalog", { cache: "no-store", credentials: "same-origin" });
        const value: unknown = await response.json();
        if (!response.ok || !isRecord(value) || !exactKeys(value, ["mode", "catalog", "products"])
          || (value.mode !== "live" && value.mode !== "synthetic") || !validBrowserCatalog(value.catalog)
          || !validBrowserProducts(value.products)) {
          throw new Error("catalog_unavailable");
        }
        const catalog = value.catalog;
        const mode = value.mode as FeedState["mode"];
        const products = value.products;
        if (catalog.freshness === "stale") {
          if (!disposed) setFeed({ status: "stale", mode, catalog: null, products: [] });
          return;
        }
        const asOf = Date.parse(catalog.as_of ?? "");
        const validUntil = Date.parse(catalog.valid_until ?? "");
        if (!Number.isFinite(asOf) || !Number.isFinite(validUntil) || catalog.items.some((item) => !item.sku)) {
          throw new Error("catalog_unavailable");
        }
        const remaining = remainingSnapshotLifetimeMs(validUntil, Date.now());
        if (remaining <= 0) {
          if (!disposed) setFeed({ status: "stale", mode, catalog: null, products: [] });
          return;
        }
        markExpired = () => {
          if (!disposed) setFeed((current) => {
            const expired = expireSnapshotState(current, validUntil, Date.now(), mode);
            return expired.status === "stale" ? { ...expired, products: [] } as FeedState : current;
          });
        };
        if (!disposed) {
          setFeed({ status: "fresh", mode, catalog, products });
          cancelExpiry = scheduleSnapshotExpiry(
            validUntil,
            () => Date.now(),
            (callback, delayMs) => window.setTimeout(callback, delayMs),
            (handle) => window.clearTimeout(handle),
            markExpired,
          );
          window.addEventListener("focus", markExpired);
          document.addEventListener("visibilitychange", markExpired);
        }
      } catch {
        if (!disposed) setFeed({ status: "error", mode: null, catalog: null, products: [] });
      }
    }

    void load();
    return () => {
      disposed = true;
      cancelExpiry?.();
      if (markExpired) {
        window.removeEventListener("focus", markExpired);
        document.removeEventListener("visibilitychange", markExpired);
      }
    };
  }, []);

  const items = visibleSnapshotItems(feed.status, feed.catalog) as PublicSiteCatalogItem[] | undefined;
  return { ...feed, items: items ?? [] };
}
