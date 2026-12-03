// @ts-check
// History archive reader & per-process revision-pinned cache (audit PS-01, M7) for postgres.mjs.
import { createHash } from "node:crypto";
import { ARCHIVE_MIGRATION } from "./migrations.mjs";

const archiveOrder = (a, b) =>
  b.closedAt - a.closedAt ||
  (a.collection < b.collection ? -1 : a.collection > b.collection ? 1 : 0) ||
  (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

/**
 * Per-process archive reader bound to `(worldGeneration, revision)`.
 * Followers wait for an active refresh outside `workspaces FOR SHARE` and pool slots, then
 * re-enter `currentRecordRead` to verify current authority against the populated cache.
 */
export function createArchiveReader({
  pool,
  workspaceId,
  engine,
  schemaVersion,
  forgetVersionOnMissing,
  currentRecordRead,
  accessContext,
  readLimit,
  sumModulus,
}) {
  /**
   * @type {{ generation: number, checkedRevision: number, through: number, total: number, rows: Array<{ collection: string, id: string, closedAt: number, body: any, archivedRevision: number }> } | null}
   */
  let archiveHeld = null;
  /** @type {Promise<unknown> | null} Active archive refresh; followers wait outside `FOR SHARE`. */
  let archiveRefreshing = null;

  function clearArchiveCache() {
    archiveHeld = null;
  }

  function applyArchiveRows(generation, revision, held, rows) {
    if (!rows.length) return { ...held, checkedRevision: revision };
    const fresh = rows.map((row) => ({
      collection: row.collection,
      id: row.record_id,
      closedAt: row.closed_at,
      body: row.body,
      archivedRevision: Number(row.archived_revision) || 0,
    }));
    const keys = new Set(fresh.map((row) => `${row.collection}\0${row.id}`));
    return {
      generation,
      checkedRevision: revision,
      through: Math.max(held.through, Number(rows[0].through) || 0),
      total: held.total + (rows[0].archived ?? rows.length),
      rows: [...held.rows.filter((row) => !keys.has(`${row.collection}\0${row.id}`)), ...fresh]
        .sort(archiveOrder)
        .slice(0, readLimit),
    };
  }

  async function refreshHeldArchive(generation, revision, connection = pool) {
    const run = (async () => {
      for (let attempt = 0; ; attempt += 1) {
        if (!archiveHeld || archiveHeld.generation !== generation || archiveHeld.checkedRevision > revision)
          archiveHeld = { generation, checkedRevision: 0, through: 0, total: 0, rows: [] };
        const held = /** @type {NonNullable<typeof archiveHeld>} */ (archiveHeld);
        if (Number.isSafeInteger(revision) && held.checkedRevision === revision) return held;
        const queryThrough = held.through;
        const { rows } = await connection
          .query(
            'SELECT collection, record_id, closed_at, body, archived_revision, count(*) OVER ()::integer AS archived, max(archived_revision) OVER () AS through FROM ward_flow.archived_records WHERE workspace_id=$1 AND world_generation=$2 AND archived_revision > $3 AND archived_revision <= $5 ORDER BY closed_at DESC, collection COLLATE "C", record_id COLLATE "C" LIMIT $4',
            [workspaceId, generation, queryThrough, readLimit, revision],
          )
          .catch((error) => {
            forgetVersionOnMissing(error);
            if (archiveHeld === held) archiveHeld = null;
            throw error;
          });
        // M7: never return stale pre-restore `held` when `archiveHeld` was cleared or replaced mid-query.
        if (archiveHeld !== held) {
          if (attempt < 2) continue;
          if (queryThrough === 0)
            return applyArchiveRows(
              generation,
              revision,
              { generation, checkedRevision: 0, through: 0, total: 0, rows: [] },
              rows,
            );
          continue;
        }
        const next = applyArchiveRows(generation, revision, held, rows);
        if (Number.isSafeInteger(revision)) archiveHeld = next;
        return next;
      }
    })();
    const settled = run.catch(() => {});
    archiveRefreshing = settled;
    try {
      return await run;
    } finally {
      if (archiveRefreshing === settled) archiveRefreshing = null;
    }
  }

  function buildReply(stored, at, current, held, since) {
    const records = held.rows;
    const shown = current ? engine.scopeArchive(stored.payload, records, current.access, at, current.grants) : records;
    let sum = 0;
    const hashed = shown.map((record) => {
      const hash = createHash("sha256")
        .update(`${record.collection}\0${record.id}\0${JSON.stringify(record.body)}`)
        .digest("hex")
        .slice(0, 12);
      sum = (sum + Number.parseInt(hash, 16)) % sumModulus;
      return { record, hash };
    });
    const partial = typeof since === "number" && Number.isSafeInteger(since) && since >= 0 && since <= held.through;
    const last = held.total > records.length ? shown.at(-1) : undefined;
    const context = accessContext(at, current);
    const senderView =
      typeof context.accessContext === "string" &&
      (current?.access?.role === "ward" || current?.access?.role === "bed_manager");
    return {
      archived: held.total,
      ...(held.total > readLimit ? { cutShort: true } : {}), // D-338: History holds the newest rows only
      through: held.through,
      sum: sum.toString(16).padStart(12, "0"),
      ...(partial ? { since } : {}),
      ...(last ? { floor: [last.closedAt, last.collection, last.id] } : {}),
      records: hashed
        .filter(({ record }) => !partial || record.archivedRevision > /** @type {number} */ (since))
        .map(({ record, hash }) => ({
          collection: record.collection,
          body: record.body,
          closedAt: record.closedAt,
          hash,
        })),
      ...(senderView
        ? {
            revision: Number(stored.revision),
            partialView: {
              revision: Number(stored.revision),
              accessContext: context.accessContext,
              view: engine.archivePartialViewForWorld(stored.payload, records, current.access, at, current.grants),
            },
          }
        : {}),
    };
  }

  /**
   * @param {any} view
   * @param {number} [since]
   * @returns {Promise<{ archived: number, cutShort?: boolean, records: any[], through?: number, sum?: string, since?: number, floor?: Array<number | string>, revision?: number, partialView?: { revision: number, accessContext: string, view: any } }>}
   */
  async function archive(view, since) {
    if (view?.access?.role === "executive") throw new Error("Executive reporting does not include record access");
    if ((await schemaVersion()) < ARCHIVE_MIGRATION) {
      archiveHeld = null;
      return { archived: 0, records: [] };
    }
    for (let attempt = 0; ; attempt += 1) {
      if (archiveRefreshing) await archiveRefreshing;
      let waitFor = null;
      const reply = await currentRecordRead(view, async (connection, at, current, stored) => {
        if (current?.access?.role === "executive")
          throw new Error("Executive reporting does not include record access");
        if (!stored || !engine.validWorld(stored.payload)) return { archived: 0, records: [] };
        const generation = stored.payload.state.worldGeneration;
        const revision = Number(stored.revision);
        const ready =
          Number.isSafeInteger(revision) &&
          archiveHeld &&
          archiveHeld.generation === generation &&
          archiveHeld.checkedRevision === revision
            ? archiveHeld
            : null;
        if (!ready && archiveRefreshing && attempt < 4) {
          waitFor = archiveRefreshing;
          return null;
        }
        const held = ready ?? (await refreshHeldArchive(generation, revision, connection));
        return buildReply(stored, at, current, held, since);
      });
      if (!waitFor) return reply;
    }
  }

  return { archive, clearArchiveCache };
}
