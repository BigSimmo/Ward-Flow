// @ts-check
// D-690: saves the ward details update (ward-details.ts) into a stored workspace. Called only by
// the update-ward-details.mjs command, never by the HTTP server.
import { ARCHIVE_MIGRATION, ROLE_ACCESS_MIGRATION } from "./migrations.mjs";

/** The store's ward details method, built on the same lock, save and audit as every other write. */
export function wardDetailsStore({
  workspaceId,
  engine,
  clock,
  schemaVersion,
  transaction,
  lock,
  readWorld,
  saveWorld,
  audit,
  pool,
}) {
  const refused = (status, error) => ({ status, body: { error } });

  /** Wards going that something outside the live board still names: a role in force, or the archive. */
  async function namedElsewhere(connection, removed, version, at) {
    const refusals = [];
    for (const { unitId, name } of removed) {
      if (version >= ROLE_ACCESS_MIGRATION) {
        const { rowCount } = await connection.query(
          "SELECT 1 FROM ward_flow.memberships WHERE workspace_id=$1 AND revoked_at IS NULL AND expires_at > $2 AND jsonb_path_exists(scope, '$.** ? (@ == $id)', jsonb_build_object('id', $3::text)) LIMIT 1",
          [workspaceId, at, unitId],
        );
        if (rowCount) refusals.push(`${name} (${unitId}): someone holds a role on this ward, so it cannot be removed.`);
      }
      if (version >= ARCHIVE_MIGRATION) {
        const { rowCount } = await connection.query(
          "SELECT 1 FROM ward_flow.archived_records WHERE workspace_id=$1 AND jsonb_path_exists(body, '$.** ? (@ == $id)', jsonb_build_object('id', $2::text)) LIMIT 1",
          [workspaceId, unitId],
        );
        if (rowCount) refusals.push(`${name} (${unitId}): archived records name this ward, so it cannot be removed.`);
      }
    }
    return refusals;
  }

  async function planFor(connection, world, version, at, wards) {
    const { state, ...plan } = engine.planWardDetails(world.state, engine.worldNow(world, at), wards);
    const elsewhere = await namedElsewhere(connection, plan.removed, version, at);
    return { state: elsewhere.length ? null : state, plan: { ...plan, refusals: [...plan.refusals, ...elsewhere] } };
  }

  return {
    /**
     * Plans the update and, with `apply`, saves it. Without `apply` it only reads. Applying needs
     * the revision the plan was read at: if anyone has saved since, nothing is written and the plan
     * must be read again. `wards` is for tests; left out, the app's own wards are used.
     * @param {any} view a statewide coordinator's view, from `store.viewer`
     * @param {{ apply?: boolean, expectedRevision?: number | null, wards?: any[] }} [options]
     */
    async updateWardDetails(view, { apply = false, expectedRevision = null, wards = undefined } = {}) {
      if (view?.status !== "ok" || view.access.role !== "coordinator" || view.access.scope.kind !== "statewide")
        return refused(403, "Only a statewide coordinator account may update ward details.");
      const version = await schemaVersion();
      const stored = await readWorld(pool, undefined, { copy: false });
      // Never through `lock` alone, which would make a new workspace where none is saved.
      if (!stored) return refused(404, "There is no saved workspace to update.");
      if (!engine.validWorld(stored.payload)) return refused(409, "Stored workspace is incompatible");
      if (!apply) {
        const { plan } = await planFor(pool, stored.payload, version, clock(), wards);
        return { status: 200, body: { applied: false, revision: Number(stored.revision), ...plan } };
      }
      return transaction(async (client, at) => {
        const row = await lock(client, view.actorId, at, view);
        const prior = Number(row.revision);
        const { state, plan } = await planFor(client, row.payload, version, at, wards);
        if (plan.refusals.length)
          return { status: 422, body: { error: "Nothing was changed.", applied: false, revision: prior, ...plan } };
        // Already up to date, so running it twice is safe: no save, no revision, no audit row.
        if (!state) return { status: 200, body: { applied: false, revision: prior, ...plan } };
        if (prior !== expectedRevision)
          return {
            status: 409,
            body: {
              error: "The workspace changed since the plan was read. Read it again.",
              applied: false,
              revision: prior,
            },
          };
        const revision = prior + 1;
        await saveWorld(client, row, { ...row.payload, state }, revision, at);
        await audit(client, view, view.actorId, {
          action: "UPDATE_WARD_DETAILS",
          outcome: "accepted",
          priorRevision: prior,
          revision,
          changes: { changed: plan.changes, added: plan.added, removed: plan.removed },
        });
        return { status: 200, body: { applied: true, revision, ...plan } };
      });
    },
  };
}
