/**
 * SHARED FIGURES — one calculation per figure that more than one screen prints (L1, site review,
 * 12 Oct 2026: "one shared calculation per figure, a noun on every figure").
 *
 * Pure: no React, no browser API. Each export names the figure it is the one source for and the
 * noun that travels with it. `tests/ward-shared-figures.test.ts` pins that the hero, chip, badge
 * and list counts agree on the seed.
 *
 * The other shared figures live beside the data they read and are not restated here:
 * - occupancy (WF-16): `wardOccupiedBeds` / `wardBedsInUse` / `wardBedUseFigures` (`ward-occupancy.ts`) —
 *   Occupied / On the ward vs In use (Occupied + Pulled); percentage always uses In use;
 * - beds freeing today vs forecast discharges (WF-16): `bedsFreeingTodayTotal` (over `releasesFreeingToday`)
 *   vs forecast next-24h sources (`capacity-derivations.ts` / `beds-forecast-sources.ts`); both
 *   "freeing today" and "ready by <shift end>" count releases through `isExpectedToFree` below;
 * - ready vs spare that fit (WF-16): `readyBedsNow` / `totalReadyBedsNow` vs `bedKindGaps(...).gap`
 *   (`ward-bed-states.ts` / `capacity-derivations.ts`);
 * - tasks and act now: `taskItems`, `activeTaskItems`, `activeActNowItems` (`ward-act-now-items.ts`);
 * - beds ready now: `wardNavCounts(...).capacity` (`ward-nav-counts.ts`);
 * - since you looked: `changesSinceLastLook` / `changesSinceInstant` (`coordinator/since-last-look.ts`).
 */
import { CLINICAL_VALUES } from "@/components/ward-management/ward-clinical-values";
import type { Instant } from "@/components/ward-management/ward-clock";
import { edJourneySummaries, edOpenSummaries } from "@/components/ward-management/ed/ed-home-derivations";
import {
  acceptedInEdOfService,
  acceptedNotPulledInEd,
  type AcceptedAwaitingPull,
} from "@/components/ward-management/ward-accepted-awaiting-pull";
import { isOpen } from "@/components/ward-management/ward-derivations";
import { isEdOriginJourney, isWaitingInEd, recordedEdDeparture } from "@/components/ward-management/ward-ed-presence";
import { HEALTH_SERVICES, type HealthService, type Movement } from "@/components/ward-management/ward-model";
import {
  OVERDUE_AFTER_ANY_TIER_MINUTES,
  OVERDUE_AFTER_MINUTES_BY_TIER,
} from "@/components/ward-management/ward-operational-defaults";

/**
 * WAITING — people physically in an emergency department awaiting a bed (`isWaitingInEd`), by the
 * health service that runs the department. The noun is "waiting". Transit, recorded
 * departures/outcomes and ward-origin transfers are excluded. The menu's Waiting badge,
 * Waiting's own title and physical ED tiles read this. `byService` adds up to the total: a person
 * waits in exactly one department. The header's service picker counts who Waiting lists under each
 * service instead (`waitingByServiceChoice`, N-25). Somebody already on the road to a ward is not waiting; see `waitingSplit` below.
 */
export type WaitingFigure = {
  total: number;
  byService: ReadonlyMap<HealthService, number>;
};

export function waitingInEds(
  movements: readonly Movement[],
  now: Instant,
  accepted: readonly AcceptedAwaitingPull[] = [],
): WaitingFigure & { people: readonly Movement[]; acceptedNotPulled: number } {
  const byService = new Map<HealthService, number>(HEALTH_SERVICES.map((service) => [service, 0]));
  // Item 5 (count breakdown): the people are the figure; the total is their number, never a second sum.
  const people: Movement[] = [];
  for (const summary of edOpenSummaries(movements, now)) {
    people.push(...summary.open);
    byService.set(summary.service, (byService.get(summary.service) ?? 0) + summary.open.length);
  }
  // FLOW-1: people in an ED whose accepting ward has not pulled the bed are waiting too.
  const edAccepted = acceptedNotPulledInEd(accepted);
  for (const service of HEALTH_SERVICES) {
    byService.set(service, (byService.get(service) ?? 0) + acceptedInEdOfService(edAccepted, service));
  }
  const extra = HEALTH_SERVICES.reduce((sum, service) => sum + acceptedInEdOfService(edAccepted, service), 0);
  return { total: people.length + extra, byService, people, acceptedNotPulled: extra };
}

/**
 * WAITED OVER A LIMIT — an open journey whose person is still in an ED (`isWaitingInEd`) and has
 * waited at least `minutes` since it opened. Waiting's "Over 8h" and "Over 24h" and Movements' "Over
 * 8h" and "Past 24h" pills all read this (NA2-10 and NA3-03, audits 24 and 26 Oct 2026): Movements
 * used to count every open journey for "Over 8h", so it read 19 against Waiting's 15.
 */
export function inEdOver(movement: Movement, now: Instant, minutes: number): boolean {
  return isOpen(movement) && isWaitingInEd(movement) && edWaitPast(movement, now, minutes);
}

/**
 * Item 2 (30 Nov 2026 rulings): when the ED wait clock starts, the recorded ED arrival. A journey
 * that started at an ED with no arrival time recorded (`Movement.edArrivalNotRecorded`) has no
 * start: undefined, never `openedAt` (the raise time) dressed as arrival. Every seeded and older
 * record's `openedAt` is its ED arrival.
 */
export function edWaitStart(movement: Pick<Movement, "openedAt" | "edArrivalNotRecorded">): Instant | undefined {
  return movement.edArrivalNotRecorded ? undefined : movement.openedAt;
}

/** The words a row shows in place of an in-ED wait when no ED arrival time is recorded (item 2). */
export const ED_ARRIVAL_NOT_RECORDED = "ED arrival time not recorded";

/**
 * Whether the ED wait has reached `minutes` (24 hours, 8 hours, the access target). False when no
 * ED arrival time is recorded: such a person is never shown past a wait limit (item 2, the D-210
 * item 4 pattern). The one test every "over 24h" figure and row reads.
 */
export function edWaitPast(
  movement: Pick<Movement, "openedAt" | "edArrivalNotRecorded">,
  now: Instant,
  minutes: number,
): boolean {
  const start = edWaitStart(movement);
  return start !== undefined && Math.max(0, now - start) >= minutes;
}

/**
 * WAIT CLOCKS (WF-02, Josh 5 Nov 2026): "waiting" means TIME SINCE REFERRAL, and that is the main
 * figure everywhere a wait is shown. Time in the department is a separate figure that always
 * carries the words "in ED". These two are the only clocks a screen reads, so two screens never
 * print different waits for one person under the same word.
 *
 * `minutesSinceReferral` is undefined when no referral time is recorded: it never falls back to
 * `openedAt` (see `Movement.referredAt`), so a screen shows the in-ED figure, labelled, instead.
 */
export function minutesSinceReferral(movement: Pick<Movement, "referredAt">, now: Instant): number | undefined {
  return movement.referredAt === undefined ? undefined : Math.max(0, now - movement.referredAt);
}

/**
 * Time in the department, counted up from the recorded ED arrival (`edWaitStart`). Always labelled
 * "in ED" where printed. Undefined when no ED arrival time is recorded: the row shows
 * `ED_ARRIVAL_NOT_RECORDED` instead (item 2, 30 Nov 2026 rulings).
 */
export function minutesInEd(
  movement: Pick<Movement, "openedAt" | "edArrivalNotRecorded">,
  now: Instant,
): number | undefined {
  const start = edWaitStart(movement);
  return start === undefined ? undefined : Math.max(0, now - start);
}

/**
 * Time in the department up to `end` (the departure, or now), from the recorded ED arrival.
 * Undefined when no ED arrival time is recorded (item 2c): the row shows `ED_ARRIVAL_NOT_RECORDED`.
 */
export function minutesInEdUntil(
  movement: Pick<Movement, "openedAt" | "edArrivalNotRecorded">,
  end: Instant,
): number | undefined {
  const start = edWaitStart(movement);
  return start === undefined ? undefined : Math.max(0, end - start);
}

/**
 * Review 20 Dec 2026 (ED desk, demo and live): ONE in-ED time for a person on a journey, the one the
 * ED board's row prints. It counts from the recorded ED arrival and stops at the recorded departure
 * (collected, moving or left), so a person in transit never keeps counting up as "in ED" on Find
 * after the board has stopped. Undefined when no ED arrival time is recorded (item 2c, D-296).
 */
export function minutesInEdToDeparture(
  movement: Pick<Movement, "openedAt" | "edArrivalNotRecorded" | "leftDepartmentAt" | "transport"> &
    Partial<Pick<Movement, "stageChanges">>,
  now: Instant,
): number | undefined {
  return minutesInEdUntil(movement, Math.min(now, recordedEdDeparture(movement) ?? now));
}

/**
 * The in-ED wait as words, formatted by the screen's own duration style, or
 * `ED_ARRIVAL_NOT_RECORDED` when no ED arrival time is recorded. Never "0 min" for an unknown
 * arrival (item 2c, D-296). It stops at the recorded departure (N-10, 26 Dec 2026).
 */
export function inEdWaitText(
  movement: Parameters<typeof minutesInEdToDeparture>[0],
  end: Instant,
  format: (minutes: number) => string,
): string {
  const minutes = minutesInEdToDeparture(movement, end);
  return minutes === undefined ? ED_ARRIVAL_NOT_RECORDED : format(minutes);
}

/**
 * Register item REG-18: the wait as words on Waiting, Legal forms and Handover. It stops at the
 * recorded departure, as the ED board does, and then says the person has left the ED.
 */
export function edWaitWords(
  movement: Movement,
  now: Instant,
  format: (minutes: number) => string,
  inEd: (minutes: number) => string = format,
): string {
  const minutes = minutesInEdToDeparture(movement, now);
  if (minutes === undefined) return ED_ARRIVAL_NOT_RECORDED;
  return recordedEdDeparture(movement) === undefined ? inEd(minutes) : `${LEFT_ED_WAIT} ${format(minutes)}`;
}

/** The words before a wait that stopped when the person left the ED. */
export const LEFT_ED_WAIT = "In transit, was in ED";

/** Whether a handover row's figure is a wait still running, so it may say "waiting". */
export function isWaitingFigure({ movement }: { movement: Movement }): boolean {
  return edWaitStart(movement) !== undefined && recordedEdDeparture(movement) === undefined;
}

/** Sorts people still in an ED ahead of those already on their way (REG-18). */
export function leftEdLast(a: Movement, b: Movement): number {
  return Number(recordedEdDeparture(a) !== undefined) - Number(recordedEdDeparture(b) !== undefined);
}

/** The longest recorded in-ED wait among `movements`, each stopped at its departure (N-10). No arrival is left out. */
export function longestInEd(
  movements: readonly Parameters<typeof minutesInEdToDeparture>[0][],
  now: Instant,
): number | undefined {
  const waits = movements.map((movement) => minutesInEdToDeparture(movement, now)).filter((wait) => wait !== undefined);
  return waits.length === 0 ? undefined : Math.max(...waits);
}

/**
 * Mechanism review item 9 (D-330): "Longest in ED", the longest recorded wait among open journeys
 * whose person is still in an ED (`isWaitingInEd`). In transit and no recorded arrival are left out.
 */
export function longestWaitingInEd(movements: readonly Movement[], now: Instant): number | undefined {
  return longestInEd(openEdJourneys(movements, now).people.filter(isWaitingInEd), now);
}

/** All ED-origin journeys remain open during transport; this is not physical ED occupancy. */
export function openEdJourneys(
  movements: readonly Movement[],
  now: Instant,
  accepted: readonly AcceptedAwaitingPull[] = [],
): WaitingFigure & { stillInEd: number; inTransit: number; people: readonly Movement[]; acceptedNotPulled: number } {
  const byService = new Map<HealthService, number>(HEALTH_SERVICES.map((service) => [service, 0]));
  // Item 5 (count breakdown): the journeys are the figure; the total is their number.
  const people: Movement[] = [];
  let stillInEd = 0;
  let inTransit = 0;
  for (const summary of edJourneySummaries(movements, now)) {
    people.push(...summary.open);
    stillInEd += summary.stillInEd;
    inTransit += summary.inTransit;
    byService.set(summary.service, (byService.get(summary.service) ?? 0) + summary.open.length);
  }
  // FLOW-1: accepted, bed not pulled, in an ED: still in the department, so Waiting counts them.
  const edAccepted = acceptedNotPulledInEd(accepted);
  for (const service of HEALTH_SERVICES) {
    byService.set(service, (byService.get(service) ?? 0) + acceptedInEdOfService(edAccepted, service));
  }
  return {
    total: people.length + edAccepted.length,
    stillInEd: stillInEd + edAccepted.length,
    inTransit,
    byService,
    people,
    acceptedNotPulled: edAccepted.length,
  };
}

/** "35 waiting", "none waiting": the picker's words, so the noun never leaves the number. */
export function waitingText(count: number): string {
  return count > 0 ? `${count} waiting` : "none waiting";
}

/**
 * WAITING AND THE REST OF A LIST (overall review, 20 Oct 2026: one meaning per label). Home's
 * queue, Waiting, Movements and an ED's psychiatry board each list more people than "waiting"
 * counts: a person already on the road to a ward is still on those lists but is no longer waiting
 * in a department. So "waiting" keeps the one meaning above, and a list that holds more says what
 * the others are, in these words, so its figures add up on screen ("62 waiting in ED, 8 in transit"
 * over a list of 70).
 *
 * Counting only: nothing here orders, ranks or hides anybody.
 */
type NotWaitingReason =
  | "in_transit"
  | "ward_transfer"
  | "community_origin"
  | "for_discharge"
  | "for_follow_up"
  | "other_ending"
  | "withdrawn";

const NOT_WAITING_REASONS: readonly NotWaitingReason[] = [
  "in_transit",
  "ward_transfer",
  "community_origin",
  "for_discharge",
  "for_follow_up",
  "other_ending",
  "withdrawn",
];

const NOT_WAITING_WORDS: Record<NotWaitingReason, string> = {
  in_transit: "in transit",
  ward_transfer: "moving between wards",
  community_origin: "from community",
  for_discharge: "for discharge",
  for_follow_up: "for community follow-up or assessment",
  // Q3 (D-330): medical bed, another hospital, left before being seen, died. Never "withdrawn".
  other_ending: "other ED ending",
  withdrawn: "withdrawn",
};

/**
 * Why a listed person is not counted as waiting, or `null` when they are. A ward transfer never
 * waited in a department; a recorded ED outcome means no bed is being sought; a closed record that
 * is still listed is a department's own withdrawal (the ED board keeps those); anybody else who is
 * not waiting has left the department or is on the road.
 */
function notWaitingReason(movement: Movement): NotWaitingReason | null {
  if (isWaitingInEd(movement)) return null;
  if (movement.sourceAdmissionId !== undefined) return "ward_transfer";
  if (!isEdOriginJourney(movement)) return "community_origin";
  if (movement.edOutcome === "for_discharge") return "for_discharge";
  if (movement.edOutcome === "for_community_follow_up") return "for_follow_up";
  if (movement.edOutcome !== undefined) return "other_ending";
  if (movement.closure) return "withdrawn";
  return "in_transit";
}

/** Same ED transit population as the board and Waiting headline. */
export function isEdInTransit(movement: Movement): boolean {
  return notWaitingReason(movement) === "in_transit";
}

export type WaitingSplit = {
  /** Everybody on the list. */
  listed: number;
  /** Of those, waiting in ED (`isWaitingInEd`): the people every "waiting" figure counts. */
  waiting: number;
  /** The rest, by why they are not waiting. Adds up to `listed - waiting`. */
  notWaiting: Record<NotWaitingReason, number>;
};

/** Split the caller's list into waiting and the rest. The list itself is not changed. */
export function waitingSplit(listed: readonly Movement[]): WaitingSplit {
  const notWaiting: Record<NotWaitingReason, number> = {
    in_transit: 0,
    ward_transfer: 0,
    community_origin: 0,
    for_discharge: 0,
    for_follow_up: 0,
    other_ending: 0,
    withdrawn: 0,
  };
  let waiting = 0;
  for (const movement of listed) {
    const reason = notWaitingReason(movement);
    if (reason === null) waiting += 1;
    else notWaiting[reason] += 1;
  }
  return { listed: listed.length, waiting, notWaiting };
}

/** Every open movement (`isOpen`): the people Home's queue, Waiting and Movements list. */
export function openJourneySplit(movements: readonly Movement[]): WaitingSplit {
  return waitingSplit(movements.filter(isOpen));
}

type NotWaitingFigure = { reason: NotWaitingReason; count: number; words: string };

/** The rest of the list, in a fixed order, non-zero parts only: `[{ count: 8, words: "in transit" }]`. */
function notWaitingFigures(split: WaitingSplit): NotWaitingFigure[] {
  return NOT_WAITING_REASONS.filter((reason) => split.notWaiting[reason] > 0).map((reason) => ({
    reason,
    count: split.notWaiting[reason],
    words: NOT_WAITING_WORDS[reason],
  }));
}

/** The same in words: `["8 in transit"]`, or `[]` when everybody on the list is waiting. */
export function notWaitingParts(split: WaitingSplit): string[] {
  return notWaitingFigures(split).map((figure) => `${figure.count} ${figure.words}`);
}

/**
 * The rest as one short phrase to sit beside a "waiting" figure: "8 more in transit", or "9 more:
 * 8 in transit, 1 moving between wards". `null` when everybody on the list is waiting.
 */
export function notWaitingMoreText(split: WaitingSplit): string | null {
  const figures = notWaitingFigures(split);
  if (figures.length === 0) return null;
  if (figures.length === 1) return `${figures[0]!.count} more ${figures[0]!.words}`;
  const total = figures.reduce((sum, figure) => sum + figure.count, 0);
  return `${total} more: ${notWaitingParts(split).join(", ")}`;
}

/**
 * OVERDUE BY TIER — the one tier-due rule (L4). Settings shows it ("Tier 1 overdue after 1h") and
 * the Referrals board applies it; every overdue marker on a waiting person reads it from here:
 * overdue once the wait reaches the tier's window, or the any-tier ceiling, whichever is sooner.
 * An unrecorded tier takes tier 3's window (D-187, F-30: kept as it is; it reads "Tier not recorded").
 */
export function tierOverdueAfterMinutes(urgency: number | undefined): number {
  const tier: 1 | 2 | 3 = urgency === 1 || urgency === 2 ? urgency : 3;
  return Math.min(OVERDUE_AFTER_MINUTES_BY_TIER[tier], OVERDUE_AFTER_ANY_TIER_MINUTES);
}

/** Whether a wait of `waitedMinutes` is past its tier's window. */
export function isTierOverdue(urgency: number | undefined, waitedMinutes: number): boolean {
  return waitedMinutes >= tierOverdueAfterMinutes(urgency);
}

/** The words for the rule, for notes and titles: "Overdue after T1 1 h, T2 4 h, T3 24 h". */
export function tierOverdueRuleText(): string {
  const hours = (tier: 1 | 2 | 3) => `${tierOverdueAfterMinutes(tier) / 60} h`;
  return `Overdue after T1 ${hours(1)}, T2 ${hours(2)}, T3 ${hours(3)}`;
}

/**
 * TIER 1 (P002, Josh 27 Oct 2026): every open journey (`isOpen`) at urgency tier 1, in transit
 * included. Home's Tier 1 chip and highlight and Movements' "Tier 1 now" read this, so the screens
 * print one count. The label says what it counts: "Tier 1 open movements" (Q262).
 */
export function isTierOneOpen(movement: Movement): boolean {
  return isOpen(movement) && movement.urgency === 1;
}

/** When a tier's window starts to show "due soon": an hour before it ends, or halfway for a short window. */
export function tierDueSoonAfterMinutes(urgency: number | undefined): number {
  const overdue = tierOverdueAfterMinutes(urgency);
  return overdue - Math.min(CLINICAL_VALUES.tierDueSoonLead.value, overdue / 2);
}

/** The words for a journey with no referral time, where its tier wait would show (audit M5). */
export const REFERRAL_TIME_NOT_RECORDED = "Referral time not recorded";

/**
 * THE TIER WAIT, COUNTED FROM REFERRAL (audit M5, ruling 4, D-210 (Josh, 14 Nov 2026)). The values
 * register words the tier windows as "Tier N referral shown as overdue after…", and the Referrals
 * board has always counted them from the referral, so every tier marker on a journey (Home's Overdue
 * waits, the queue rows and their "late" count, the placement drawer, the shortlist and the patient
 * page) counts from `Movement.referredAt` too, through `minutesSinceReferral` (WF-02). Time in the
 * department never stands in for it: with no referral time recorded the wait is `recorded: false`,
 * and a screen says `REFERRAL_TIME_NOT_RECORDED` instead of marking it overdue. No value changes.
 */
export type TierWait =
  | { readonly recorded: false }
  | {
      readonly recorded: true;
      /** Minutes since the referral. */
      readonly waited: number;
      /** The tier's window and its "due soon" point, in minutes from the referral. */
      readonly overdueAfter: number;
      readonly dueSoonAfter: number;
      readonly overdue: boolean;
      readonly dueSoon: boolean;
    };

/** The fields a tier wait reads; a page with no tier recorded passes `urgency: undefined` (tier 3's window). */
type TierWaitSource = Pick<Movement, "referredAt"> & { readonly urgency?: number | undefined };

export function tierWaitFromReferral(movement: TierWaitSource, now: Instant): TierWait {
  const waited = minutesSinceReferral(movement, now);
  if (waited === undefined || !Number.isFinite(waited)) return { recorded: false };
  const overdueAfter = tierOverdueAfterMinutes(movement.urgency);
  const dueSoonAfter = tierDueSoonAfterMinutes(movement.urgency);
  const overdue = isTierOverdue(movement.urgency, waited);
  return { recorded: true, waited, overdueAfter, dueSoonAfter, overdue, dueSoon: !overdue && waited >= dueSoonAfter };
}

/** Past its tier's window counted from referral; never true without a recorded referral time. */
export function isTierOverdueFromReferral(movement: TierWaitSource, now: Instant): boolean {
  const wait = tierWaitFromReferral(movement, now);
  return wait.recorded && wait.overdue;
}

/**
 * OVERDUE WAITS (P002): an open journey whose person is still in an ED (`isWaitingInEd`) and whose
 * referral has waited past its tier's window (`isTierOverdueFromReferral`, audit M5). Somebody
 * already on the road is not a wait, and a journey with no referral time is not counted.
 */
export function inEdTierOverdue(movement: Movement, now: Instant): boolean {
  return isOpen(movement) && isWaitingInEd(movement) && isTierOverdueFromReferral(movement, now);
}

/**
 * P003: a chip narrowed to one ED's journeys says so, by the site's short name: "Tier 1, RPH only".
 * Without a chosen ED the chip keeps its own label.
 */
function scopedChipLabel(label: string, scopedLabel: string, siteShort: string | undefined): string {
  return siteShort ? `${scopedLabel}, ${siteShort} only` : label;
}

/**
 * P032 (Josh 27 Oct 2026): a ward has accepted and the patient is still waiting for the bed to be
 * pulled. That step is the coordinator's ("Waiting on you" on Waiting, "Pull the bed" on Movements,
 * "State bed desk" on Patients), so Handover names the coordinator too, whatever owner the record holds.
 */
export function coordinatorOwnsAcceptedAwaitingBed(movement: Movement): boolean {
  return isOpen(movement) && movement.stage === "accepted_awaiting_bed" && movement.acceptedUnitId !== undefined;
}

/** P002/P003: Home's two highlight chips, counted with the shared rules and labelled for the chosen ED. */
export function homeChipFigures(queue: readonly Movement[], now: Instant, siteShort: string | undefined) {
  return {
    overdueInQueue: queue.filter((movement) => inEdTierOverdue(movement, now)).length,
    tierOneInQueue: queue.filter(isTierOneOpen).length,
    overdueLabel: scopedChipLabel("Overdue waits", "Overdue waits", siteShort),
    tierOneLabel: scopedChipLabel("Tier 1 open movements", "Tier 1", siteShort),
  };
}

/** P028 (Josh 27 Oct 2026): the beds figure counts beds statewide against this desk's admissions. */
export const BEDS_READY_SCOPED_TITLE = "Beds ready statewide (your desk's admissions)";

/** A16-05: the release rule lives in a leaf module (`ward-releases-expected-to-free.ts`) and is re-exported here. */
export {
  isExpectedToFree,
  isFreeingToday,
  isHeldUpToday,
  isLeavingToday,
  releasesExpectedToFree,
} from "@/components/ward-management/ward-releases-expected-to-free";

/** Item 2 (D-296): when the bed request was made, apart from the ED clock start. A leaf module, re-exported. */
export { requestMadeAt } from "@/components/ward-management/ward-ed-arrival-time";
