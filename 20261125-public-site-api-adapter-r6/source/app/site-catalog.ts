"use client";

import { useEffect, useState } from "react";
import type { PublicSiteCatalog, PublicSiteCatalogItem } from "../lib/site-public-api";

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
    let timer: number | undefined;
    let markExpired: (() => void) | undefined;

    async function load() {
      setFeed(initialState);
      const startedAt = Date.now();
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

        const ttl = validUntil - asOf;
        const remaining = ttl - (Date.now() - startedAt);
        if (remaining <= 0) {
          if (!disposed) setFeed({ status: "stale", mode: value.mode as FeedMode, catalog: null, consentVersion });
          return;
        }

        const mode = value.mode as FeedMode;
        const expiresAt = Date.now() + remaining;
        markExpired = () => {
          if (!disposed && Date.now() >= expiresAt) setFeed({ status: "stale", mode, catalog: null, consentVersion });
        };
        if (!disposed) {
          setFeed({ status: "fresh", mode, catalog, consentVersion });
          timer = window.setTimeout(markExpired, remaining);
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
      if (timer !== undefined) window.clearTimeout(timer);
      if (markExpired) {
        window.removeEventListener("focus", markExpired);
        document.removeEventListener("visibilitychange", markExpired);
      }
    };
  }, []);

  const items = feed.status === "fresh" ? feed.catalog?.items as PublicSiteCatalogItem[] | undefined : undefined;
  const itemsBySku = new Map((items ?? []).map((item) => [item.sku, item]));
  return { ...feed, itemsBySku };
}
