import { CAD_TO_FOLLOW, cadNumberLine, cadNumberToFollow } from "../ward-cad-number";
import type { Movement } from "../ward-model";

/** The booked job's CAD line on the transit summary. */
export function transitCadLine(job: NonNullable<Movement["transport"]>): string {
  if (/^CAD/i.test(job.cadNumber ?? "")) return job.cadNumber ?? "";
  // CAD to follow (Josh, 27 Oct 2026): a dispatched job booked before the number came.
  if (cadNumberToFollow(job)) return CAD_TO_FOLLOW;
  return job.cadNumber ? cadNumberLine(job.cadNumber) : "CAD not recorded";
}
