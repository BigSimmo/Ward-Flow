import type { SharedAsk } from "./ward-shared-push-api";

export type SharedActivityAuditEvent = {
  sequence: string;
  action: string;
  outcome: string;
  committed_at: string;
  ownCommandId?: string;
  /** D-706: the role of another desk that acted on this ward. Absent for the desk's own place. */
  byRole?: string;
  /** R2-15-04: a refused save's line, only on the statewide coordinator's read. */
  changes?: { refusal?: unknown } | null;
};
export type SharedActivityAuditPage = {
  events: SharedActivityAuditEvent[];
  complete: boolean;
  nextCursor: string | null;
};

/** Preserve sparse permitted-page continuation instead of treating an empty page as complete. */
export async function readActivityAuditPage(ask: SharedAsk, before?: string): Promise<SharedActivityAuditPage> {
  if (before !== undefined && !/^[1-9]\d*$/.test(before)) throw new Error("Invalid Activity cursor");
  const path = `/v1/workspace/audit${before === undefined ? "" : `?before=${encodeURIComponent(before)}`}`;
  const { response, value } = await ask(path);
  if (!response.ok || !Array.isArray(value?.events)) throw new Error("Activity could not be read");
  const complete = value.complete === true;
  const nextCursor =
    typeof value.nextCursor === "string" && /^[1-9]\d*$/.test(value.nextCursor) ? value.nextCursor : null;
  if (!complete && nextCursor === null) throw new Error("Activity continuation could not be read");
  return { events: value.events, complete, nextCursor };
}

/** Existing readers retain their array result; the Activity UI uses the page contract above. */
export async function readActivityAudit(ask: SharedAsk): Promise<SharedActivityAuditEvent[]> {
  const { response, value } = await ask("/v1/workspace/audit");
  if (!response.ok || !Array.isArray(value?.events)) throw new Error("Activity could not be read");
  return value.events;
}

/** One role change from the server's record (REG-73): who changed whose role, and when. */
export type SharedRoleChange = {
  sequence: string;
  action: string;
  actor_id: string;
  committed_at: string;
  changes: { actorId?: unknown; role?: unknown; scope?: unknown };
};

/** The newest role changes this desk may read: every one for a statewide desk, else those in its place. */
export async function readRoleChanges(ask: SharedAsk): Promise<SharedRoleChange[]> {
  const { response, value } = await ask("/v1/workspace/audit?kind=access");
  if (!response.ok || !Array.isArray(value?.events)) throw new Error("Role changes could not be read");
  // A server from before `kind` sends every action, so the role changes are picked out here too.
  return value.events.filter(
    (event: Partial<SharedRoleChange> & { outcome?: unknown }) =>
      typeof event?.action === "string" &&
      event.action.startsWith("ACCESS_") &&
      event.outcome === "accepted" &&
      typeof event.actor_id === "string",
  );
}
