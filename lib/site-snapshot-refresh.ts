export const SNAPSHOT_RETRY_DELAY_MS = 30_000;

type RefreshDependencies = {
  now: () => number;
  schedule: (callback: () => void, delayMs: number) => number;
  cancel: (handle: number) => void;
  load: () => Promise<number | null>;
  onExpire: () => void;
  onError: () => void;
};

// A fresh snapshot is visible only until its absolute expiry. A stale or failed
// response is retried at a bounded rate without retaining the previous values.
export function createSnapshotRefreshController(deps: RefreshDependencies) {
  let started = false;
  let stopped = false;
  let inFlight = false;
  let expiresAt: number | null = null;
  let timer: number | undefined;

  function clearTimer() {
    if (timer !== undefined) deps.cancel(timer);
    timer = undefined;
  }

  function schedule(delayMs: number) {
    clearTimer();
    timer = deps.schedule(() => {
      timer = undefined;
      if (expiresAt === null) void refresh();
      else checkExpiry();
    }, Math.max(1, delayMs));
  }

  async function refresh() {
    if (stopped || inFlight) return;
    inFlight = true;
    try {
      const validUntil = await deps.load();
      if (stopped) return;
      if (validUntil === null) {
        expiresAt = null;
        schedule(SNAPSHOT_RETRY_DELAY_MS);
      } else if (!Number.isFinite(validUntil) || validUntil <= deps.now()) {
        expiresAt = null;
        deps.onExpire();
        schedule(SNAPSHOT_RETRY_DELAY_MS);
      } else {
        expiresAt = validUntil;
        schedule(validUntil - deps.now());
      }
    } catch {
      if (!stopped) {
        expiresAt = null;
        deps.onError();
        schedule(SNAPSHOT_RETRY_DELAY_MS);
      }
    } finally {
      inFlight = false;
    }
  }

  function checkExpiry() {
    if (stopped || !started || expiresAt === null) return;
    const remaining = expiresAt - deps.now();
    if (remaining > 0) {
      schedule(remaining);
      return;
    }
    expiresAt = null;
    clearTimer();
    deps.onExpire();
    void refresh();
  }

  return {
    start() {
      if (started || stopped) return;
      started = true;
      void refresh();
    },
    checkExpiry,
    stop() {
      stopped = true;
      clearTimer();
    },
  };
}
