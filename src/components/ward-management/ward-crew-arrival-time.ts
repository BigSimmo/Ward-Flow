import { formatInstantWithDay, type Instant } from "@/components/ward-management/ward-clock";
import type { ArrivalTimeCheck, Movement } from "@/components/ward-management/ward-model";

/**
 * R2-7-17 (Josh, 26 Dec 2026): when the crew recorded reaching the ward well before the ward checks
 * the person in, the check-in box shows both times and the ward says which one is the arrival. The
 * crew's time is never used unless the ward chose it. A few minutes' gap asks nothing (D-441 item 3).
 */
export const CREW_ARRIVAL_ASK_MINUTES = 5;

/** The time the crew recorded reaching the ward on the live transport job, or `undefined`. */
export function crewArrivalTime(movement: Pick<Movement, "transport"> | undefined): Instant | undefined {
  const job = movement?.transport;
  return job && job.cancelledAt === undefined && Number.isFinite(job.arrivedAt) ? job.arrivedAt : undefined;
}

/** Do the two times differ by enough for the ward to be asked, or told, about both? */
export function crewArrivalDiffers(crewArrivedAt: Instant | undefined, now: Instant): crewArrivedAt is Instant {
  return crewArrivedAt !== undefined && now - crewArrivedAt > CREW_ARRIVAL_ASK_MINUTES;
}

export const crewArrivalWords = (at: Instant, now: Instant) => `Crew recorded arrival ${formatInstantWithDay(at, now)}`;

/** Both times after a one-tap check-in, which never asks: "Crew recorded arrival 2:05 pm. Checked in 4:20 pm." */
export function bothArrivalTimes(movement: Movement | undefined, now: Instant): string {
  const crewArrivedAt = crewArrivalTime(movement);
  if (!crewArrivalDiffers(crewArrivedAt, now)) return "";
  return `${crewArrivalWords(crewArrivedAt, now)}. Checked in ${formatInstantWithDay(now, now)}.`;
}

/** What the ward chose, for the record's own lists. */
export function arrivalTimeCheckWords(check: Pick<ArrivalTimeCheck, "used">): string {
  return check.used === "crew" ? "Checked in, crew's arrival time confirmed" : "Checked in, check-in time used";
}
