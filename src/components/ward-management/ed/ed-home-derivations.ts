// src/components/ward-management/ed/ed-home-derivations.ts
import { minutesUntil, type Instant } from "@/components/ward-management/ward-clock";
import {
  edInpatientWaitEnd,
  isEdOriginJourney,
  isWaitingInEd,
  recordedEdDeparture,
} from "@/components/ward-management/ward-ed-presence";
import { isOpen } from "@/components/ward-management/ward-derivations";
import { isDetained } from "@/components/ward-management/ward-legal-meaning";
import { stageCopy } from "@/components/ward-management/ward-stage-copy";
import { ED_TREND_SPAN_MINUTES, ED_TREND_STEP_MINUTES } from "@/components/ward-management/ward-operational-defaults";
import {
  type EmergencyDepartment,
  type HealthService,
  type LegalStatus,
  type Movement,
  type MovementStage,
} from "@/components/ward-management/ward-model";
import { allEmergencyDepartments, siteByCode } from "@/components/ward-management/ward-sites";

/**
 * ⚠️ THE POPULATION THIS SCREEN COUNTS IS MOVEMENTS, NEVER REFERRALS — RULED, NOT GUESSED.
 *
 * The ED hub (`ed-screen.tsx`, one department at a time) was found counting REFERRALS raised
 * from a department — each row one referral addressed to it — while this screen counted
 * MOVEMENTS: a person's own open journey from an emergency department toward a psychiatric bed
 * (`Movement.originEdId`, `Movement.openedAt`, `isOpen`). **Those are different populations and
 * they disagreed on the same day for the same department** — a movement can exist with no
 * referral yet raised, and a referral can exist for someone no movement has been opened for.
 *
 * **Owner ruling, 2026-09-04: the population is the patient physically present, awaiting a bed —
 * the movement-based set — and the ED hub is being told the same, so the two screens agree by
 * construction rather than by fixture.** The reason given is clinical: "waiting for a psychiatric
 * bed" describes a person in a department, not a piece of paperwork, and a patient can be waiting
 * before any referral exists — the worst case this screen exists to surface, not an edge case. A
 * referral-keyed view has no row to hang that on. So a movement is the unit.
 *
 * ⚠️ **The ruling's first draft went on to say referral state — including its absence — becomes
 * an attribute of that person's row. That clause was corrected the same day: see the note on
 * "NOBODY IS LOOKING FOR A BED" below, which is why this screen counts NOTHING about
 * `referredUnitIds` or `declines`.**
 *
 * Every count on this screen is captioned with that population explicitly, in words, on every
 * panel that carries one (see `ed-home.tsx`/`ed-service-bands.tsx` and
 * `tests/ward-ed-home.dom.test.tsx`'s population-wording assertions) — precisely so a reader who
 * clicks through to a department's own hub is never surprised by a different number with no
 * explanation.
 */
export const ED_HOME_POPULATION_NOTE =
  "Every number on this screen counts the patient physically present in the department, awaiting an inpatient bed — never a referral raised for them. Counts exclude ward-origin transfers, people already collected or in transit, and recorded discharge or community outcomes. The department's psychiatry board separately retains movements it is still accountable for, including transit. A patient can be waiting before any referral exists, so this is deliberately never a referral count.";

/**
 * "Detained under the Act": the named `isDetained` rule in `ward-legal-meaning.ts` (D-186 item 4,
 * D-187 item 3). Detained awaiting examination or an involuntary inpatient. "Voluntary" carries no
 * authority, and "Referred for psychiatric examination" is a referral for assessment that has not
 * yet resulted in detention, so it stays out of every detained count. Kept under this name for the
 * screens that already import it.
 */
export function isDetainedUnderTheAct(legalStatus: LegalStatus): boolean {
  return isDetained(legalStatus);
}

/**
 * The one "under a form" rule for every screen (Home's ED strip, the ED desk and the bed-meeting TV).
 * A person counts when a legal form is recorded, or when their legal status says they are held under
 * the Act even though no form has been entered yet. Before this, Home used both tests and the ED desk
 * used the form alone, so Armadale read 15 on Home and 13 on the desk (the two "Involuntary inpatient"
 * rows with no form). Voluntary and "Referred for psychiatric examination" people still count only
 * when a form is on record (P3-2, 17 Sept 2026: a voluntary patient is never "under a form").
 */
export function isUnderAForm(movement: Pick<Movement, "legalForm" | "legalStatus">): boolean {
  return movement.legalForm !== undefined || isDetainedUnderTheAct(movement.legalStatus);
}

/**
 * ⚠️ THIS SCREEN DELIBERATELY DOES NOT COUNT "NOBODY IS LOOKING FOR A BED" — CORRECTED RULING,
 * 2026-09-04, AND IT IS A FINDING, NOT A STYLE CHOICE.
 *
 * A first draft of this screen counted `referredUnitIds.length === 0 && declines.length > 0` as
 * "declined by every ward, nobody now looking" — mirroring `handoverSnapshot`'s own
 * `declinedByAll` group in `ward-derivations.ts`. That predicate is real and correctly grounded
 * (WF-009 in `ward-movements.ts` is a genuine, hand-authored case of it), but the SAME shape of
 * claim was independently found broken one field over: `Movement.referralId`, read through
 * `referralForMovement`, is unset on every one of the twenty hand-seeded movements, so a screen
 * trusting its absence to mean "nobody has raised a referral" would report that for every patient
 * everywhere — a maximum-urgency claim, entirely fabricated, with every value honestly derived and
 * every test green.
 *
 * The ruling generalises rather than special-cases the one broken field: **an absence that could
 * mean "genuinely nobody is looking" OR "this record predates the field" OR "not yet actioned"
 * renders identically, and only the first is clinical.** This screen cannot tell those apart for
 * `referredUnitIds`/`declines` any more confidently than for `referralId` — most of
 * `routineMovements()`'s generated bulk never touches either field, so an aggregate "nobody
 * looking" figure here would be true for a handful of deliberately-authored fixture rows and
 * silent (not zero — MISSING) for everything else, which reads as "mostly fine" rather than
 * "not measured." **So: no figure, chip or banner anywhere on this screen claims that nobody is
 * looking for a bed, or counts a movement toward any total on that basis.** A movement's
 * `referredUnitIds` and `declines` are not read by this module at all. The owner has separately
 * been given this as a finding — whether the system CAN reliably say "nobody is looking for a
 * bed" is a data-gap question for him, not a design one this screen may answer in the meantime.
 */

/** Elapsed minutes since a movement opened, clamped at zero — a movement authored with a future
 *  `openedAt` must never surface as a negative wait. Mirrors `edPressure`'s own clamp exactly. */
/** Each journey stage in the words an ED board uses. Shared by the ED index and the ED TV view. */
export const ED_STAGE_LABELS: Record<MovementStage, string> = {
  placement_requested: "No bed yet",
  destination_review: "No bed yet, ward reviewing",
  accepted_awaiting_bed: "Accepted, no bed yet",
  pulled: "Bed pulled",
  // REG-24 (26 Dec 2026): the shared stage words, so one move reads the same on every desk.
  handover_ready: stageCopy.handover_ready.label,
  moving: stageCopy.moving.label,
  arrived: "Arrived",
};
/** Audit 24-4 NA2-04 (Josh, 24 Oct 2026): "Bed held" splits into these two, in Movements' words. */
export const ED_ACCEPTED_NO_BED_STAGES: readonly MovementStage[] = ["accepted_awaiting_bed"];
export const ED_BED_PULLED_STAGES: readonly MovementStage[] = ["pulled"];
export const ED_SPLIT_HELD_LABELS = { acceptedNoBed: "Accepted, no bed yet", bedPulled: "Bed pulled" } as const;
/** A bed is accepted or pulled for them: both of the above, kept until the ED screens show the split. */
export const ED_HELD_STAGES: readonly MovementStage[] = [...ED_ACCEPTED_NO_BED_STAGES, ...ED_BED_PULLED_STAGES];
/** On their way out of the department. */
export const ED_LEAVING_STAGES: readonly MovementStage[] = ["handover_ready", "moving"];

/** Minutes the movement has been open: its "waiting" figure. For a request raised with no ED
 *  arrival time recorded (item 2c) this is the time since the request, never an ED wait. */
export function elapsedOpenMinutes(movement: Pick<Movement, "openedAt">, now: Instant): number {
  return Math.max(0, minutesUntil(now, movement.openedAt));
}

/**
 * Minutes since the recorded ED arrival, or undefined when no ED arrival time is recorded
 * (item 2c, D-296). Every ED-arrival measure reads this: the access target, the longest ED wait,
 * "over 24h". Such a person is never counted past a wait limit (the D-210 item 4 pattern).
 * Kept here rather than importing `minutesInEd`, because ward-shared-figures imports this module.
 */
export function edArrivalElapsedMinutes(
  movement: Pick<Movement, "openedAt" | "edArrivalNotRecorded">,
  now: Instant,
): number | undefined {
  return movement.edArrivalNotRecorded ? undefined : elapsedOpenMinutes(movement, now);
}

/** The longest recorded ED wait among `movements`, 0 when none has an arrival recorded. */
function longestRecordedEdWait(movements: readonly Movement[], now: Instant): number {
  const waits = movements.map((movement) => edArrivalElapsedMinutes(movement, now) ?? 0);
  return waits.length ? Math.max(...waits) : 0;
}

export type EdSummary = {
  ed: EmergencyDepartment;
  service: HealthService;
  siteName: string;
  /** The open movements this summary was computed from, kept so a caller (the hero patient
   *  list, if one is ever added) never has to re-filter the network to get back to them. */
  open: Movement[];
  waiting: number;
  longestWaitMinutes: number;
  detained: number;
  pastAccessTarget: number;
  /** Both at once — detained under the Act AND past the department's own access target. A real,
   *  compounding constraint (an authorised bed is already the narrower search, and now urgent
   *  too), never an aggregate across unlike quantities: it shares its denominator (this
   *  department's own `waiting`) with every other patient-count tile on this screen. */
  detainedAndPastAccessTarget: number;
};

function healthServiceOf(ed: EmergencyDepartment): HealthService {
  const site = siteByCode(ed.siteCode);
  if (!site) throw new Error(`ed-home-derivations: no site found for code ${ed.siteCode}`);
  return site.service;
}

function siteNameOf(ed: EmergencyDepartment): string {
  const site = siteByCode(ed.siteCode);
  if (!site) throw new Error(`ed-home-derivations: no site found for code ${ed.siteCode}`);
  return site.name;
}

/**
 * The access-target-INDEPENDENT half of `EdSummary` — everything computable from `movements` and
 * `now` alone, with no opinion on what counts as "past target". Split out Task 6 of the
 * audit-wiring plan (2026-09-16) so a caller that never reads `pastAccessTarget`/
 * `detainedAndPastAccessTarget` (`edPressure` in `ward-pressure.ts`, `PressureStrip`) is not forced
 * to supply a target it has no use for.
 */
export type EdOpenSummary = Omit<EdSummary, "pastAccessTarget" | "detainedAndPastAccessTarget">;

/**
 * One summary per real emergency department (`allEmergencyDepartments()` — the ED collection
 * itself, never a walk over hospitals, which would silently drop Joondalup and Peel, the two
 * sites with an ED and no inpatient ward). Every count is derived from `movements`; nothing here
 * is a literal.
 */
export function edOpenSummaries(movements: readonly Movement[], now: Instant): EdOpenSummary[] {
  return allEmergencyDepartments().map((ed) => {
    const open = movements.filter((movement) => isWaitingInEd(movement) && movement.originEdId === ed.id);
    return {
      ed,
      service: healthServiceOf(ed),
      siteName: siteNameOf(ed),
      open,
      waiting: open.length,
      longestWaitMinutes: longestRecordedEdWait(open, now),
      detained: open.filter((movement) => isDetainedUnderTheAct(movement.legalStatus)).length,
    };
  });
}

export type EdJourneySummary = EdOpenSummary & { stillInEd: number; inTransit: number };

/** Open ED-origin journeys retain ED accountability through transport until arrival.
 * Physical waits and their historical charts continue to use edOpenSummaries/edWaitingSeries.
 * Still-in-ED presence includes recorded ED outcomes, unlike the narrower inpatient-bed wait.
 * Ward transfers and community origins never enter this population.
 */
export function edJourneySummaries(movements: readonly Movement[], now: Instant): EdJourneySummary[] {
  return allEmergencyDepartments().map((ed) => {
    const open = movements.filter(
      (movement) => isOpen(movement) && isEdOriginJourney(movement) && movement.originEdId === ed.id,
    );
    const stillInEd = open.filter(
      (movement) => movement.stage !== "moving" && recordedEdDeparture(movement) === undefined,
    ).length;
    return {
      ed,
      service: healthServiceOf(ed),
      siteName: siteNameOf(ed),
      open,
      waiting: open.length,
      stillInEd,
      inTransit: open.length - stillInEd,
      longestWaitMinutes: longestRecordedEdWait(open, now),
      detained: open.filter((movement) => isDetainedUnderTheAct(movement.legalStatus)).length,
    };
  });
}

/**
 * `edOpenSummaries` plus the two access-target-dependent counts. `accessTargetMinutes` is
 * REQUIRED, no default: a default here is exactly the "optional argument whose absence produces a
 * plausible answer" shape `edPressure`'s own doc comment (`ward-pressure.ts`) already warns
 * against for `movements` — a caller that forgot to pass the coordinator-configured target would
 * silently get one, and the whole point of Task 6 is that no read site can do that any more.
 */
export function edHomeSummaries(
  movements: readonly Movement[],
  now: Instant,
  accessTargetMinutes: number,
): EdSummary[] {
  return edOpenSummaries(movements, now).map((summary) => {
    const past = summary.open.map((movement) => {
      const minutes = edArrivalElapsedMinutes(movement, now);
      return minutes !== undefined && minutes >= accessTargetMinutes;
    });
    return {
      ...summary,
      pastAccessTarget: past.filter(Boolean).length,
      detainedAndPastAccessTarget: summary.open.filter(
        (movement, index) => isDetainedUnderTheAct(movement.legalStatus) && past[index],
      ).length,
    };
  });
}

/** The single longest-open movement network-wide, with the department it belongs to — never a
 *  per-department maximum, because the totals strip's "Longest single wait" names ONE patient at
 *  ONE department, not each department's own worst case. Computed inline by `edHomeTotals`,
 *  which is the only caller and needs `now` to do it. */
type NetworkLongestWait = { movement: Movement; summary: EdSummary; waitMinutes: number };

export type EdHomeTotals = {
  waiting: number;
  detained: number;
  detainedAndPastAccessTarget: number;
  departmentsPastAccessTarget: EdSummary[];
  longestWait?: NetworkLongestWait;
};

export function edHomeTotals(summaries: readonly EdSummary[], now: Instant): EdHomeTotals {
  let longestWait: NetworkLongestWait | undefined;
  for (const summary of summaries) {
    for (const movement of summary.open) {
      const waitMinutes = edArrivalElapsedMinutes(movement, now);
      if (waitMinutes === undefined) continue;
      if (longestWait === undefined || waitMinutes > longestWait.waitMinutes) {
        longestWait = { movement, summary, waitMinutes };
      }
    }
  }
  return {
    waiting: summaries.reduce((sum, summary) => sum + summary.waiting, 0),
    detained: summaries.reduce((sum, summary) => sum + summary.detained, 0),
    detainedAndPastAccessTarget: summaries.reduce((sum, summary) => sum + summary.detainedAndPastAccessTarget, 0),
    departmentsPastAccessTarget: summaries.filter((summary) => summary.pastAccessTarget > 0),
    longestWait,
  };
}

/**
 * Worst first, per the approved design's own stated ranking rule, adjusted for the corrected
 * ruling above: a passed access-target breach outranks everything (the one legal/departmental
 * deadline this screen may state), then the number of patients detained under the Act — a real
 * severity signal that narrows which wards can even be asked — then raw volume. Never "declined
 * by every ward": that figure is not computed by this module at all (see the note above).
 * Returns `undefined` only when there are no departments at all, which never happens against the
 * real ED collection.
 */
export function worstEdSummary(summaries: readonly EdSummary[]): EdSummary | undefined {
  if (summaries.length === 0) return undefined;
  return [...summaries].sort(
    (a, b) =>
      Number(b.pastAccessTarget > 0) - Number(a.pastAccessTarget > 0) ||
      b.detained - a.detained ||
      b.waiting - a.waiting,
  )[0];
}

/**
 * East Metro, then North Metro, then South Metro — the approved design's own band order.
 * Deliberately NOT `wardServiceOrder` (`ward-derivations.ts`, North/East/South): that constant is
 * the app's general listing order and this screen's three-band layout was approved in a different
 * order. Restricted to the services a listed ED sits in; Private carries none. CAHS comes after
 * metro: Perth Children's emergency department moved under it (owner ruling 2026-09-25), and a band
 * list without it drops that department from every band. WACHS, the country EDs, is last (D-760).
 */
export const ED_HOME_SERVICE_BAND_ORDER: readonly HealthService[] = [
  "East Metro",
  "North Metro",
  "South Metro",
  "CAHS",
  "WACHS",
];

export type ServiceBand = { service: HealthService; departments: EdSummary[] };

export function groupByHealthService(summaries: readonly EdSummary[]): ServiceBand[] {
  return ED_HOME_SERVICE_BAND_ORDER.map((service) => ({
    service,
    departments: summaries.filter((summary) => summary.service === service),
  }));
}

/**
 * How many people were waiting at one department at each 2 hour point over the last 12 hours,
 * oldest first, the last point now. Read from the record only: a movement counts at a point when it
 * had opened by then and had not yet departed or closed. Ward-origin transfers are excluded.
 * A departed journey with no end time cannot be placed in the past and is left out.
 */
export function edWaitingSeries(
  movements: readonly Movement[],
  edId: string,
  now: Instant,
  spanMinutes: number = ED_TREND_SPAN_MINUTES,
  stepMinutes: number = ED_TREND_STEP_MINUTES,
): number[] {
  const mine = movements
    .filter((movement) => movement.originEdId === edId && isEdOriginJourney(movement))
    .map((movement) => ({ movement, end: edInpatientWaitEnd(movement, now) }));
  const points: number[] = [];
  for (let back = spanMinutes; back >= 0; back -= stepMinutes) {
    const at = now - back;
    points.push(
      mine.filter(
        ({ movement, end }) =>
          end !== null && movement.openedAt <= at && (isWaitingInEd(movement) ? at <= end : at < end),
      ).length,
    );
  }
  return points;
}

/** `of 8 departments` / `of 1 department` — the population-naming rule Task 5 exists for, applied
 *  everywhere a figure states an "N of M" fraction so no two collide on a bare `of N`. */
export function ofPopulation(total: number, noun: string): string {
  return `of ${total} ${total === 1 ? noun : `${noun}s`}`;
}
