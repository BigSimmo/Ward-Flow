/** The two facts the stuck rows and `buildActionInbox` both read (clinical sitting 26 Dec 2026, Q19). */
import { expectedArrival } from "@/components/ward-management/ward-arrival-timing";
import type { Instant } from "@/components/ward-management/ward-clock";
import { isEdOriginJourney, isWaitingInEd } from "@/components/ward-management/ward-ed-presence";
import type { Movement } from "@/components/ward-management/ward-model";

/** The clock a row shows and its words: time in ED for a person there, else time since the request. */
export function searchWait(movement: Movement): { waitFrom?: Instant; waitClock?: string } {
  if (isWaitingInEd(movement))
    return { waitFrom: movement.edArrivalNotRecorded ? undefined : movement.openedAt, waitClock: "in ED" };
  if (isEdOriginJourney(movement)) return {};
  return { waitFrom: movement.openedAt, waitClock: "since request" };
}

/** A crew has the job, has not left, and no arrival time is recorded. Replaces "Transport awaiting departure". */
export function awaitsArrivalTime(movement: Movement): boolean {
  const job = movement.transport;
  return (
    movement.closure === undefined &&
    job?.acceptedAt !== undefined &&
    job.enRouteAt === undefined &&
    job.collectedAt === undefined &&
    job.arrivedAt === undefined &&
    job.cancelledAt === undefined &&
    job.stoppedAt === undefined &&
    expectedArrival(movement) === undefined
  );
}
