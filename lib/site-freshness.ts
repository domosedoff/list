export function remainingSnapshotLifetimeMs(validUntilMs: number, nowMs: number): number {
  return validUntilMs - nowMs;
}

export function formatSnapshotAsOf(value: string | null | undefined): string | null {
  if (!value) return null;
  const timestamp = Date.parse(value);
  if (!Number.isFinite(timestamp)) return null;
  return new Intl.DateTimeFormat("ru-RU", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
    timeZone: "Europe/Moscow",
  }).format(timestamp);
}

export function visibleSnapshotItems<T>(status: string, catalog: { items: T[] } | null): T[] | undefined {
  return status === "fresh" ? catalog?.items : undefined;
}

export type SnapshotFeedState<T> = {
  status: string;
  mode: string | null;
  catalog: { items: T[] } | null;
};

export function expireSnapshotState<TFeed extends SnapshotFeedState<unknown>>(
  feed: TFeed,
  validUntilMs: number,
  nowMs: number,
  mode: TFeed["mode"],
): TFeed | (Omit<TFeed, "status" | "mode" | "catalog"> & {
  status: "stale";
  mode: TFeed["mode"];
  catalog: null;
}) {
  if (nowMs < validUntilMs) return feed;
  return { ...feed, status: "stale", mode, catalog: null } as Omit<TFeed, "status" | "mode" | "catalog"> & {
    status: "stale";
    mode: TFeed["mode"];
    catalog: null;
  };
}

export function scheduleSnapshotExpiry(
  validUntilMs: number,
  now: () => number,
  schedule: (callback: () => void, delayMs: number) => number,
  cancel: (handle: number) => void,
  onExpire: () => void,
): () => void {
  let handle: number | undefined;
  let stopped = false;

  const check = () => {
    if (stopped) return;
    const remaining = remainingSnapshotLifetimeMs(validUntilMs, now());
    if (remaining <= 0) {
      onExpire();
      return;
    }
    handle = schedule(check, remaining);
  };

  handle = schedule(check, Math.max(0, remainingSnapshotLifetimeMs(validUntilMs, now())));
  return () => {
    stopped = true;
    if (handle !== undefined) cancel(handle);
  };
}

/** Refresh a few seconds before expiry; refresh long-lived feeds at least once a minute while visible. */
export function snapshotRefreshAt(validUntil: number, now: number): number {
  return Math.max(now + 1_000, Math.min(validUntil - 15_000, now + 60_000));
}

