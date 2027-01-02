import { dayOf, minuteOfDay, type Instant } from "@/components/ward-management/ward-clock";
import { CLINICAL_VALUES } from "@/components/ward-management/ward-clinical-values";
import { MINIMUM_EFFECTIVENESS_SAMPLE } from "@/components/ward-management/ward-derivations-records";
import { allEmergencyDepartments } from "@/components/ward-management/ward-sites";
import { isArrivalLate } from "@/components/ward-management/ward-derivations";
import { bedHoldLapsed } from "@/components/ward-management/ward-bed-hold";
import { extendedPullExpiry } from "@/components/ward-management/ward-bed-hold-extension";
import { edWaitFigures } from "@/components/ward-management/statistics/statistics-ed-waits";
import { movementPersonId } from "@/components/ward-management/coordinator/missed-requests-check";
import {
  EXTRA_TRAVEL_HOLD_MINUTES,
  type Movement,
  type Referral,
  type Unit,
} from "@/components/ward-management/ward-model";
import type { Patient } from "@/components/ward-management/ward-patients";

import type { ReportWeek } from "./weekly-report";

/**
 * PILOT MEASURES — the four success measures Josh agreed on 24 Oct 2026 (relabelled here 26 Oct,
 * decision A35, PR-13), counted from the times this prototype already records. Read-only: nothing
 * new is stored.
 *
 *   1. Referral to arrival time — `requestToArrival`, for arrivals in the week.
 *   2. Calls per placed referral — counted on the paper tally, never in the app.
 *   3. Bed figures on time — `bedFigures`, today's confirmations against the roll-up time. Ward Flow
 *      keeps only each ward's latest confirmation, so this is today's figure, not a week's.
 *   4. Wrong-patient and lost-change events — counted on paper through the incident route.
 *
 * R2-39-04 (Josh, 26 Dec 2026): a pilot also reports readmission within 28 days
 * (`readmissionsArrivedIn`) and delayed discharge days (`delayedBedDaysByReason`), both already on the
 * weekly report. A comparison ward is chosen when a pilot is planned.
 *
 * Everything else here (request to bed pulled, missed requests, pulls, transport, completeness)
 * is a supporting figure.
 *
 * Each figure counts only what the record holds. A movement missing a time is left out of that
 * figure and the sample says so ("from 3 of 9"), the same discipline as `effectivenessNumbers`.
 * Below `MINIMUM_EFFECTIVENESS_SAMPLE` a typical time is not published (owner ruling, 30 Aug 2026):
 * the median and 90th percentile come back `undefined`, with the sample still stated.
 *
 * These measure the system, not a clinician or a ward. Nothing here ranks a person or a ward.
 */

export type DurationSummary = {
  /** Middle value, minutes. `undefined` below the sample floor or with nothing to count. */
  median: number | undefined;
  /** The wait only one in ten exceeds (nearest rank), minutes. Same floor as `median`. */
  p90: number | undefined;
  /** How many records had both times. */
  sampleSize: number;
  /** How many records the figure is about, with or without both times. */
  population: number;
};

type PilotStepId = "ask" | "answer" | "hold" | "leave" | "travel";

type PilotStep = { id: PilotStepId; label: string; summary: DurationSummary };

export type PilotMeasures = {
  week: ReportWeek;
  /** Measure 1: request raised to arrival on the ward, for arrivals in the week. */
  requestToArrival: DurationSummary;
  /**
   * Measure 3: wards whose bed figure was confirmed today, and how many of those by the roll-up
   * time. A ward that has not confirmed today counts in `wards` only.
   */
  bedFigures: { wards: number; confirmedToday: number; onTime: number; deadlineMinutes: number };
  /** Supporting: request raised to a bed held, for beds first held in the week. */
  requestToBedHeld: DurationSummary;
  /** Where the time goes: each step's typical time, counted in the week the step finished. */
  steps: PilotStep[];
  /** D-273: how many replayed example journeys the steps also read (Weekly's own desk, example history on). */
  replayedSampleJourneys?: number;
  /** Supporting: bed requests raised in the week. */
  requests: {
    raised: number;
    /** No ward asked within `missedRequestWindow` of the request being raised. */
    noWardAsked: number;
    /** The same person already had another open bed request when this one was raised. */
    duplicates: number;
    /** The window used for `noWardAsked`, minutes. */
    windowMinutes: number;
  };
  /**
   * Supporting measure 5: holds made in the week (a bed held again after being given back is a
   * second hold), how many ran out before the person left, and how many were given back.
   */
  holds: { held: number; ranOut: number; givenBack: number };
  /** Supporting measure 6: transport in the week. */
  transport: {
    collectedToArrived: DurationSummary;
    /** Collections more than `lateArrivalGrace` after the estimated time. */
    lateCollections: number;
    collections: number;
    cancelled: number;
    /**
     * A12 (mechanism review 1 Dec 2026): legal-form-travelling exceptions recorded in the week: a
     * job moved on with the transport status differing from Legal now, or the transport order not
     * uploaded, under a recorded reason. The soft gate stays soft; this makes it visible.
     */
    legalFormExceptions: number;
  };
  /** Supporting measure 7: arrivals in the week with every step time recorded. */
  completeness: { arrivals: number; complete: number };
  /**
   * REG-299: the same trouble still going at the report time, whichever week it started in, so a
   * week's nought never reads as "no problem now".
   */
  now: { waitingOver24h: number; pullsExpired: number; transportLate: number };
};

export type PilotMeasuresInput = {
  movements: readonly Movement[];
  referrals: readonly Referral[];
  patients: readonly Patient[];
  now: Instant;
  /** The configured hold length (`WardConfiguration.pullHoldMinutes`), minutes. */
  pullHoldMinutes: number;
  /**
   * The wards in view, for measure 3, with each ward's own count confirmation where known: the time
   * Capacity's "confirmed" chip and the TV read (A9-26).
   */
  units: readonly (Pick<Unit, "id"> & {
    allocatable?: Pick<Unit["allocatable"], "confirmedAt" | "dayFirstConfirmedAt">;
  })[];
  /**
   * Each ward's morning roll-up confirmation, for measure 3. A later capacity refresh moves
   * `allocatable.confirmedAt` but never this, so a routine update cannot make a ward late.
   */
  morningRollupConfirmations: Readonly<Record<string, { confirmedAt: Instant }>>;
  /** The configured morning roll-up time (`WardConfiguration.morningRollupDeadlineMinutes`). */
  morningRollupDeadlineMinutes: number;
};

function inWeek(at: Instant | null | undefined, week: ReportWeek): at is Instant {
  return typeof at === "number" && Number.isFinite(at) && at >= week.start && at < week.countedEnd;
}

/** Nearest-rank percentile of a sorted list. */
function percentile(sorted: readonly number[], fraction: number): number {
  const rank = Math.max(1, Math.ceil(fraction * sorted.length));
  return sorted[Math.min(sorted.length, rank) - 1];
}

/** A typical time from `durations`, published only at or above the sample floor. */
export function summariseDurations(durations: readonly number[], population: number): DurationSummary {
  const sorted = durations.filter((minutes) => Number.isFinite(minutes) && minutes >= 0).sort((a, b) => a - b);
  const enough = sorted.length >= MINIMUM_EFFECTIVENESS_SAMPLE;
  const middle = sorted.length / 2;
  const median = sorted.length % 2 === 1 ? sorted[Math.floor(middle)] : (sorted[middle - 1] + sorted[middle]) / 2;
  return {
    median: enough ? Math.round(median) : undefined,
    p90: enough ? percentile(sorted, 0.9) : undefined,
    sampleSize: sorted.length,
    population,
  };
}

/** The first time this movement reached `stage`, from its recorded stage changes. */
function firstReached(movement: Movement, stage: Movement["stage"]): Instant | undefined {
  return movement.stageChanges.find((change) => change.to === stage)?.at;
}

/** When the person left the ED: the recorded departure, else the first move to "moving". */
function leftEd(movement: Movement): Instant | undefined {
  return movement.leftDepartmentAt ?? firstReached(movement, "moving");
}

/** When the person arrived: the transport's arrival, else the move to "arrived", else an arrived closure. */
function arrived(movement: Movement): Instant | undefined {
  return (
    movement.transport?.arrivedAt ??
    firstReached(movement, "arrived") ??
    (movement.closure?.outcome === "arrived" ? movement.closure.at : undefined)
  );
}

/** Minutes from `from` to `to` when both are known and in order. */
function between(from: Instant | undefined, to: Instant | undefined): number | undefined {
  if (from === undefined || to === undefined || to < from) return undefined;
  return to - from;
}

/** Movements and the week to count them in. */
type StepSource = { movements: readonly Movement[]; week: ReportWeek };

/** A step counted in the week its end falls in. */
function stepSummary(
  sources: readonly StepSource[],
  start: (movement: Movement) => Instant | undefined,
  end: (movement: Movement) => Instant | undefined,
): DurationSummary {
  const finished = sources.flatMap(({ movements, week }) =>
    movements.filter((movement) => inWeek(end(movement), week)),
  );
  const durations = finished
    .map((movement) => between(start(movement), end(movement)))
    .filter((minutes): minutes is number => minutes !== undefined);
  return summariseDurations(durations, finished.length);
}

/** An open bed request at `at`: raised by then and not yet closed or arrived. */
function openAt(movement: Movement, at: Instant): boolean {
  if (movement.openedAt > at) return false;
  const closedAt = movement.closure?.at ?? arrived(movement);
  return closedAt === undefined || closedAt > at;
}

/**
 * Each time this movement's bed was held, with when that hold stopped counting down: the next
 * stage change out of the held stages, a release, a closure, the person leaving, or the arrival
 * being sorted (which clears the countdown in the reducer). `stoppedAt` is `undefined` while the
 * hold is still counting down.
 */
function holdEpisodes(
  movement: Movement,
  pullHoldMinutes: number,
): { heldAt: Instant; stoppedAt: Instant | undefined; givenBack: boolean; expiresAt: Instant }[] {
  const lastPull = movement.stageChanges.findLastIndex((change) => change.to === "pulled");
  return movement.stageChanges.flatMap((change, index) => {
    if (change.to !== "pulled") return [];
    const heldAt = change.at;
    const after = (at: Instant | undefined) => (at !== undefined && at >= heldAt ? at : undefined);
    const releases = movement.unwinds
      .filter((unwind) => unwind.kind === "pull_released")
      .map((unwind) => after(unwind.at))
      .filter((at): at is Instant => at !== undefined);
    const stops = [
      movement.stageChanges.slice(index + 1).find((next) => next.to !== "pulled" && next.to !== "handover_ready")?.at,
      ...releases,
      movement.closure?.at,
      movement.leftDepartmentAt,
      // The first arrival recording stops a hold made before it. A later edit can stop only a hold
      // made after that first recording; it never stretches the earlier hold to the edit's time.
      movement.arrivalDetails?.recordedAt,
      movement.arrivalDetails?.updatedAt,
    ]
      .map(after)
      .filter((at): at is Instant => at !== undefined);
    const stoppedAt = stops.length > 0 ? Math.min(...stops) : undefined;
    // Given back: a recorded release is what stopped THIS hold, not a later hold's release.
    const givenBack = stoppedAt !== undefined && releases.includes(stoppedAt);
    return [
      { heldAt, stoppedAt, givenBack, expiresAt: holdLimit(movement, heldAt, index === lastPull, pullHoldMinutes) },
    ];
  });
}

/**
 * REG-299: when this pull's own time ran out. Only the latest pull keeps its limit, its extensions and
 * its extra-travel time on the record; an earlier one is measured by the configured length.
 */
function holdLimit(movement: Movement, heldAt: Instant, latest: boolean, pullHoldMinutes: number): Instant {
  if (!latest) return heldAt + pullHoldMinutes;
  if (movement.pullExpiresAt !== undefined) return movement.pullExpiresAt;
  const travel =
    movement.extendedHoldAt !== undefined && movement.extendedHoldAt === movement.acceptedAt
      ? EXTRA_TRAVEL_HOLD_MINUTES
      : 0;
  return (movement.pullExtensions ?? []).reduce(
    (limit, extension) => extendedPullExpiry(limit, extension.minutes, extension.at),
    heldAt + pullHoldMinutes + travel,
  );
}

/** The earlier request for the same moment: opened first, or the same minute with the lower id. */
function openedBefore(other: Movement, movement: Movement): boolean {
  return other.openedAt < movement.openedAt || (other.openedAt === movement.openedAt && other.id < movement.id);
}

/**
 * "Where the time goes": each step's typical time, counted in the week the step finished. Weekly adds
 * the replayed example journeys here only (D-273, `weekly-replayed-journeys.ts`).
 */
export function pilotSteps(
  movements: readonly Movement[],
  week: ReportWeek,
  /** D-273: more movements, each set counted in its own week (`weekly-replayed-journeys.ts`). */
  more: readonly StepSource[] = [],
): PilotStep[] {
  const sources = [{ movements, week }, ...more];
  return [
    {
      id: "ask",
      label: "Request raised to first ward asked",
      summary: stepSummary(
        sources,
        (m) => m.openedAt,
        (m) => m.referredAt,
      ),
    },
    {
      id: "answer",
      label: "First ward asked to a ward accepting",
      summary: stepSummary(
        sources,
        (m) => m.referredAt,
        (m) => m.acceptedAt,
      ),
    },
    {
      id: "hold",
      label: "Ward accepting to bed pulled",
      summary: stepSummary(
        sources,
        (m) => m.acceptedAt,
        (m) => firstReached(m, "pulled"),
      ),
    },
    {
      id: "leave",
      label: "Bed pulled to leaving the ED",
      summary: stepSummary(sources, (m) => firstReached(m, "pulled"), leftEd),
    },
    {
      id: "travel",
      label: "Leaving the ED to arriving on the ward",
      summary: stepSummary(sources, leftEd, arrived),
    },
  ];
}

export function pilotMeasures(input: PilotMeasuresInput, week: ReportWeek): PilotMeasures {
  const { movements, referrals, patients, now, pullHoldMinutes, units, morningRollupConfirmations } = input;
  const { morningRollupDeadlineMinutes } = input;
  const records = { movements, referrals, patients };
  const windowMinutes = CLINICAL_VALUES.missedRequestWindow.value;
  const graceMinutes = CLINICAL_VALUES.lateArrivalGrace.value;

  // Measure 1: request raised to arrival on the ward, for arrivals in the week.
  const arrivedInWeek = movements.filter((movement) => inWeek(arrived(movement), week));
  const requestToArrival = summariseDurations(
    arrivedInWeek
      .map((movement) => between(movement.openedAt, arrived(movement)))
      .filter((minutes): minutes is number => minutes !== undefined),
    arrivedInWeek.length,
  );

  // Measure 3: today's bed figures against the roll-up time. A9-26 (F-27, 13 Nov 2026): the morning
  // roll-up list starts empty every demo day and fills only when a ward presses its roll-up confirm,
  // so Weekly read "0 of 22 wards" while Capacity read "21 of 22 confirmed" from the wards' count
  // confirmations. A ward with no roll-up today now counts its own first count confirmation of the
  // day. A roll-up, when recorded, still wins. Either way a later refresh never makes a ward that
  // was on time late. The 09:30 time is unchanged.
  const today = (at: Instant | undefined): at is Instant =>
    typeof at === "number" && Number.isFinite(at) && dayOf(at) === dayOf(now);
  const confirmedTimes = units
    .map((unit) => {
      const rollup = morningRollupConfirmations[unit.id]?.confirmedAt;
      if (today(rollup)) return rollup;
      const first = unit.allocatable?.dayFirstConfirmedAt;
      return today(first) ? first : unit.allocatable?.confirmedAt;
    })
    .filter(today);
  const bedFigures = {
    wards: units.length,
    confirmedToday: confirmedTimes.length,
    onTime: confirmedTimes.filter((at) => minuteOfDay(at) <= morningRollupDeadlineMinutes).length,
    deadlineMinutes: morningRollupDeadlineMinutes,
  };

  // Supporting: request raised to bed first held, for holds made in the week.
  const heldInWeek = movements.filter((movement) => inWeek(firstReached(movement, "pulled"), week));
  const requestToBedHeld = summariseDurations(
    heldInWeek
      .map((movement) => between(movement.openedAt, firstReached(movement, "pulled")))
      .filter((minutes): minutes is number => minutes !== undefined),
    heldInWeek.length,
  );

  const steps = pilotSteps(movements, week);

  // Supporting: requests raised in the week.
  const raised = movements.filter((movement) => inWeek(movement.openedAt, week));
  const noWardAsked = raised.filter((movement) => {
    const due = movement.openedAt + windowMinutes;
    // Too early to say: the window has not closed by the end of the counted week.
    if (due > week.countedEnd) return false;
    return movement.referredAt === undefined || movement.referredAt > due;
  }).length;
  const duplicates = raised.filter((movement) => {
    const personId = movementPersonId(movement, records);
    return (
      personId !== undefined &&
      movements.some(
        (other) =>
          other.id !== movement.id &&
          openedBefore(other, movement) &&
          openAt(other, movement.openedAt) &&
          movementPersonId(other, records) === personId,
      )
    );
  }).length;

  // Supporting measure 5: holds. Each hold is counted on its own, so a bed held, given back and
  // held again is two holds. A hold "ran out" when it was still counting down at its own
  // limit, extensions included; "given back" is a recorded release of the held bed.
  const counted = Math.min(now, week.countedEnd);
  const holdsInWeek = movements
    .flatMap((movement) => holdEpisodes(movement, pullHoldMinutes))
    .filter((episode) => inWeek(episode.heldAt, week));
  const ranOut = holdsInWeek.filter((episode) => {
    // Only what had run out by the end of the counted week, whenever the hold later stopped.
    return episode.expiresAt < Math.min(episode.stoppedAt ?? counted, counted);
  }).length;
  // The same holds as `held`, so the rate compares like with like.
  const givenBack = holdsInWeek.filter((episode) => episode.givenBack).length;

  // Supporting measure 6: transport. Lateness is measured against the estimated time.
  const jobs = movements.map((movement) => movement.transport).filter((job) => job !== undefined);
  const collectedInWeek = jobs.filter((job) => inWeek(job.collectedAt, week));
  const lateCollections = collectedInWeek.filter(
    (job) =>
      job.estimatedAt !== undefined &&
      job.collectedAt !== undefined &&
      job.collectedAt - job.estimatedAt > graceMinutes,
  ).length;
  const arrivedJobs = jobs.filter((job) => inWeek(job.arrivedAt, week));
  const collectedToArrived = summariseDurations(
    arrivedJobs
      .map((job) => between(job.collectedAt, job.arrivedAt))
      .filter((minutes): minutes is number => minutes !== undefined),
    arrivedJobs.length,
  );
  // A cancelled job replaced by another lives on only in the audit trail, so count both.
  const cancelled =
    jobs.filter((job) => inWeek(job.cancelledAt, week)).length +
    movements.reduce(
      (count, movement) =>
        count +
        movement.unwinds.filter(
          (unwind) =>
            unwind.kind === "transport_cancelled" &&
            unwind.transportId !== movement.transport?.id &&
            inWeek(unwind.at, week),
        ).length,
      0,
    );

  const legalFormExceptions = jobs.reduce(
    (count, job) =>
      count +
      (job.exceptions ?? []).filter(
        (exception) =>
          inWeek(exception.at, week) &&
          exception.gaps.some((gap) => gap === "legal_status_differs" || gap === "transport_order_missing"),
      ).length,
    0,
  );

  // Supporting measure 7: arrivals in the week with every step time recorded.
  const arrivals = movements.filter((movement) => inWeek(arrived(movement), week));
  const complete = arrivals.filter(
    (movement) =>
      movement.referredAt !== undefined &&
      movement.acceptedAt !== undefined &&
      firstReached(movement, "pulled") !== undefined &&
      leftEd(movement) !== undefined,
  ).length;

  return {
    week,
    requestToArrival,
    bedFigures,
    requestToBedHeld,
    steps,
    requests: { raised: raised.length, noWardAsked, duplicates, windowMinutes },
    holds: { held: holdsInWeek.length, ranOut, givenBack },
    transport: {
      collectedToArrived,
      lateCollections,
      collections: collectedInWeek.length,
      cancelled,
      legalFormExceptions,
    },
    completeness: { arrivals: arrivals.length, complete },
    now: {
      waitingOver24h: allEmergencyDepartments().reduce(
        (sum, ed) => sum + edWaitFigures(movements, ed.id, now).over24h,
        0,
      ),
      pullsExpired: movements.filter(
        (movement) =>
          (movement.stage === "pulled" || movement.stage === "handover_ready") &&
          bedHoldLapsed(movement.pullExpiresAt, now),
      ).length,
      transportLate: movements.filter((movement) => movement.transport !== undefined && isArrivalLate(movement, now))
        .length,
    },
  };
}

/** A rate per 100, whole number. `undefined` with nothing to divide by. */
export function per100(count: number, of: number): number | undefined {
  return of > 0 ? Math.round((count / of) * 100) : undefined;
}
