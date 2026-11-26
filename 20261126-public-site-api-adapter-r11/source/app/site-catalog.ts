"use client";

import { useEffect, useState } from "react";
import type { PublicSiteCatalog, PublicSiteCatalogItem } from "../lib/site-public-api";
import { expireSnapshotState, remainingSnapshotLifetimeMs, scheduleSnapshotExpiry, visibleSnapshotItems } from "../lib/site-freshness";

type FeedMode = "live" | "synthetic";
type FeedState = {
  status: "loading" | "fresh" | "stale" | "error";
  mode: FeedMode | null;
  catalog: PublicSiteCatalog | null;
  consentVersion: string | null;
};

const initialState: FeedState = { status: "loading", mode: null, catalog: null, consentVersion: null };

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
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
        if (!response.ok || !isRecord(value) || !isRecord(value.catalog)
          || (value.mode !== "live" && value.mode !== "synthetic")
          || (value.consent_version !== null && typeof value.consent_version !== "string")) {
          throw new Error("catalog_unavailable");
        }

        const consentVersion = typeof value.consent_version === "string" ? value.consent_version : null;
        const catalog = value.catalog as unknown as PublicSiteCatalog;
        if (catalog.freshness === "stale") {
          if (!disposed) setFeed({ status: "stale", mode: value.mode as FeedMode, catalog: null, consentVersion });
          return;
        }
        const asOf = Date.parse(String(catalog.as_of || ""));
        const validUntil = Date.parse(String(catalog.valid_until || ""));
        if (catalog.freshness !== "fresh" || !Number.isFinite(asOf) || !Number.isFinite(validUntil)
          || !Array.isArray(catalog.items) || catalog.items.some((item) => !isRecord(item) || typeof item.sku !== "string")) {
          throw new Error("catalog_unavailable");
        }

        const expiresAt = validUntil;
        const remaining = remainingSnapshotLifetimeMs(expiresAt, Date.now());
        if (remaining <= 0) {
          if (!disposed) setFeed({ status: "stale", mode: value.mode as FeedMode, catalog: null, consentVersion });
          return;
        }

        const mode = value.mode as FeedMode;
        markExpired = () => {
          if (!disposed) setFeed((current) => expireSnapshotState(current, expiresAt, Date.now(), mode, consentVersion));
        };
        if (!disposed) {
          setFeed({ status: "fresh", mode, catalog, consentVersion });
          cancelExpiry = scheduleSnapshotExpiry(
            expiresAt,
            () => Date.now(),
            (callback, delayMs) => window.setTimeout(callback, delayMs),
            (handle) => window.clearTimeout(handle),
            markExpired,
          );
          window.addEventListener("focus", markExpired);
          document.addEventListener("visibilitychange", markExpired);
        }
      } catch {
        if (!disposed) setFeed({ status: "error", mode: null, catalog: null, consentVersion: null });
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
  const itemsBySku = new Map((items ?? []).map((item) => [item.sku, item]));
  return { ...feed, itemsBySku };
}
