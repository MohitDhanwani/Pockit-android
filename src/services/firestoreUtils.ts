import { deleteField } from 'firebase/firestore';

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return (
    typeof value === 'object' &&
    value !== null &&
    Object.getPrototypeOf(value) === Object.prototype
  );
}

/** Recursively drops `undefined` values, which Firestore rejects inside maps/arrays. */
export function stripUndefinedDeep<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.filter((v) => v !== undefined).map((v) => stripUndefinedDeep(v)) as T;
  }
  if (isPlainObject(value)) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) {
      if (v !== undefined) out[k] = stripUndefinedDeep(v);
    }
    return out as T;
  }
  return value;
}

/**
 * Prepares a partial object for updateDoc: a top-level `undefined` means "clear this
 * field" and becomes deleteField(); nested `undefined`s are dropped. Without this,
 * updateDoc throws "Unsupported field value: undefined".
 */
export function withDeletedUndefined(data: object): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(data)) {
    out[k] = v === undefined ? deleteField() : stripUndefinedDeep(v);
  }
  return out;
}
