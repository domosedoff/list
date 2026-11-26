export function remainingSnapshotLifetimeMs(validUntilMs: number, nowMs: number): number {
  return validUntilMs - nowMs;
}

export function visibleSnapshotItems<T>(status: string, catalog: { items: T[] } | null): T[] | undefined {
  return status === "fresh" ? catalog?.items : undefined;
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
