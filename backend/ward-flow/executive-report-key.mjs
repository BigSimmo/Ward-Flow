import { canonical } from "./workspace-shared.mjs";

/**
 * MECH-13 (30 Nov 2026 mechanics stress test): the cache key of one executive report. The report is
 * built from the committed row ("revision:updated-at"), its world generation and archive count, the
 * workspace minute and the desk's role and scope, never from who is asking. Two executives of the
 * same role and scope therefore share one report, and any new revision, minute or scope builds a
 * new one. Each reply still checks that the asking desk's role is live before it leaves the store.
 */
export const executiveReportKey = (stamp, generation, archived, now, access) =>
  JSON.stringify([stamp, generation, archived, now, canonical({ role: access?.role, scope: access?.scope })]);
