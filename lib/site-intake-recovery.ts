const STORAGE_KEY = "listvennitsa-pending-intake-v1";
type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;
export type PendingIntake = { key: string; createdAt: number };
const keyPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu;
export function readPending(store: Store): PendingIntake | null {
  try {
    const raw = store.getItem(STORAGE_KEY);
    if (!raw || raw.length > 160) return null;
    const value = JSON.parse(raw);
    if (!value || Object.keys(value).length !== 2 || !keyPattern.test(value.key)
      || !Number.isSafeInteger(value.createdAt) || value.createdAt <= 0) return null;
    return { key: value.key, createdAt: value.createdAt };
  } catch { return null; }
}
export function savePending(store: Store, pending: PendingIntake): boolean {
  if (!keyPattern.test(pending.key) || !Number.isSafeInteger(pending.createdAt)) return false;
  try { store.setItem(STORAGE_KEY, JSON.stringify({ key: pending.key, createdAt: pending.createdAt })); return true; }
  catch { return false; }
}
export function clearPending(store: Store) { try { store.removeItem(STORAGE_KEY); } catch {} }
export async function recoverIntake(key: string, fetcher: typeof fetch = fetch):
  Promise<{kind:"received";receipt:string}|{kind:"not_found"}|{kind:"unavailable"}> {
  if (!keyPattern.test(key)) return {kind:"unavailable"};
  try {
    const r = await fetcher("/api/site/intake/receipt", { method:"POST", credentials:"same-origin", cache:"no-store",
      headers: { "content-type":"application/json", "idempotency-key":key }, body:"{}", signal:AbortSignal.timeout(12000) });
    const data = await r.json();
    if (r.ok && typeof data.receipt === "string" && /^[A-Za-z0-9_-]{24}$/u.test(data.receipt))
      return {kind:"received", receipt:data.receipt};
    if (r.status === 404 && data.error === "receipt_not_found") return {kind:"not_found"};
  } catch {}
  return {kind:"unavailable"};
}

/** Retry only after checking the committed receipt. The caller retains the same key. */
export async function sendIntake(key: string, body: string, retry: boolean, fetcher: typeof fetch = fetch):
  Promise<{kind:"received";receipt:string}|{kind:"conflict"}|{kind:"unavailable"}> {
  if (!keyPattern.test(key)) return {kind:"unavailable"};
  if (retry) {
    const recovered = await recoverIntake(key, fetcher);
    if (recovered.kind === "received") return recovered;
    if (recovered.kind !== "not_found") return {kind:"unavailable"};
  }
  try {
    const response = await fetcher("/api/site/intake", { method:"POST", body, credentials:"same-origin", cache:"no-store",
      headers: { "content-type":"application/json", "idempotency-key":key }, signal:AbortSignal.timeout(12000) });
    const data = await response.json();
    if (response.ok && typeof data.receipt === "string" && /^[A-Za-z0-9_-]{24}$/u.test(data.receipt))
      return {kind:"received",receipt:data.receipt};
    if (response.status === 409 && data.error === "idempotency_conflict") return {kind:"conflict"};
  } catch {}
  return {kind:"unavailable"};
}
