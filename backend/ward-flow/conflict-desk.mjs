// @ts-check
/**
 * R2-11-3 (D-124): the desk named on a "changed first" refusal, by role only, never a person or a
 * patient. The labels match the screens' own role names (`CHROME_ROLE_LABELS`).
 */
/** @type {Record<string, string>} */
const DESK_NAMES = {
  coordinator: "Bed coordinator",
  bed_manager: "Site bed manager",
  ward: "Nurse in charge",
  ed: "ED clinician",
  community: "Community team",
  officer: "Transport officer",
  executive: "Executive",
};

/** How far back one refusal looks. A board further behind than this keeps "Another desk". */
const LOOK_BACK = 50;

/**
 * The one role behind every accepted save since `expectedRevision`, or nothing when more than one role
 * saved, or it is not known: the reply then says "Another desk" rather than guess.
 * @param {{ query: (text: string, values: unknown[]) => Promise<{ rows: any[] }> }} client
 * @param {string} workspaceId
 * @param {number} expectedRevision
 * @returns {Promise<{ desk?: string }>}
 */
export async function conflictDesk(client, workspaceId, expectedRevision) {
  const { rows } = await client.query(
    "SELECT actor_role, outcome, revision FROM ward_flow.audit WHERE workspace_id=$1 ORDER BY sequence DESC LIMIT $2",
    [workspaceId, LOOK_BACK],
  );
  if (rows.length === LOOK_BACK && Number(rows[rows.length - 1].revision) > expectedRevision) return {};
  const roles = new Set(
    rows
      .filter((row) => row.outcome === "accepted" && Number(row.revision) > expectedRevision)
      .map((row) => row.actor_role),
  );
  const desk = roles.size === 1 ? DESK_NAMES[[...roles][0]] : undefined;
  return desk ? { desk } : {};
}

/**
 * What a "changed first" refusal adds: its code, the kind of record, and the desk when it is known.
 * @param {Parameters<typeof conflictDesk>[0]} client
 * @param {string} workspaceId
 * @param {number} expectedRevision
 * @param {string | null} recordType
 */
export async function staleReply(client, workspaceId, expectedRevision, recordType) {
  const desk = await conflictDesk(client, workspaceId, expectedRevision);
  return { code: "stale", recordType: recordType ?? "record", ...desk };
}
