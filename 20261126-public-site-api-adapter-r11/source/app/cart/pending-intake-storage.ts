import type { CartLine } from "../catalog/cart-storage";
import type { PublicSiteIntakeDraft } from "../../lib/site-public-api";

const SNAPSHOT_KEY = "listvennitsa-pending-intake-snapshot-v1";
const LEGACY_KEY = "listvennitsa-pending-intake-key-v2";
const MAX_SNAPSHOT_CHARS = 32_768;
const MAX_BODY_CHARS = 12_000;
export const PENDING_RETRY_REVIEW_MS = 24 * 60 * 60 * 1000;
const KEY_PATTERN = /^[A-Za-z0-9._:-]{16,128}$/;

export type PendingIntakeRecord = {
  version: 1;
  key: string;
  body: string;
  cart: CartLine[];
  createdAt: number;
  draft: PublicSiteIntakeDraft;
};

export type PendingIntakeState =
  | { kind: "none" }
  | { kind: "pending"; record: PendingIntakeRecord }
  | { kind: "legacy" }
  | { kind: "invalid" };

type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">;

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function isPendingCartLine(value: unknown): value is CartLine {
  if (!isRecord(value)) return false;
  return typeof value.id === "string" && typeof value.sku === "string"
    && typeof value.title === "string" && typeof value.dimensions === "string"
    && typeof value.length === "string"
    && (value.lengthM === undefined || value.lengthM === null || (typeof value.lengthM === "number" && Number.isFinite(value.lengthM) && value.lengthM > 0))
    && typeof value.grade === "string" && typeof value.quantity === "number" && Number.isFinite(value.quantity)
    && typeof value.unit === "string" && (value.boards === null || typeof value.boards === "number")
    && typeof value.roundedQuantity === "number" && Number.isFinite(value.roundedQuantity)
    && Array.isArray(value.finishes) && value.finishes.every((finish) => typeof finish === "string")
    && typeof value.color === "string";
}

function validQuantity(value: unknown): boolean {
  const text = typeof value === "number" && Number.isFinite(value) ? String(value)
    : typeof value === "string" ? value : "";
  return /^\d+(?:\.\d{1,9})?$/.test(text) && Number(text) > 0;
}

function isDraft(value: unknown): value is PublicSiteIntakeDraft {
  if (!isRecord(value) || (value.purpose !== "product_request" && value.purpose !== "contact_request")
    || !isRecord(value.contact) || typeof value.contact.name !== "string" || value.contact.name.length > 120
    || (value.contact.phone !== undefined && (typeof value.contact.phone !== "string" || value.contact.phone.length > 40))
    || (value.contact.email !== undefined && (typeof value.contact.email !== "string" || value.contact.email.length > 254))
    || !isRecord(value.consent) || value.consent.accepted !== true
    || typeof value.consent.version !== "string" || value.consent.version.length < 1 || value.consent.version.length > 80
    || (value.message !== undefined && (typeof value.message !== "string" || value.message.length > 2000))
    || !Array.isArray(value.items) || value.items.length > 20) return false;

  return value.items.every((item) => isRecord(item)
    && typeof item.sku === "string" && item.sku.length > 0 && item.sku.length <= 80
    && (item.grade === null || (typeof item.grade === "string" && item.grade.length <= 80))
    && isRecord(item.quantity_input)
    && (item.quantity_input.mode === "base_unit" || item.quantity_input.mode === "manager_verification")
    && validQuantity(item.quantity_input.quantity)
    && typeof item.quantity_input.unit === "string" && item.quantity_input.unit.length > 0 && item.quantity_input.unit.length <= 40
    && Array.isArray(item.finishes) && item.finishes.length <= 8
    && item.finishes.every((finish) => typeof finish === "string" && finish.length <= 80)
    && typeof item.color === "string" && item.color.length <= 80);
}

function decodeSnapshot(value: string): PendingIntakeRecord | null {
  if (value.length > MAX_SNAPSHOT_CHARS) return null;
  try {
    const raw: unknown = JSON.parse(value);
    if (!isRecord(raw) || raw.version !== 1 || typeof raw.key !== "string" || !KEY_PATTERN.test(raw.key)
      || typeof raw.body !== "string" || raw.body.length > MAX_BODY_CHARS
      || typeof raw.createdAt !== "number" || !Number.isSafeInteger(raw.createdAt) || raw.createdAt <= 0
      || !Array.isArray(raw.cart) || raw.cart.length < 1 || raw.cart.length > 20 || !raw.cart.every(isPendingCartLine)) return null;
    const draft: unknown = JSON.parse(raw.body);
    if (!isDraft(draft) || draft.items.length < 1 || draft.purpose !== "product_request") return null;
    return { version: 1, key: raw.key, body: raw.body, cart: raw.cart, createdAt: raw.createdAt, draft };
  } catch {
    return null;
  }
}

export function readPendingIntake(storage: StorageLike): PendingIntakeState {
  try {
    const saved = storage.getItem(SNAPSHOT_KEY);
    if (saved !== null) {
      const record = decodeSnapshot(saved);
      return record ? { kind: "pending", record } : { kind: "invalid" };
    }
    return storage.getItem(LEGACY_KEY) !== null ? { kind: "legacy" } : { kind: "none" };
  } catch {
    return { kind: "invalid" };
  }
}

export function savePendingIntake(
  storage: StorageLike,
  draft: PublicSiteIntakeDraft,
  cart: CartLine[],
  createKey: () => string,
  now: () => number = Date.now,
): PendingIntakeRecord {
  const existing = readPendingIntake(storage);
  if (existing.kind === "pending") return existing.record;
  if (existing.kind === "legacy") throw new Error("legacy_pending_without_snapshot");
  if (existing.kind === "invalid") throw new Error("pending_snapshot_unavailable");
  if (!isDraft(draft) || draft.purpose !== "product_request" || draft.items.length < 1
    || cart.length < 1 || cart.length > 20 || !cart.every(isPendingCartLine)) throw new Error("invalid_pending_snapshot");
  const key = createKey();
  if (!KEY_PATTERN.test(key)) throw new Error("invalid_generated_intake_key");
  const body = JSON.stringify(draft);
  if (body.length > MAX_BODY_CHARS) throw new Error("pending_snapshot_too_large");
  const record: PendingIntakeRecord = { version: 1, key, body, cart, createdAt: now(), draft };
  const encoded = JSON.stringify(record);
  if (encoded.length > MAX_SNAPSHOT_CHARS) throw new Error("pending_snapshot_too_large");
  storage.setItem(SNAPSHOT_KEY, encoded);
  if (storage.getItem(SNAPSHOT_KEY) !== encoded) throw new Error("pending_snapshot_not_persisted");
  return record;
}

export function clearPendingIntake(storage: StorageLike): void {
  storage.removeItem(SNAPSHOT_KEY);
  storage.removeItem(LEGACY_KEY);
  if (storage.getItem(SNAPSHOT_KEY) !== null || storage.getItem(LEGACY_KEY) !== null) {
    throw new Error("pending_snapshot_not_cleared");
  }
}

export function pendingRetryNeedsReview(record: Pick<PendingIntakeRecord, "createdAt">, now = Date.now()): boolean {
  return now - record.createdAt >= PENDING_RETRY_REVIEW_MS;
}
