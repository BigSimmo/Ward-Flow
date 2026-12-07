import type { Rejection } from "../ward-model";

/** The ward changes the Patient page raises through its stay card, whose refusals it says beside the card. */
const WARD_CHANGES: ReadonlySet<string> = new Set([
  "RECORD_LEAVE_BED",
  "CHANGE_LEAVE_RETURN_TIME",
  "RECORD_AWAY_AT_EMERGENCY_DEPARTMENT",
  "RECORD_RETURNED_FROM_EMERGENCY_DEPARTMENT",
  "UPDATE_EXPECTED_DISCHARGE",
]);

/** The latest refusal of one of those changes, from the rejections list at `start` on. */
export function lastWardChangeRefusal(rejections: readonly Rejection[], start: number): Rejection | undefined {
  return rejections
    .slice(start)
    .filter((rejection) => WARD_CHANGES.has(rejection.attempted))
    .at(-1);
}
