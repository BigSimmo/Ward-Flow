// @ts-check
// Small helpers the workspace store's modules share (postgres.mjs and its workspace-*.mjs parts).
import { isDeepStrictEqual } from "node:util";

/**
 * Read-only boards can reuse validation for identical committed records and core. Role, cover and
 * openings still resolve independently for each read before any projection leaves the store.
 * @param {(payload: any) => boolean} validWorld
 */
export function createReadValidator(validWorld) {
  /** @type {WeakMap<object, { core: any, payload: any }>} */
  const validated = new WeakMap();
  return /** @param {{ cache?: object | null, core?: any, payload: any }} row */ (row) => {
    const held = row.cache && validated.get(row.cache);
    if (held && isDeepStrictEqual(held.core, row.core)) {
      row.payload = held.payload;
      return true;
    }
    if (!validWorld(row.payload)) {
      if (row.cache) validated.delete(row.cache);
      return false;
    }
    if (row.cache) validated.set(row.cache, { core: row.core, payload: row.payload });
    return true;
  };
}

/**
 * One run of `task` at a time. A call while one is out joins it and asks for one more pass, so
 * work queued during the run is not left behind (H-0289).
 * @template T
 * @param {() => Promise<T>} task
 * @returns {() => Promise<T>}
 */
export function singleFlight(task) {
  /** @type {Promise<T> | null} */
  let running = null;
  let again = false;
  return () => {
    if (running) {
      again = true;
      return running;
    }
    running = (async () => {
      let result;
      do {
        again = false;
        result = await task();
      } while (again);
      return result;
    })().finally(() => {
      running = null;
    });
    return running;
  };
}

/** `value` with object keys sorted at every depth, so equal values serialise the same. */
export function canonical(value) {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === "object")
    return Object.fromEntries(
      Object.keys(value)
        .sort()
        .map((key) => [key, canonical(value[key])]),
    );
  return value;
}

/** Minutes from `at` to a stored time, so a screen can place it on its own clock. */
export const minutesFrom = (value, at) =>
  value ? Math.round((new Date(value).getTime() - at.getTime()) / 60_000) : null;

/**
 * A copy of `value` with object keys in PostgreSQL's jsonb order (shorter keys first, then by
 * bytes), so a record kept from a save reads back exactly as the database would send it.
 */
export function jsonbOrdered(value) {
  if (Array.isArray(value)) return value.map(jsonbOrdered);
  if (!value || typeof value !== "object") return value;
  const keys = Object.keys(value).map((key) => ({ key, bytes: Buffer.from(key, "utf8") }));
  keys.sort((a, b) => a.bytes.length - b.bytes.length || Buffer.compare(a.bytes, b.bytes));
  return Object.fromEntries(keys.map(({ key }) => [key, jsonbOrdered(value[key])]));
}

/**
 * A ward's wall TV (D-772): role "ward" held for a "tv" place. It reads its own ward's TV board and
 * nothing else, so everything that acts on a nurse in charge's role leaves it out by this.
 * @param {{ scope?: { kind?: string } } | null | undefined} access
 */
export const isWardTv = (access) => access?.scope?.kind === "tv";

/**
 * A ward or bed manager desk also reads the referrals it sent. A ward TV sends none, so it reads none.
 * @param {{ role?: string, scope?: { kind?: string } } | null | undefined} access
 */
export const isSenderDesk = (access) =>
  !isWardTv(access) && (access?.role === "ward" || access?.role === "bed_manager");
