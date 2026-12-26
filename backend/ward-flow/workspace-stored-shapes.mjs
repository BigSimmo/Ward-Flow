// The stored shapes the workspace store reads and writes, split out of `postgres.mjs`.
import { markerKind } from "./records.mjs";
export const RECORD_COLUMNS = "collection, record_id, kind, ordinal, revision, body";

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
/** Whether a stored workspace row stands in for rows of `ward_flow.workspace_records`. */
export const hasMarkers = (payload) =>
  !!payload?.state &&
  typeof payload.state === "object" &&
  Object.values(payload.state).some((value) => markerKind(value));

/**
 * H2: the receipt a reload's recovery check records for a save that never reached the server.
 * Not a hash, so no command can ever match it; a late arrival gets `NOT_APPLIED_RESULT` back.
 */
export const NOT_APPLIED_FINGERPRINT = "not-applied-after-receipt-check";
export const NOT_APPLIED_RESULT = {
  outcome: "denied",
  commandRevision: 0,
  code: "not-applied",
  error:
    "This save was checked after the page reloaded and had not arrived, so it was not applied. Review the board before entering it again.",
};
