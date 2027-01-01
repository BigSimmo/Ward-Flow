import { splitDuration, type Instant } from "@/components/ward-management/ward-clock";
import {
  nextOpening,
  openMinutesBetween,
  openMinutesReachedAt,
} from "@/components/ward-management/community-team-hours";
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
  /** The place is a community team, so another ward is never suggested (Q26). */
  communityTeam?: true;
  /** Q26: the wait counts a community team's open hours only. Absent when plain minutes are counted. */
  openHoursOnly?: true;
  /** Q26: the team is closed now. The next opening, or `null` when none is in sight. */
  closedUntil?: Instant | null;
  /** When the limit is reached: the asked time plus the limit, in open hours where those count. */
  dueAt: Instant;
  /** True once `waitedMinutes` passes the limit: the referral is stuck at this place. */
  pastLimit: boolean;
};

export type NoReplyRules = Pick<WardConfiguration, "referralDecisionTargetMinutes" | "communityTeamHours">;

/**
 * Q26 (clinical sitting 26 Dec 2026): a community team with entered hours is counted in open hours
 * only, which needs the board's `dayZero` to know the weekday. A team with none entered, or a caller
 * with no `dayZero`, counts plain minutes as before. Wards always count plain minutes.
 */
export function referralNoReplyWaits(
  referral: Referral,
  now: Instant,
  configuration: NoReplyRules,
  units: readonly Pick<Unit, "id" | "name">[],
  dayZero?: Date,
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
    const hours =
      arm.destination.kind === "community_team" && dayZero !== undefined
        ? configuration.communityTeamHours?.[arm.destination.teamName]
        : undefined;
    const waitedMinutes = hours ? openMinutesBetween(hours, askedAt, now, dayZero!) : Math.max(0, now - askedAt);
    const closedUntil = hours ? nextOpening(hours, now, dayZero!) : undefined;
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
      ...(arm.destination.kind === "community_team" ? { communityTeam: true as const } : {}),
      ...(hours ? { openHoursOnly: true as const } : {}),
      ...(closedUntil === undefined ? {} : { closedUntil }),
      dueAt: (hours && openMinutesReachedAt(hours, askedAt, limitMinutes, dayZero!)) ?? askedAt + limitMinutes,
      pastLimit: waitedMinutes > limitMinutes,
    });
  }
  return waits;
}

/**
 * D-566: a referral that asks only community teams. Its tier says how soon first contact is wanted
 * (D-122), not how fast the team must answer, so the ward tier limits never apply to it. One that
 * also asks a ward or an emergency department keeps its tier limit.
 *
 * Read from the copy this desk holds. A sending ward's copy names no team it asked, so the follow-up
 * it typed on the community form says what the referral was. A community team's copy holds only its
 * own line, so the team reads its own reply limit and is never told that a ward was asked too.
 */
export function asksOnlyCommunity(referral: Pick<Referral, "destinations" | "intake">): boolean {
  const open = referral.destinations.filter((arm) => arm.withdrawnAt === undefined);
  const asked = open.length > 0 ? open : referral.destinations;
  if (asked.length === 0) return referral.intake?.needs?.kind === "community";
  return asked.every((arm) => arm.destination.kind === "community_team");
}

/**
 * D-567: what the sending desk is told about a community referral still waiting, worked out from the
 * full record: the time its answer is due, whether only open
 * hours count, and when it turns late: the next opening where the limit runs out just as the team shuts. Never the team or its
 * hours (FD-23). Left out where the desk can work it out itself: no team has hours
 * entered, and the form says community. One an ED sent on has no form, so its desk is always told.
 */
export function communityReplyForSender(referral: Referral, now: Instant, rules: NoReplyRules, dayZero?: Date) {
  if (!asksOnlyCommunity(referral)) return undefined;
  const deskCanTell =
    Object.keys(rules.communityTeamHours ?? {}).length === 0 && referral.intake?.needs?.kind === "community";
  if (deskCanTell) return undefined;
  const waits = referralNoReplyWaits(referral, now, rules, [], dayZero);
  if (waits.length === 0) return undefined;
  const first = waits.reduce((a, b) => (b.dueAt < a.dueAt ? b : a));
  const arm = referral.destinations.find((line) => referralDestinationLabel(line.destination) === first.place);
  const team = arm?.destination.kind === "community_team" ? arm.destination.teamName : undefined;
  const hours = team !== undefined && first.openHoursOnly ? rules.communityTeamHours?.[team] : undefined;
  const opening = hours && dayZero ? nextOpening(hours, first.dueAt, dayZero) : undefined;
  return {
    dueAt: first.dueAt,
    lateFrom: opening === undefined ? first.dueAt : opening,
    openHoursOnly: first.openHoursOnly === true,
  };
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
      dueAt: askedAt + limitMinutes,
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

/** Whether the "ask another ward" line belongs beside this wait: a ward, silent for 4 hours. */
export function noReplyPastSecondAsk(wait: Pick<NoReplyWait, "communityTeam" | "waitedMinutes">): boolean {
  return !wait.communityTeam && wait.waitedMinutes >= SILENT_WARD_SECOND_REMINDER_MINUTES;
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
  const line = `No reply from ${named} for ${waited} ${longest.openHoursOnly ? "in open hours " : ""}(limit ${splitDuration(longest.limitMinutes)})`;
  // The second reminder (4 hours), as on the Waiting board: words only, nothing moves.
  // Q26: never for a community team, whose follow-up another ward cannot give.
  return stuck.some((wait) => noReplyPastSecondAsk(wait)) ? `${line}. ${SILENT_WARD_ANOTHER_WARD_SUGGESTION}` : line;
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
  configuration: NoReplyRules,
  units: readonly Pick<Unit, "id" | "name">[],
  keep: (wait: NoReplyWait) => boolean = () => true,
  dayZero?: Date,
): NoReplyByPlace[] {
  const byPlace = new Map<string, NoReplyByPlace>();
  for (const referral of referrals) {
    for (const wait of referralNoReplyWaits(referral, now, configuration, units, dayZero)) {
      if (!wait.pastLimit || !keep(wait)) continue;
      const row = byPlace.get(wait.place) ?? { place: wait.place, referrals: 0, longestMinutes: 0 };
      row.referrals += 1;
      row.longestMinutes = Math.max(row.longestMinutes, wait.waitedMinutes);
      byPlace.set(wait.place, row);
    }
  }
  return [...byPlace.values()].sort((a, b) => b.longestMinutes - a.longestMinutes || a.place.localeCompare(b.place));
}
