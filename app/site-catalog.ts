"use client";

import { useEffect, useState } from "react";
import type { PublicSiteCatalog, PublicSiteCatalogItem } from "../lib/site-public-api";
import { expireSnapshotState, remainingSnapshotLifetimeMs, scheduleSnapshotExpiry, snapshotRefreshAt, visibleSnapshotItems } from "../lib/site-freshness";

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
  photo?: string;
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
    "sku", "kind", "category", "title", "species", "dimensions", "lengthM", "lengthLabel", "grade", "unit", "specs",
    ...(Object.hasOwn(item, "photo") ? ["photo"] : []),
  ])
    && (item.photo === undefined || (typeof item.photo === "string"
      && /^\/api\/site\/content\/[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/u.test(item.photo)))
    && typeof item.sku === "string" && item.sku.length <= 120
    && typeof item.kind === "string" && typeof item.category === "string" && typeof item.title === "string"
    && (item.species === null || typeof item.species === "string")
    && (item.dimensions === null || typeof item.dimensions === "string")
    && (item.lengthM === null || (typeof item.lengthM === "number" && Number.isFinite(item.lengthM)))
    && (item.lengthLabel === null || typeof item.lengthLabel === "string")
    && (item.grade === null || typeof item.grade === "string")
    && (item.unit === null || typeof item.unit === "string")
    && Array.isArray(item.specs) && item.specs.length <= 30 && item.specs.every((spec) => typeof spec === "string"));
}

export function useSiteCatalog() {
  const [feed, setFeed] = useState<FeedState>(initialState);

  useEffect(() => {
    let disposed = false;
    let cancelExpiry: (() => void) | undefined;
    let refreshTimer: number | undefined;
    let inflight: AbortController | null = null;
    let currentDeadline = 0;
    let refreshAt = 0;
    let lastStartedAt = -Infinity;
    let retriedSinceSuccess = false;

    function clearRefresh() {
      if (refreshTimer !== undefined) window.clearTimeout(refreshTimer);
      refreshTimer = undefined;
    }

    function expireCurrent() {
      if (disposed || !currentDeadline || Date.now() < currentDeadline) return;
      const deadline = currentDeadline;
      currentDeadline = 0;
      setFeed((current) => {
        if (current.status !== "fresh") return current;
        const expired = expireSnapshotState(current, deadline, Date.now(), current.mode);
        return expired.status === "stale" ? { ...expired, products: [] } as FeedState : current;
      });
    }

    function armRefresh() {
      clearRefresh();
      if (!disposed && document.visibilityState !== "hidden" && navigator.onLine !== false) {
        refreshTimer = window.setTimeout(resume, Math.max(0, refreshAt - Date.now()));
      }
    }

    function resume() {
      expireCurrent();
      if (document.visibilityState === "hidden" || navigator.onLine === false) {
        clearRefresh();
        return;
      }
      if (disposed || inflight) return;
      if (Date.now() >= refreshAt) void load();
      else armRefresh();
    }

    async function load() {
      if (disposed || inflight) return;
      clearRefresh();
      lastStartedAt = Date.now();
      const controller = new AbortController();
      inflight = controller;
      const timeout = window.setTimeout(() => controller.abort(), 10_000);
      let nextRefresh = Date.now() + 15_000;
      let retrySoon = false;
      try {
        const response = await fetch("/api/site/catalog", { cache: "no-store", credentials: "same-origin", signal: controller.signal });
        const value: unknown = await response.json();
        if (!response.ok || !isRecord(value) || !exactKeys(value, ["mode", "catalog", "products"])
          || (value.mode !== "live" && value.mode !== "synthetic") || !validBrowserCatalog(value.catalog)
          || !validBrowserProducts(value.products)) {
          throw new Error("catalog_unavailable");
        }
        if (disposed) return;
        const { catalog, products } = value;
        const mode = value.mode as FeedState["mode"];
        const asOf = Date.parse(catalog.as_of ?? "");
        const validUntil = Date.parse(catalog.valid_until ?? "");
        if (catalog.freshness === "stale" || (Number.isFinite(validUntil) && remainingSnapshotLifetimeMs(validUntil, Date.now()) <= 0)) {
          cancelExpiry?.();
          currentDeadline = 0;
          setFeed({ status: "stale", mode, catalog: null, products: [] });
          retriedSinceSuccess = false;
          return;
        }
        if (!Number.isFinite(asOf) || !Number.isFinite(validUntil) || asOf > validUntil || catalog.items.some((item) => !item.sku)) {
          throw new Error("catalog_unavailable");
        }
        retriedSinceSuccess = false;
        cancelExpiry?.();
        currentDeadline = validUntil;
        setFeed({ status: "fresh", mode, catalog, products });
        cancelExpiry = scheduleSnapshotExpiry(
          validUntil,
          () => Date.now(),
          (callback, delayMs) => window.setTimeout(callback, delayMs),
          (handle) => window.clearTimeout(handle),
          expireCurrent,
        );
        nextRefresh = snapshotRefreshAt(validUntil, Date.now());
      } catch {
        if (!disposed) {
          expireCurrent();
          retrySoon = !retriedSinceSuccess;
          retriedSinceSuccess = true;
          nextRefresh = Date.now() + (retrySoon ? 2_000 : 15_000);
          if (!currentDeadline && !retrySoon) {
            setFeed((current) => current.status === "stale" ? current : { status: "error", mode: null, catalog: null, products: [] });
          }
        }
      } finally {
        window.clearTimeout(timeout);
        inflight = null;
        if (!disposed) {
          refreshAt = Math.max(nextRefresh, lastStartedAt + (retrySoon ? 2_000 : 10_000));
          armRefresh();
        }
      }
    }

    window.addEventListener("focus", resume);
    window.addEventListener("online", resume);
    document.addEventListener("visibilitychange", resume);
    resume();
    return () => {
      disposed = true;
      inflight?.abort();
      clearRefresh();
      cancelExpiry?.();
      window.removeEventListener("focus", resume);
      window.removeEventListener("online", resume);
      document.removeEventListener("visibilitychange", resume);
    };
  }, []);

  const items = visibleSnapshotItems(feed.status, feed.catalog) as PublicSiteCatalogItem[] | undefined;
  return { ...feed, items: items ?? [] };
}

