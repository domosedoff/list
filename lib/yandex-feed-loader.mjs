/**
 * Coalesce requests and reuse a successful feed only while its source is fresh.
 * @typedef {{ xml: string, validUntil: number }} FeedSnapshot
 * @param {{ now?: () => number, retryDelayMs?: number }} [options]
 */
export function createYandexFeedLoader({ now = Date.now, retryDelayMs = 3000 } = {}) {
  /** @type {Promise<FeedSnapshot | null> | null} */
  let pending = null;
  /** @type {FeedSnapshot | null} */
  let cached = null;
  let retryAfter = 0;

  /** @param {() => Promise<FeedSnapshot | null>} load */
  return async function getFeed(load) {
    const time = now();
    if (cached && time < cached.validUntil) return cached;
    cached = null;
    if (pending) return pending;
    if (time < retryAfter) return null;

    pending = Promise.resolve().then(load).catch(() => null).then((snapshot) => {
      const completed = now();
      if (!snapshot || !Number.isFinite(snapshot.validUntil) || snapshot.validUntil <= completed) {
        retryAfter = completed + retryDelayMs;
        return null;
      }
      retryAfter = 0;
      cached = { ...snapshot, validUntil: Math.min(snapshot.validUntil, completed + retryDelayMs) };
      return cached;
    }).finally(() => { pending = null; });
    return pending;
  };
}
