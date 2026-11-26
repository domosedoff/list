const PENDING_KEY = "listvennitsa-pending-intake-recovery-v1";
const LEGACY_SNAPSHOT_KEY = "listvennitsa-pending-intake-snapshot-v1";
const LEGACY_KEY = "listvennitsa-pending-intake-key-v2";
export const PENDING_RETRY_REVIEW_MS = 24 * 60 * 60 * 1000;
const KEY_PATTERN = /^[A-Za-z0-9._:-]{16,128}$/;
const NEW_KEY_PATTERN = /^[a-f0-9]{32}$/i;

export type PendingIntakeRecord = { version: 1; key: string; createdAt: number; legacy: boolean };
export type PendingIntakeState =
  | { kind: "none" }
  | { kind: "pending"; record: PendingIntakeRecord }
  | { kind: "invalid" };

type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">;

function decode(value: string): PendingIntakeRecord | null {
  try {
    const parsed: unknown = JSON.parse(value);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    const record = parsed as Record<string, unknown>;
    if (Object.keys(record).sort().join(",") !== "createdAt,key,legacy,version"
      || record.version !== 1 || typeof record.key !== "string" || !KEY_PATTERN.test(record.key)
      || typeof record.createdAt !== "number" || !Number.isSafeInteger(record.createdAt) || record.createdAt <= 0
      || typeof record.legacy !== "boolean") return null;
    return record as PendingIntakeRecord;
  } catch {
    return null;
  }
}

function removeLegacy(storage: StorageLike): void {
  storage.removeItem(LEGACY_SNAPSHOT_KEY);
  storage.removeItem(LEGACY_KEY);
  if (storage.getItem(LEGACY_SNAPSHOT_KEY) !== null || storage.getItem(LEGACY_KEY) !== null) {
    throw new Error("legacy_pending_data_not_cleared");
  }
}

export function readPendingIntake(storage: StorageLike): PendingIntakeState {
  try {
    const saved = storage.getItem(PENDING_KEY);
    if (saved !== null) {
      const record = decode(saved);
      if (!record) {
        storage.removeItem(PENDING_KEY);
        removeLegacy(storage);
        return { kind: "invalid" };
      }
      removeLegacy(storage);
      return { kind: "pending", record };
    }

    const legacySnapshot = storage.getItem(LEGACY_SNAPSHOT_KEY);
    const legacyKey = storage.getItem(LEGACY_KEY);
    if (legacySnapshot === null && legacyKey === null) return { kind: "none" };

    let recoveredKey = legacyKey && KEY_PATTERN.test(legacyKey) ? legacyKey : null;
    let createdAt = Date.now();
    if (legacySnapshot !== null) {
      try {
        const old: unknown = JSON.parse(legacySnapshot);
        if (old && typeof old === "object" && !Array.isArray(old)) {
          const snapshot = old as Record<string, unknown>;
          if (typeof snapshot.key === "string" && KEY_PATTERN.test(snapshot.key)) recoveredKey = snapshot.key;
          if (typeof snapshot.createdAt === "number" && Number.isSafeInteger(snapshot.createdAt) && snapshot.createdAt > 0) {
            createdAt = snapshot.createdAt;
          }
        }
      } catch {
        // Legacy PII is removed below even when its old snapshot cannot be parsed.
      }
    }

    if (!recoveredKey) {
      removeLegacy(storage);
      return { kind: "invalid" };
    }

    const record: PendingIntakeRecord = {
      version: 1,
      key: recoveredKey,
      createdAt,
      legacy: true,
    };
    const encoded = JSON.stringify(record);
    try {
      storage.setItem(PENDING_KEY, encoded);
      if (storage.getItem(PENDING_KEY) !== encoded) throw new Error("pending_key_not_persisted");
    } catch {
      removeLegacy(storage);
      return { kind: "invalid" };
    }
    removeLegacy(storage);
    return { kind: "pending", record };
  } catch {
    return { kind: "invalid" };
  }
}

export function savePendingIntake(
  storage: StorageLike,
  createKey: () => string,
  now: () => number = Date.now,
): PendingIntakeRecord {
  const existing = readPendingIntake(storage);
  if (existing.kind === "pending") return existing.record;
  if (existing.kind === "invalid") throw new Error("pending_key_unavailable");

  const key = createKey();
  if (!NEW_KEY_PATTERN.test(key)) throw new Error("invalid_generated_intake_key");
  const record: PendingIntakeRecord = { version: 1, key, createdAt: now(), legacy: false };
  const encoded = JSON.stringify(record);
  storage.setItem(PENDING_KEY, encoded);
  if (storage.getItem(PENDING_KEY) !== encoded) throw new Error("pending_key_not_persisted");
  return record;
}

export function clearPendingIntake(storage: StorageLike): void {
  storage.removeItem(PENDING_KEY);
  removeLegacy(storage);
  if (storage.getItem(PENDING_KEY) !== null) throw new Error("pending_key_not_cleared");
}

export function pendingRetryNeedsReview(record: Pick<PendingIntakeRecord, "createdAt">, now = Date.now()): boolean {
  return now - record.createdAt >= PENDING_RETRY_REVIEW_MS;
}
