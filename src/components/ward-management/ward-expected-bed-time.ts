import { formatInstantWithDay, type Instant } from "./ward-clock";
import type { Movement } from "./ward-model";
import { EXPECTED_BED_TIME_CHOICE_HOURS } from "./ward-operational-defaults";

/*
 * The ward's expected bed time on an acceptance (item 119, Josh 14 Dec 2026). Shared by the
 * acceptance's own card (loop checks) and the ED's rows and sheet, so it lives at the ward root
 * rather than in either screen's folder.
 */

/**
 * "Bed from about 2 pm": one optional time the accepting ward says on its acceptance. Recorded by
 * the ward, never worked out; nothing changes colour or moves when it passes.
 */
export type ExpectedBedTime = {
  /** About when the bed is ready, a whole clock hour on the board clock. */
  at: Instant;
  /** When the ward said it. */
  saidAt: Instant;
  /** The accepting ward, and the acceptance it was said on. */
  unitId: string;
  acceptedAt?: Instant;
  /** The role label of whoever recorded it. */
  by: string;
};

/** The expected bed time on the acceptance that stands now, or `undefined`. */
export function currentExpectedBedTime(movement: Movement): ExpectedBedTime | undefined {
  const said = movement.expectedBedTime;
  if (!said || movement.acceptedUnitId === undefined || movement.closure !== undefined) return undefined;
  return said.unitId === movement.acceptedUnitId && said.acceptedAt === movement.acceptedAt ? said : undefined;
}

/** The whole clock hours a ward may pick, from the next hour on, up to the limit. */
export function expectedBedTimeChoices(now: Instant): Instant[] {
  const first = Math.floor(now / 60) * 60 + 60;
  return Array.from({ length: EXPECTED_BED_TIME_CHOICE_HOURS }, (_, index) => first + index * 60);
}

export const BED_TIME_NOT_LISTED = "Choose the bed time from the listed hours";

/**
 * Can the ward save this bed time now? Any whole clock hour from the hour now running up to the
 * last listed choice. The hour now running stays allowed so a time picked at 10:59 and saved at
 * 11:00 (or stamped a little later by the shared server) is not refused.
 */
export function expectedBedTimeAllowed(at: Instant, now: Instant): boolean {
  const hourNow = Math.floor(now / 60) * 60;
  return Number.isInteger(at) && at % 60 === 0 && at >= hourNow && at <= hourNow + EXPECTED_BED_TIME_CHOICE_HOURS * 60;
}

/** "2 pm" for a whole clock hour, "2:30 pm" otherwise, with the day said when it is not today. */
export function aboutClock(at: Instant, now: Instant): string {
  return formatInstantWithDay(at, now).replace(/\b(\d{1,2}):00 (am|pm)\b/, "$1 $2");
}

/**
 * Item 119 (Josh, 14 Dec 2026 review): the one line the ED and the referrer read, exactly as the
 * ward said it: "Ward said about 2 pm (said 10:40 am)". Never coloured and never worked out; it
 * reads the same after the time has passed.
 */
export function expectedBedTimeLine(said: ExpectedBedTime, now: Instant): string {
  return `Ward said about ${aboutClock(said.at, now)} (said ${formatInstantWithDay(said.saidAt, now)})`;
}
