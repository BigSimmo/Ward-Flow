// @ts-check
/**
 * P056: the Activity feed of a desk that is neither the statewide coordinator nor an access admin.
 * It reads only the changes made by desks whose own place lies wholly inside this desk's place (and,
 * for a ward desk, what a covering nurse, site bed manager or coordinator did to that ward, D-706), and
 * only what kind of change it was, whether it was recorded, and when. The change facts (which can
 * name patients), the actor and the actor's place are never sent. Role changes and break glass
 * openings stay with the readers who already have them. A row whose sender's place is missing or
 * unreadable, or a world that cannot be read, gives fewer events, never more.
 */
const WITHHELD_ACTIONS = /^(ACCESS_|BREAK_GLASS|RECORD_VIEW_REASON)/;
/** D-706: the desks whose accepted actions at a ward are listed in that ward's Activity, by role. */
const LISTED_BY_ROLE = new Set(["ward", "bed_manager", "coordinator"]);

/**
 * D-706: whether another desk's accepted action was for one of this ward desk's own wards. A row
 * saved before the ward was recorded has none, so it is never listed this way.
 */
function doneAtWard(row, outer) {
  return (
    outer.kind === "ward" &&
    row.outcome === "accepted" &&
    LISTED_BY_ROLE.has(row.actor_role) &&
    typeof row.ward_unit_id === "string" &&
    outer.unitIds.includes(row.ward_unit_id)
  );
}

/**
 * Whether a sender's place lies wholly inside the reading desk's place. A statewide or service desk
 * keeps the engine's own rule; that rule refuses every narrower desk, so a ward, ED or site desk is
 * answered here: a ward reads wards made only of its own wards, an ED its own ED, a site the wards,
 * EDs and site at that site. Any other place, or any place it cannot read, contains nothing.
 */
function senderInside(engine, payload, inner, outer) {
  if (outer.kind === "statewide" || outer.kind === "service") return engine.scopeWithin(payload, inner, outer);
  const wards = (test) => inner.kind === "ward" && inner.unitIds.length > 0 && inner.unitIds.every(test);
  if (outer.kind === "ward") return wards((id) => outer.unitIds.includes(id));
  if (outer.kind === "ed") return inner.kind === "ed" && inner.edId === outer.edId;
  if (outer.kind !== "site") return false;
  const places = engine.accessPlaces(payload);
  if (inner.kind === "site") return inner.siteCode === outer.siteCode;
  if (inner.kind === "ed") return places.edSiteCode(inner.edId) === outer.siteCode;
  return wards((id) => places.unitSiteCode(id) === outer.siteCode);
}

/**
 * @param {{ pool: { query: Function }, workspaceId: string, engine: any, readPayload: () => Promise<unknown>, view: any, cursor?: string | null, minimumVersion: number }} input
 */
export async function deskAuditPage({ pool, workspaceId, engine, readPayload, view, cursor = null, minimumVersion }) {
  const none = { events: [], complete: true, nextCursor: null };
  if (!view || !(view.version >= minimumVersion) || !view.access?.scope) return none;
  const payload = await readPayload();
  if (!payload || !engine.validWorld(payload)) return none;
  const events = [];
  let before = cursor;
  for (let page = 0; page < 10; page++) {
    const { rows } = await pool.query(
      `SELECT sequence, actor_id, command_id, actor_role, actor_scope, action, outcome, committed_at, changes->>'wardUnitId' AS ward_unit_id FROM ward_flow.audit WHERE workspace_id=$1 AND data_mode='prototype' AND actor_scope IS NOT NULL AND action NOT LIKE 'ACCESS\\_%'${before === null ? "" : " AND sequence < $2::bigint"} ORDER BY sequence DESC LIMIT 200`,
      before === null ? [workspaceId] : [workspaceId, before],
    );
    for (const row of rows) {
      before = row.sequence;
      if (typeof row.action !== "string" || WITHHELD_ACTIONS.test(row.action)) continue;
      const sender = engine.parseAccess(row.actor_role, row.actor_scope);
      if (!sender) continue;
      const inside = senderInside(engine, payload, sender.scope, view.access.scope);
      if (!inside && !doneAtWard(row, view.access.scope)) continue;
      events.push({
        sequence: row.sequence,
        action: row.action,
        outcome: row.outcome,
        committed_at: row.committed_at,
        // The role only: never the person, their place or the ward the row was matched on.
        ...(inside ? {} : { byRole: sender.role }),
        ...(view.actorId === row.actor_id && typeof row.command_id === "string"
          ? { ownCommandId: row.command_id }
          : {}),
      });
      if (events.length === 200) return { events, complete: false, nextCursor: String(before) };
    }
    if (rows.length < 200) return { events, complete: true, nextCursor: null };
  }
  return { events, complete: false, nextCursor: String(before) };
}
