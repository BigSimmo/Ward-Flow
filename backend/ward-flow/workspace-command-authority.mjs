// @ts-check
import { ARCHIVE_MIGRATION } from "./migrations.mjs";
import { missingCommandRecords, partKey } from "./records.mjs";

/** Only committed removals after the caller's observed revision are evidence of a clash. */
async function findRemovedRecords(client, workspaceId, version, row, commandReferences, expectedRevision, seen) {
  const priorRevision = Number(row.revision);
  const references = missingCommandRecords({
    core: row.core,
    before: row.payload,
    commandReferences,
    expectedRevision,
    priorRevision,
    seen,
  });
  if (!references.length) return [];
  const targetRows = "jsonb_to_recordset($2::jsonb) AS target(collection text, record_id text, since bigint)";
  const args = [workspaceId, JSON.stringify(references), priorRevision];
  // The workspace/sequence index caps audit work. Unavailable evidence leaves the ordinary
  // missing/denied result. The archive table keeps its own exact revision.
  const { rows: removed } = await client.query(
    `WITH recent AS MATERIALIZED (
       SELECT sequence, revision, outcome, changes FROM ward_flow.audit
       WHERE workspace_id=$1 AND data_mode='prototype' ORDER BY sequence DESC LIMIT 512
     )
     SELECT DISTINCT ON (target.collection, target.record_id) target.collection, target.record_id, old.body
     FROM ${targetRows}
     JOIN recent ON recent.outcome='accepted' AND recent.revision > target.since AND recent.revision <= $3
     CROSS JOIN LATERAL jsonb_array_elements(CASE
       WHEN jsonb_typeof(recent.changes->'facts'->target.collection->'before')='array'
       THEN recent.changes->'facts'->target.collection->'before' ELSE '[]'::jsonb END) AS old(body)
     WHERE old.body->>'id'=target.record_id
       AND jsonb_typeof(recent.changes->'facts'->target.collection->'after')='array'
       AND NOT recent.changes->'facts'->target.collection->'after' @> jsonb_build_array(jsonb_build_object('id', target.record_id))
     ORDER BY target.collection, target.record_id, recent.sequence DESC`,
    args,
  );
  if (version() < ARCHIVE_MIGRATION || removed.length === references.length) return removed;
  const { rows: archived } = await client.query(
    `SELECT r.collection, r.record_id, r.body FROM ${targetRows}
     JOIN ward_flow.archived_records r USING (collection, record_id)
     WHERE r.workspace_id=$1 AND r.data_mode='prototype' AND r.world_generation=$4
       AND r.archived_revision > target.since AND r.archived_revision <= $3`,
    [...args, row.payload.state.worldGeneration],
  );
  const byKey = new Map(removed.map((record) => [partKey(record.collection, record.record_id), record]));
  for (const record of archived) byKey.set(partKey(record.collection, record.record_id), record);
  return [...byKey.values()];
}

/** D-757: what a ward is told when it accepts a request that was taken back from it first. */
export const REQUEST_ENDED = "This request was withdrawn or closed. Nothing was saved.";

export function createCommandAuthority({ workspaceId, engine, version, reviewIdsFor, breakGlassReviewRefusal }) {
  function commandScopeRefusal(row, view, event, at, world = row.payload) {
    if (!view) return null;
    return (
      engine.commandRefusal(world, view.access, event, at, view.grants, reviewIdsFor(row, world, view, at)) ??
      breakGlassReviewRefusal(row, view, event, at)
    );
  }

  /** Reapply the existing write-scope rules to the removed records' last committed bodies. */
  async function removedRecordConflict(client, row, view, event, at, expectedRevision, seen) {
    const removals = await findRemovedRecords(
      client,
      workspaceId,
      version,
      row,
      () => engine.commandRecordReferences(event),
      expectedRevision,
      seen,
    );
    if (!removals.length) return null;
    if (!view) return removals[0].collection;
    const state = { ...row.payload.state };
    for (const record of removals) state[record.collection] = [...state[record.collection], record.body];
    const restored = { ...row.payload, state };
    if (commandScopeRefusal(row, view, event, at, restored)) return null;
    return removals[0].collection;
  }

  /**
   * D-757: a refused accept whose request was withdrawn or closed after this ward was asked for it.
   * The proof is the movement's own latest answer for the named ward, and the usual write rules must
   * pass as if the ward were still asked, so every other refusal stays word for word the same.
   */
  function endedOwnRequest(row, view, event, at) {
    if (view?.access?.role !== "ward" || event.type !== "ACCEPT_IN_PRINCIPLE") return false;
    const { state } = row.payload;
    const movement = state.movements.find(({ id }) => id === event.movementId);
    const ofWard = ({ unitId }) => unitId === event.unitId;
    const taken = movement?.withdrawnReferrals?.findLast(ofWard);
    // Another ward's acceptance ends the request too, but is not a withdrawal: it keeps the old words.
    if (!taken || taken.reason === "another_unit_accepted") return false;
    if (movement.referralAnswerHistory?.findLast(ofWard)?.answer !== "withdrawn") return false;
    const asked = { ...movement, closure: undefined, referredUnitIds: [...movement.referredUnitIds, event.unitId] };
    const movements = state.movements.map((record) => (record === movement ? asked : record));
    return !commandScopeRefusal(row, view, event, at, { ...row.payload, state: { ...state, movements } });
  }

  return { commandScopeRefusal, removedRecordConflict, endedOwnRequest };
}
