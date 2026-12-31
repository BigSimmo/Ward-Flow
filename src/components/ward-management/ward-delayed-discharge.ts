// Item 5, delayed discharge reasons (owner ruling, Josh, 9 Nov 2026, recorded on
// `DELAYED_DISCHARGE_REASONS` in `ward-admissions.ts`): a stay recorded "clinically ready since" a
// day, with the one reason it has not ended. Pure derivations, plus the two discharge-reason event
// shapes (moved out of `ward-flow-events.ts` to keep it under its line cap).
import { hasHoldUp, withoutSpentChase } from "./ward-hold-up";
import {
  DELAY_OWNER_LABELS,
  DELAYED_DISCHARGE_REASON_SHORT,
  DELAYED_DISCHARGE_REASONS,
  type Admission,
  type DelayOwner,
  type DelayedDischargeReason,
  type DischargeBarrier,
} from "./ward-admissions";
import {
  daysBetween,
  dayOf,
  formatInstantWithDay,
  keepTimesWhole,
  MINUTES_PER_DAY,
  perthDateLabel,
  type Instant,
} from "./ward-clock";
import type { BedReleaseBlocker } from "./ward-change-reasons";
import type { WardFlowRole } from "./ward-flow-roles";

/** The long-stay hold-up, and (item 5, Josh, 9 Nov 2026) clinically ready since a day and why not gone. */
export type DischargeReasonEvent =
  | {
      type: "SET_DISCHARGE_BARRIER";
      role: WardFlowRole;
      now: Instant;
      actingUnitId?: string;
      admissionId: string;
      barrier: DischargeBarrier | "None" | null;
      /** The hold-up this same pick records, or clears (null). Absent: left as it is. */
      blocker?: BedReleaseBlocker | null;
      /** The clinically ready record's reason, when it follows this pick; its day, owner and chase-by stay. */
      readyReason?: DelayedDischargeReason;
    }
  | {
      /** null clears both the day and the reason. */
      type: "SET_CLINICALLY_READY";
      role: WardFlowRole;
      now: Instant;
      actingUnitId?: string;
      admissionId: string;
      /** D-333 item 2: `owner` and `chaseBy` (a Perth midnight, today or later) are optional. */
      ready: { since: Instant; reason: DelayedDischargeReason; owner?: DelayOwner; chaseBy?: Instant } | null;
    }
  | {
      /**
       * FR-18 (D-708): who chases the stay's recorded hold-up (a role from `DELAY_OWNERS`, never a
       * name) and the day to chase it by. Both optional; null clears that one.
       */
      type: "SET_HOLD_UP_CHASE";
      role: WardFlowRole;
      now: Instant;
      actingUnitId: string;
      admissionId: string;
      owner: DelayOwner | null;
      chaseBy: Instant | null;
    }
  | {
      /** FE-06: the stay's hold-up was chased now. Who was chased is the recorded owner; nothing typed. */
      type: "RECORD_HOLD_UP_CHASED";
      role: WardFlowRole;
      now: Instant;
      actingUnitId: string;
      admissionId: string;
    };

/** One stay's current record: since when, why not gone, and whole days delayed so far. */
export type ClinicallyReadyLine = {
  since: Instant;
  reason: DelayedDischargeReason;
  days: number;
  /** D-333 item 2: who chases it, and the day to chase it by, when recorded. */
  owner?: DelayOwner;
  chaseBy?: Instant;
  /** True once the chase-by day has passed with the person still on the ward. */
  chaseOverdue?: boolean;
  /** FE-06: when it was last chased ("10:42", or with "yesterday" or the date). */
  chasedWhen?: string;
};

/** The stay's clinically ready record, or null when none is recorded (or it is half recorded). */
export function clinicallyReadyOf(
  admission: Pick<
    Admission,
    | "clinicallyReadySince"
    | "delayedDischargeReason"
    | "delayedDischargeOwner"
    | "delayedDischargeChaseBy"
    | "delayedDischargeChasedAt"
  >,
  now: Instant,
): ClinicallyReadyLine | null {
  const since = admission.clinicallyReadySince;
  const reason = admission.delayedDischargeReason;
  if (typeof since !== "number" || !Number.isFinite(since) || !reason) return null;
  return { since, reason, days: Math.max(0, daysBetween(since, now)), ...recordedChase(admission, now) };
}

/** Who chases a hold-up and by which day, each only when recorded. */
export type HoldUpChase = Pick<ClinicallyReadyLine, "owner" | "chaseBy" | "chaseOverdue" | "chasedWhen">;

function recordedChase(
  admission: Pick<Admission, "delayedDischargeOwner" | "delayedDischargeChaseBy" | "delayedDischargeChasedAt">,
  now: Instant,
): HoldUpChase {
  const chaseBy = admission.delayedDischargeChaseBy;
  const chasedAt = admission.delayedDischargeChasedAt;
  return {
    ...(admission.delayedDischargeOwner ? { owner: admission.delayedDischargeOwner } : {}),
    ...(typeof chaseBy === "number" && Number.isFinite(chaseBy)
      ? { chaseBy, chaseOverdue: dayOf(now) > dayOf(chaseBy) }
      : {}),
    ...(typeof chasedAt === "number" && Number.isFinite(chasedAt)
      ? { chasedWhen: keepTimesWhole(formatInstantWithDay(chasedAt, now)) }
      : {}),
  };
}

/** FR-18 (D-708): who chases the hold-up of somebody still on the ward, or null when none is recorded. */
export function holdUpChaseOf(admission: Admission | undefined, now: Instant): HoldUpChase | null {
  if (!admission || admission.state !== "occupied" || !hasHoldUp(admission)) return null;
  const chase = recordedChase(admission, now);
  return Object.keys(chase).length === 0 ? null : chase;
}

/**
 * FE-68 (D-707): the stay with its clinically ready delay ended now. The reason goes, its owner and
 * chase-by day go with it unless a long-stay reason still stands, and the days already lost stay on record under the reason they were lost to.
 */
export function withDelayEnded(admission: Admission, now: Instant): Admission {
  const ready = clinicallyReadyOf(admission, now);
  if (!ready) return admission;
  return withoutSpentChase({
    ...admission,
    clinicallyReadySince: null,
    delayedDischargeReason: null,
    endedDischargeDelays: [
      ...(admission.endedDischargeDelays ?? []),
      { since: ready.since, endedAt: now, reason: ready.reason },
    ],
  });
}

type Span = readonly [from: Instant, to: Instant];

/** The parts of `span` that no earlier span covers, so a day is never counted under two reasons. */
function uncovered(span: Span, covered: readonly Span[]): Span[] {
  return covered.reduce<Span[]>(
    (parts, [from, to]) =>
      parts
        .flatMap(([start, end]): Span[] => [
          [start, Math.min(end, from)],
          [Math.max(start, to), end],
        ])
        .filter(([start, end]) => end > start),
    [span],
  );
}

/** "Social work · chase by 6 Dec · chased 10:42", each part only when recorded, or null. */
export function delayChaseText(line: HoldUpChase, dayZero: Date | null): string | null {
  const parts: string[] = [];
  if (line.owner) parts.push(DELAY_OWNER_LABELS[line.owner]);
  if (line.chaseBy !== undefined && dayZero) {
    const day = perthDateLabel(line.chaseBy, dayZero, { day: "numeric", month: "short" });
    parts.push(line.chaseOverdue ? `chase by ${day} has passed` : `chase by ${day}`);
  }
  if (line.chasedWhen) parts.push(`chased ${line.chasedWhen}`);
  const text = parts.join(" · ");
  return text ? text.charAt(0).toUpperCase() + text.slice(1) : null;
}

/** "Ready since 4 Nov · Housing · 5 days"; without a calendar, "Ready 5 days · Housing". */
export function clinicallyReadyText(line: ClinicallyReadyLine, dayZero: Date | null): string {
  const days = `${line.days} ${line.days === 1 ? "day" : "days"}`;
  const reason = DELAYED_DISCHARGE_REASON_SHORT[line.reason];
  if (dayZero === null) return `Ready ${days} · ${reason}`;
  return `Ready since ${perthDateLabel(line.since, dayZero, { day: "numeric", month: "short" })} · ${reason} · ${days}`;
}

type DelayedReasonRow = { reason: DelayedDischargeReason; bedDays: number; stays: number };
type DelayedBedDaysTable = { rows: DelayedReasonRow[]; bedDays: number; stays: number };
export type DelayedBedDaysByReason = {
  network: DelayedBedDaysTable;
  wards: (DelayedBedDaysTable & { unitId: string })[];
};

/** Bed days to one decimal, as the weekly report writes them. */
function bedDaysOf(minutes: number): number {
  return Math.round((minutes / MINUTES_PER_DAY) * 10) / 10;
}

function table(
  minutesByReason: Map<DelayedDischargeReason, number>,
  staysByReason: Map<DelayedDischargeReason, number>,
) {
  const rows = DELAYED_DISCHARGE_REASONS.map((reason) => ({
    reason,
    bedDays: bedDaysOf(minutesByReason.get(reason) ?? 0),
    stays: staysByReason.get(reason) ?? 0,
  }));
  return {
    rows,
    // The total is the sum of the rows as shown, so the table always adds up.
    bedDays: Math.round(rows.reduce((sum, row) => sum + row.bedDays * 10, 0)) / 10,
    stays: rows.reduce((sum, row) => sum + row.stays, 0),
  };
}

/**
 * Delayed bed days by reason over `[from, to)`, per ward and across the network of `unitIds`.
 *
 * A stay's delay runs from its ready-since day (or its arrival, if later) to when it left, or to
 * `to` while it is still on the ward. The whole delay is counted under the reason recorded now:
 * a reason changed since is not kept. A delay ended by clearing its hold-up (FE-68, D-707) counts
 * under its own reason up to the moment it was cleared, and nothing after. A stay with no
 * ready-since date, or one taken off as not clinically ready, counts nothing.
 * `to` should not be later than now, so time not yet lived is never counted.
 */
export function delayedBedDaysByReason(
  admissions: readonly Admission[],
  unitIds: readonly string[],
  period: { from: Instant; to: Instant },
): DelayedBedDaysByReason {
  const minutes = new Map<string, Map<DelayedDischargeReason, number>>();
  const stays = new Map<string, Map<DelayedDischargeReason, number>>();
  for (const unitId of unitIds) {
    minutes.set(unitId, new Map());
    stays.set(unitId, new Map());
  }
  for (const admission of admissions) {
    const unitMinutes = minutes.get(admission.unitId);
    const unitStays = stays.get(admission.unitId);
    const ready = clinicallyReadyOf(admission, period.to);
    const arrivedAt = admission.arrivedAt;
    if (!unitMinutes || !unitStays || arrivedAt === null) continue;
    const delays = (admission.endedDischargeDelays ?? []).map(({ since, endedAt, reason }) => ({
      reason,
      span: [Math.max(since, arrivedAt), endedAt] as Span,
    }));
    if (ready) {
      const start = Math.max(ready.since, arrivedAt);
      const end =
        admission.state === "departed"
          ? (admission.leftAt ?? start)
          : admission.state === "occupied"
            ? period.to
            : start;
      delays.push({ reason: ready.reason, span: [start, end] });
    }
    const counted = new Set<DelayedDischargeReason>();
    delays.forEach(({ reason, span }, index) => {
      const earlier = delays.slice(0, index).map((delay) => delay.span);
      const overlap = uncovered(span, earlier).reduce(
        (sum, [from, to]) => sum + Math.max(0, Math.min(to, period.to) - Math.max(from, period.from)),
        0,
      );
      if (overlap <= 0) return;
      unitMinutes.set(reason, (unitMinutes.get(reason) ?? 0) + overlap);
      if (!counted.has(reason)) unitStays.set(reason, (unitStays.get(reason) ?? 0) + 1);
      counted.add(reason);
    });
  }
  const networkMinutes = new Map<DelayedDischargeReason, number>();
  const networkStays = new Map<DelayedDischargeReason, number>();
  for (const unitId of unitIds) {
    for (const [reason, value] of minutes.get(unitId) ?? []) {
      networkMinutes.set(reason, (networkMinutes.get(reason) ?? 0) + value);
    }
    for (const [reason, value] of stays.get(unitId) ?? []) {
      networkStays.set(reason, (networkStays.get(reason) ?? 0) + value);
    }
  }
  return {
    network: table(networkMinutes, networkStays),
    wards: unitIds.map((unitId) => ({
      unitId,
      ...table(minutes.get(unitId) ?? new Map(), stays.get(unitId) ?? new Map()),
    })),
  };
}
