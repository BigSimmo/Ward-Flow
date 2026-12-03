/**
 * The executive desk's snapshot around one report, as a full read and a cached poll send it.
 * `cutShort` (D-338): the archive holds more rows than one read, so the report is built from the
 * newest ones and an older part of its window may be missing.
 */
export const executiveReply = (view, context, accessUntil, revision, now, report, cutShort = false) => ({
  kind: "executive-aggregate",
  dataMode: "prototype",
  actorId: view.actorId,
  revision,
  ...context,
  accessUntil,
  now,
  report,
  ...(cutShort ? { archiveCutShort: true } : {}),
  demoControls: false,
});
