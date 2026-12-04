// @ts-check
import { createHmac, randomBytes } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { replySegments, segmentLength } from "./reply-cache.mjs";

const MAX_BASES = 24;
const MAX_BASE_BYTES = 48 * 1024 * 1024;
const MAX_REVISION_GAP = 32;
const MAX_DELTA_BYTES = 128 * 1024;
const CURSOR = /^([a-f0-9]{32})\.([a-f0-9]{64})$/;

/** @param {any} value */
const idList = (value) =>
  Array.isArray(value) && value.every((item) => item && typeof item.id === "string")
    ? new Map(value.map((item) => [item.id, item]))
    : null;

/** @param {any} before @param {any} after */
function fieldChanges(before, after) {
  /** @type {Record<string, unknown>} */
  const set = Object.create(null);
  const unset = Object.keys(before).filter((key) => !Object.hasOwn(after, key));
  /** @type {Record<string, { removed: string[], upsert: [number, unknown][] }>} */
  const records = Object.create(null);
  for (const [key, value] of Object.entries(after)) {
    const held = before[key];
    if (held === value) continue;
    const previous = idList(held);
    const latest = idList(value);
    if (previous && latest && previous.size === held.length && latest.size === /** @type {any[]} */ (value).length) {
      const removed = [...previous.keys()].filter((id) => !latest.has(id));
      const sameOrder = isDeepStrictEqual(
        [...previous.keys()].filter((id) => latest.has(id)),
        [...latest.keys()].filter((id) => previous.has(id)),
      );
      if (sameOrder) {
        /** @type {[number, unknown][]} */
        const upsert = [];
        let index = 0;
        for (const [id, row] of latest) {
          if (!isDeepStrictEqual(previous.get(id), row)) upsert.push([index, row]);
          index++;
        }
        if (removed.length || upsert.length) records[key] = { removed, upsert };
        continue;
      }
    }
    if (!isDeepStrictEqual(held, value)) set[key] = value;
  }
  return { set, unset, records };
}

/**
 * The store has already resolved the current scope under its normal access checks. Compare that
 * projection to the exact earlier projection, because a record can move out of scope or disappear
 * even if its own database row does not change. The cursor is a cache key, never an access grant.
 * Both older clients and a server restart take the existing full-read path.
 */
export function createWorkspaceDelta() {
  const secret = randomBytes(32);
  /** @type {WeakMap<object, string>} */
  const ids = new WeakMap();
  /** @type {Map<string, { payload: any, bytes: number }>} */
  const bases = new Map();
  const pairs = new WeakMap();
  let bytesHeld = 0;
  /** @param {string} id @param {string} scope @param {number} revision */
  const sign = (id, scope, revision) =>
    createHmac("sha256", secret)
      .update(JSON.stringify([id, scope, revision]))
      .digest("hex");

  return /** @param {any} snapshot @param {string} scope @param {number} since @param {string | null} cursor */ (
    snapshot,
    scope,
    since,
    cursor,
  ) => {
    if (snapshot.kind || typeof snapshot.accessContext !== "string" || !snapshot.payload?.state) return { snapshot };
    const binding = JSON.stringify([scope, snapshot.accessContext]);
    const current = snapshot.payload;
    let id = ids.get(current);
    if (!id) {
      id = randomBytes(16).toString("hex");
      ids.set(current, id);
    }
    const from = cursor && CURSOR.exec(cursor);
    const earlier =
      from &&
      since < snapshot.revision &&
      snapshot.revision - since <= MAX_REVISION_GAP &&
      sign(from[1], binding, since) === from[2] &&
      bases.get(from[1]);
    const basis = `${id}.${sign(id, binding, snapshot.revision)}`;
    const previous = earlier && earlier.payload;
    let patch = null;
    if (previous && previous.state.worldGeneration === current.state.worldGeneration) {
      let byBase = pairs.get(current);
      if (!byBase) {
        byBase = new WeakMap();
        pairs.set(current, byBase);
      }
      if (!byBase.has(previous)) {
        const { state: beforeState, ...beforePayload } = previous;
        const { state: afterState, ...afterPayload } = current;
        const changes = {
          world: fieldChanges(beforePayload, afterPayload),
          state: fieldChanges(beforeState, afterState),
        };
        const bytes = Buffer.byteLength(JSON.stringify(changes));
        byBase.set(previous, bytes <= MAX_DELTA_BYTES ? { changes, bytes } : null);
      }
      patch = byBase.get(previous);
    }
    // Keep at most 24 projections and a 48 MiB upper estimate of their JSON size. Measure whole
    // reads from the existing reply-part buffer; a delta can increase a prior size by at most its
    // own size, so a changed poll need not stringify the full payload just to weigh the cache.
    const held = bases.get(id);
    if (held) bases.delete(id);
    else {
      const segments = patch ? null : replySegments({ payload: current });
      const bytes =
        patch && earlier
          ? earlier.bytes + patch.bytes
          : segments
            ? segmentLength(segments)
            : Buffer.byteLength(JSON.stringify(current));
      bytesHeld += bytes;
      bases.set(id, { payload: current, bytes });
    }
    if (held) bases.set(id, held);
    while (bases.size > MAX_BASES || bytesHeld > MAX_BASE_BYTES) {
      const oldest = /** @type {string} */ (bases.keys().next().value);
      bytesHeld -= /** @type {{ bytes: number }} */ (bases.get(oldest)).bytes;
      bases.delete(oldest);
    }
    if (!patch) return { snapshot, basis };
    const metadata = { ...snapshot };
    delete metadata.payload;
    return { basis, snapshot: metadata, delta: { from: since, ...patch.changes } };
  };
}
