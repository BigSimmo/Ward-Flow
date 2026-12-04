import type { SharedSnapshot } from "./ward-shared-client-types";

export const WORKSPACE_BASIS = /^[a-f0-9]{32}\.[a-f0-9]{64}$/;

function object(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function recordId(value: unknown) {
  return object(value) && typeof value.id === "string" ? value.id : null;
}

function applyRecords(held: unknown, patch: unknown): unknown[] | null {
  if (!Array.isArray(held) || !object(patch) || !Array.isArray(patch.removed) || !Array.isArray(patch.upsert))
    return null;
  const rows = new Map(held.map((value) => [recordId(value), value]));
  if (rows.has(null) || rows.size !== held.length) return null;
  for (const id of patch.removed) if (typeof id !== "string" || !rows.delete(id)) return null;

  const indexed = new Map<number, unknown>();
  const ids = new Set(patch.removed);
  for (const pair of patch.upsert) {
    if (!Array.isArray(pair) || pair.length !== 2) return null;
    const [index, value] = pair;
    const id = recordId(value);
    if (id === null || ids.has(id) || !Number.isSafeInteger(index) || index < 0 || indexed.has(index)) return null;
    ids.add(id);
    rows.delete(id);
    indexed.set(index, value);
  }

  const kept = rows.values();
  const result = Array.from({ length: rows.size + indexed.size }, (_, index) =>
    indexed.has(index) ? indexed.get(index) : kept.next().value,
  );
  return result.includes(undefined) || !kept.next().done ? null : result;
}

function applyFields(held: Record<string, unknown>, patch: unknown) {
  if (!object(patch) || !object(patch.set) || !object(patch.records) || !Array.isArray(patch.unset)) return null;
  const keys = [...Object.keys(patch.set), ...Object.keys(patch.records), ...patch.unset];
  if (
    new Set(keys).size !== keys.length ||
    keys.some((key) => typeof key !== "string" || ["__proto__", "constructor", "prototype"].includes(key))
  )
    return null;
  const next = { ...held, ...patch.set };
  for (const key of patch.unset) {
    if (!Object.hasOwn(held, key)) return null;
    delete next[key];
  }
  for (const [key, records] of Object.entries(patch.records)) {
    const replaced = applyRecords(held[key], records);
    if (!replaced) return null;
    next[key] = replaced;
  }
  return next;
}

/** Fold only on the exact access context and revision that supplied the raw (unaugmented) board. */
export function restoreWorkspaceDelta(
  raw: SharedSnapshot["payload"],
  current: SharedSnapshot,
  metadata: unknown,
  delta: unknown,
): SharedSnapshot | null {
  if (
    !object(metadata) ||
    metadata.dataMode !== "prototype" ||
    metadata.accessContext !== current.accessContext ||
    !Number.isSafeInteger(metadata.revision) ||
    Number(metadata.revision) <= current.revision ||
    !object(delta) ||
    delta.from !== current.revision
  )
    return null;
  const { state, ...world } = raw;
  const nextWorld = applyFields(world, delta.world);
  const nextState = applyFields(state, delta.state);
  if (!nextWorld || !nextState || nextState.worldGeneration !== state.worldGeneration) return null;
  // The resulting snapshot goes through the same shape, authority and clock checks as a whole read.
  return { ...metadata, payload: { ...nextWorld, state: nextState } } as SharedSnapshot;
}
