import { splitDuration, type Instant } from "@/components/ward-management/ward-clock";
import type { WardConfiguration } from "@/components/ward-management/ward-configuration";
import type { Movement, Referral, Unit } from "@/components/ward-management/ward-model";
import {
  COORDINATOR_TO_PLACE,
  isAwaitingAnswer,
  referralDestinationLabel,
} from "@/components/ward-management/ward-referrals";
import {
  SILENT_WARD_ANOTHER_WARD_SUGGESTION,
  SILENT_WARD_SECOND_REMINDER_MINUTES,
} from "@/components/ward-management/ward-operational-defaults";
import { waitlistStands } from "@/components/ward-management/ward-waitlist";

/**
 * "REFERRAL STUCK" — NO REPLY RECORDED WITHIN THE TIME LIMIT (Josh's list item 17, 25 Oct 2026).
 *
 * A plain timer and nothing else. For each place a waiting referral was sent that has not
 * answered, it counts the minutes since that place was asked and says when the count passes the
 * time limit set in Settings ("Referral decision", `referralDecisionTargetMinutes`, default two
 * hours). The "Referral decision overdue" alert reads the same time limit, so a person cannot be
 * told two different limits for one wait. It is not the same figure (NA3-08, audit 26 Oct 2026):
 * this counts each place that has not replied, and the alert counts journeys from their own target
 * reading, so the two counts can differ. Keep them distinct; never add one to the other.
 *
 * Only wards and community teams are timed: an emergency department is answered by triage, and
 * the referral board already times that wait by tier.
 *
 * What it never does: score, rank or re-order anything. Rows stay in wait order (D-71); the flag
 * is a highlight beside the row. It suggests no ward and says nothing about the person.
 *
 * The clock starts at the place's own recorded `referredAt`, or the referral's `raisedAt` for a
 * place asked when the referral was raised (older records carry no per-place time). It stops the
 * moment the place's answer is recorded, or the referral is withdrawn.
 */
export type NoReplyWait = {
  referralId: string;
  /** The ward or service that has not replied, as the screens name it. */
  place: string;
  /** The ward's unit id, when the place is a psychiatric ward. */
  unitId?: string;
  askedAt: Instant;
  waitedMinutes: number;
  limitMinutes: number;
  /** True once `waitedMinutes` passes the limit: the referral is stuck at this place. */
  pastLimit: boolean;
};

export function referralNoReplyWaits(
  referral: Referral,
  now: Instant,
  configuration: Pick<WardConfiguration, "referralDecisionTargetMinutes">,
  units: readonly Pick<Unit, "id" | "name">[],
): NoReplyWait[] {
  // Read per arm, not per referral: a community team still owes its own reply after a ward accepts.
  const limitMinutes = configuration.referralDecisionTargetMinutes;
  const waits: NoReplyWait[] = [];
  for (const arm of referral.destinations) {
    // A ward or community team answers with accept or decline. A front-door referral to an
    // emergency department is answered by triage, which has its own wait clock on the board.
    if (!isAwaitingAnswer(arm) || arm.destination.kind === "emergency_department") continue;
    // D-677: a ward that answered with its wait list has replied.
    if (arm.waitlistedAt !== undefined) continue;
    const askedAt = arm.referredAt ?? referral.raisedAt;
    if (!Number.isFinite(askedAt)) continue;
    const waitedMinutes = Math.max(0, now - askedAt);
    const unitId = arm.destination.kind === "psychiatric_ward" ? arm.destination.unitId : undefined;
    waits.push({
      referralId: referral.id,
      // REG-243: a request that names no ward is the coordinator's to place, so no ward owes a reply.
      place:
        arm.destination.kind === "psychiatric_ward" && unitId === undefined
          ? COORDINATOR_TO_PLACE
          : (units.find((unit) => unit.id === unitId)?.name ?? referralDestinationLabel(arm.destination)),
      ...(unitId ? { unitId } : {}),
      askedAt,
      waitedMinutes,
      limitMinutes,
      pastLimit: waitedMinutes > limitMinutes,
    });
  }
  return waits;
}

/**
 * REFERRAL RESPONSE TIMER (Josh, 9 Nov 2026): the same wait, for a ward offer made straight on the
 * movement (`REFER_TO_UNITS`), which writes no `Referral` arm. One entry per ward still to answer:
 * asked, not declined and not on its wait list. The same time limit as above; no second limit.
 *
 * The clock starts when the current decision wait opened, else the first referral. With neither
 * recorded there is no timer: ED arrival is never a time the ward was asked (REG-136, D-210 item 4).
 */
export function movementOfferNoReplyWaits(
  movement: Movement,
  now: Instant,
  configuration: Pick<WardConfiguration, "referralDecisionTargetMinutes">,
  units: readonly Pick<Unit, "id" | "name">[],
): NoReplyWait[] {
  if (movement.closure || movement.acceptedUnitId !== undefined) return [];
  const askedAt = movement.referralDecisionOpenedAt ?? movement.referredAt;
  if (askedAt === undefined || !Number.isFinite(askedAt)) return [];
  const declined = new Set(movement.declines.map((decline) => decline.unitId));
  const limitMinutes = configuration.referralDecisionTargetMinutes;
  const waitedMinutes = Math.max(0, now - askedAt);
  return movement.referredUnitIds
    .filter((unitId) => !declined.has(unitId) && !waitlistStands(movement, unitId))
    .map((unitId) => ({
      referralId: movement.referralId ?? movement.id,
      place: units.find((unit) => unit.id === unitId)?.name ?? unitId,
      unitId,
      askedAt,
      waitedMinutes,
      limitMinutes,
      pastLimit: waitedMinutes > limitMinutes,
    }));
}

/**
 * The timer's words: "1h 20m left" inside the limit, "Overdue 40m" past it. A plain answer
 * target set in Settings, not a legal time (D-93 covers legal times only).
 */
export function noReplyTimeLabel(wait: Pick<NoReplyWait, "waitedMinutes" | "limitMinutes">): string {
  const remaining = wait.limitMinutes - wait.waitedMinutes;
  return remaining >= 0 ? `${splitDuration(remaining)} left` : `Overdue ${splitDuration(-remaining)}`;
}

/** "No reply from Ward 4B for 2h 10m (limit 2h)", or `undefined` while every wait is inside it. */
export function noReplyLine(waits: readonly NoReplyWait[]): string | undefined {
  const past = waits.filter((wait) => wait.pastLimit);
  const stuck = past.filter((wait) => wait.place !== COORDINATOR_TO_PLACE);
  if (stuck.length === 0) {
    const toPlace = past[0];
    return toPlace
      ? `${COORDINATOR_TO_PLACE}: waiting ${splitDuration(toPlace.waitedMinutes)} (limit ${splitDuration(toPlace.limitMinutes)})`
      : undefined;
  }
  const longest = stuck.reduce((a, b) => (b.waitedMinutes > a.waitedMinutes ? b : a));
  const places = stuck.map((wait) => wait.place);
  const named = places.length === 1 ? places[0]! : `${places.slice(0, -1).join(", ")} and ${places.at(-1)!}`;
  // With more than one place named, the time is the longest of their waits, and says so.
  const waited = `${places.length === 1 ? "" : "longest "}${splitDuration(longest.waitedMinutes)}`;
  const line = `No reply from ${named} for ${waited} (limit ${splitDuration(longest.limitMinutes)})`;
  // The second reminder (4 hours), as on the Waiting board: words only, nothing moves.
  return longest.waitedMinutes >= SILENT_WARD_SECOND_REMINDER_MINUTES
    ? `${line}. ${SILENT_WARD_ANOTHER_WARD_SUGGESTION}`
    : line;
}

export type NoReplyByPlace = {
  place: string;
  /** Referrals past the limit at this place. */
  referrals: number;
  longestMinutes: number;
};

/**
 * The bed-meeting view: one line per ward or service holding referrals past the limit. Counts and
 * times only, no person. Longest wait first, then by name, so two prints of one moment match.
 */
export function stuckReferralsByPlace(
  referrals: readonly Referral[],
  now: Instant,
  configuration: Pick<WardConfiguration, "referralDecisionTargetMinutes">,
  units: readonly Pick<Unit, "id" | "name">[],
  keep: (wait: NoReplyWait) => boolean = () => true,
): NoReplyByPlace[] {
  const byPlace = new Map<string, NoReplyByPlace>();
  for (const referral of referrals) {
    for (const wait of referralNoReplyWaits(referral, now, configuration, units)) {
      if (!wait.pastLimit || !keep(wait)) continue;
      const row = byPlace.get(wait.place) ?? { place: wait.place, referrals: 0, longestMinutes: 0 };
      row.referrals += 1;
      row.longestMinutes = Math.max(row.longestMinutes, wait.waitedMinutes);
      byPlace.set(wait.place, row);
    }
  }
  return [...byPlace.values()].sort((a, b) => b.longestMinutes - a.longestMinutes || a.place.localeCompare(b.place));
}
