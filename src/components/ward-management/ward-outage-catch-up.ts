import type { Instant } from "@/components/ward-management/ward-clock";
import type { WardFlowRole } from "@/components/ward-management/ward-flow-roles";
import type { WardAccess } from "@/components/ward-management/ward-role-access";
import type { CapacityFigure } from "@/components/ward-management/ward-model-vocabulary";
import {
  lastPackPrintedAt,
  type DowntimePackPrintRecord,
} from "@/components/ward-management/ward-downtime-pack-prints";

/**
 * CATCH-UP AFTER AN OUTAGE (Batch 4 item 25, Josh's approved plan, 10 Nov 2026,
 * D-135). A coordinator records "We were down from __ to __" (`RECORD_OUTAGE_WINDOW`).
 * Until a ward confirms its beds again with the existing "Beds still correct" confirmation
 * (`CONFIRM_CAPACITY`, by the ward itself, at or after the outage ended), that ward is not caught up
 * and every one of its beds reads as not confirmed since the outage. Card 19 (Josh, 26 Dec 2026,
 * R2-50-02) adds the paper check: the ward also says Entered or None for admissions, discharges, moves
 * and bed changes (`RECORD_OUTAGE_ENTRIES`), and is caught up only with all four answered.
 *
 * 🔒 **NOTHING GUESSED.** Both times are typed by the coordinator; the event carries no default and
 * the reducer refuses a missing time. Nothing is read from the device, the uptime monitor or the
 * browser's own online record, and nothing is carried over from before the outage: a confirmation
 * made before the outage ended does not count.
 *
 * 🔒 **IT RECORDS ONLY.** Recording an outage changes no bed figure, no confirmation and no stay.
 */

export type OutageWindowRecord = {
  id: string;
  /** When Ward Flow went down, as the coordinator typed it. */
  from: Instant;
  /** When it came back, as the coordinator typed it. */
  to: Instant;
  recordedAt: Instant;
  by: WardFlowRole;
};

export type OutageWindowEvent = {
  type: "RECORD_OUTAGE_WINDOW";
  role: WardFlowRole;
  /** The board clock. Typed `number`, as other event types beside their records. */
  now: number;
  /** Typed by the coordinator. Never pre-filled. */
  from: number;
  /** Typed by the coordinator. Never pre-filled. */
  to: number;
};

/** The four kinds of paper change a ward answers for, in card order. Fixed words, never typed. */
export const OUTAGE_ENTRY_ITEMS = ["admissions", "discharges", "moves", "beds"] as const;
export type OutageEntryItem = (typeof OUTAGE_ENTRY_ITEMS)[number];
/** "entered": the paper changes are in BedChart. "none": there were none. */
export const OUTAGE_ENTRY_ANSWERS = ["entered", "none"] as const;
export type OutageEntryAnswer = (typeof OUTAGE_ENTRY_ANSWERS)[number];

/** A ward's newest answer for one item. It counts only when given at or after the outage ended. */
export type OutageEntryRecord = {
  unitId: string;
  item: OutageEntryItem;
  answer: OutageEntryAnswer;
  at: Instant;
  by: WardFlowRole;
};

export type OutageEntriesEvent = {
  type: "RECORD_OUTAGE_ENTRIES";
  role: WardFlowRole;
  now: number;
  unitId: string;
  /** The ward answering: its own ward only. */
  actingUnitId: string;
  item: OutageEntryItem;
  answer: OutageEntryAnswer;
};

type OutageState = { outageWindows?: OutageWindowRecord[] };

const isTime = (value: unknown): value is number => typeof value === "number" && Number.isSafeInteger(value);

/** The reducer half. Refuses a missing or non-whole time, an end not after the start, and an end still to come. */
export function reduceOutageWindow<S extends OutageState>(
  state: S,
  event: OutageWindowEvent,
  reject: (state: S, reason: string) => S,
  accept: () => void,
): S {
  if (!isTime(event.from) || !isTime(event.to))
    return reject(state, `${event.type} needs both times typed, from and to`);
  if (event.to <= event.from) return reject(state, "The time BedChart came back must be after the time it went down");
  if (event.to > event.now) return reject(state, "The time BedChart came back cannot be later than now");
  const records = state.outageWindows ?? [];
  if (records.some((record) => record.from === event.from && record.to === event.to))
    return reject(state, "That outage is already recorded");
  accept();
  const sequence = records.reduce((max, row) => Math.max(max, Number(/^OUT-(\d+)$/u.exec(row.id)?.[1] ?? 0)), 0);
  const record: OutageWindowRecord = {
    id: `OUT-${sequence + 1}`,
    from: event.from,
    to: event.to,
    recordedAt: event.now,
    by: event.role,
  };
  return { ...state, outageWindows: [...records, record] };
}

/** A ward's answer for one item after the outage. The newest answer replaces the one before. Records only. */
export function reduceOutageEntries<
  S extends OutageState & { units: readonly { id: string }[]; outageEntries?: OutageEntryRecord[] },
>(state: S, event: OutageEntriesEvent, reject: (state: S, reason: string) => S, accept: () => void): S {
  if (!state.units.some((unit) => unit.id === event.unitId))
    return reject(state, `no unit found for id ${String(event.unitId)}`);
  if (event.actingUnitId !== event.unitId)
    return reject(state, `${event.type} was raised for another ward; a ward answers for its own ward only`);
  if (!OUTAGE_ENTRY_ITEMS.includes(event.item) || !OUTAGE_ENTRY_ANSWERS.includes(event.answer))
    return reject(state, `${event.type} needs one listed item and an answer, entered or none`);
  if (latestOutage(state.outageWindows, event.now) === null) return reject(state, "No outage is recorded");
  accept();
  const others = (state.outageEntries ?? []).filter((row) => row.unitId !== event.unitId || row.item !== event.item);
  const { unitId, item, answer, now: at, role: by } = event;
  return { ...state, outageEntries: [...others, { unitId, item, answer, at, by }] };
}

/** This ward's answers given since the outage ended. An unanswered item is absent: nothing is assumed. */
export function outageEntriesSince(
  unitId: string,
  outage: OutageWindowRecord,
  entries: readonly OutageEntryRecord[] | undefined,
): Partial<Record<OutageEntryItem, OutageEntryAnswer>> {
  const answers: Partial<Record<OutageEntryItem, OutageEntryAnswer>> = {};
  for (const row of entries ?? []) if (row.unitId === unitId && row.at >= outage.to) answers[row.item] = row.answer;
  return answers;
}

/**
 * The outage a ward catches up from: the one recorded last (ended at or before now), so a coordinator's
 * "Change times" correction replaces the earlier entry even when it moves the end earlier. `null`
 * when none is recorded, so no ward is ever asked to catch up from a guessed outage.
 */
export function latestOutage(
  records: readonly OutageWindowRecord[] | undefined,
  now: Instant,
): OutageWindowRecord | null {
  let latest: OutageWindowRecord | null = null;
  for (const record of records ?? [])
    if (record.to <= now && (latest === null || record.recordedAt >= latest.recordedAt)) latest = record;
  return latest;
}

/**
 * Who may record an outage: the statewide coordinator only. The record is network-wide (every ward's
 * catch-up reads it), so a service coordinator, whose place is one service, may not send it.
 */
export function mayRecordOutage(access: WardAccess): boolean {
  return access.role === "coordinator" && access.scope.kind === "statewide";
}

type CatchUpUnit = { id: string; beds: number; allocatable: CapacityFigure };

/**
 * When the ward itself last confirmed its beds ("Beds still correct"), or `null`. A figure confirmed
 * by the bed manager or the coordinator is not the ward's confirmation, and does not erase it:
 * `CapacityFigure.wardConfirmedAt` keeps the ward's own last confirm. A figure recorded before either
 * field existed, with no `confirmedBy`, was the ward's own.
 */
function wardOwnConfirmationAt(unit: CatchUpUnit): Instant | null {
  const figure = unit.allocatable;
  if (figure.source !== "ward") return null;
  if (figure.wardConfirmedAt !== undefined) return figure.wardConfirmedAt;
  return (figure.confirmedBy ?? "ward") === "ward" ? figure.confirmedAt : null;
}

/** True when the ward confirmed its beds at or after the outage ended. A confirm before the end does not count. */
export function bedsConfirmedSinceOutage(unit: CatchUpUnit, outage: OutageWindowRecord | null): boolean {
  if (outage === null) return true;
  const at = wardOwnConfirmationAt(unit);
  return at !== null && at >= outage.to;
}

/** True when the ward has confirmed its beds and answered all four paper items since the outage ended. */
export function wardCaughtUp(
  unit: CatchUpUnit,
  outage: OutageWindowRecord | null,
  entries: readonly OutageEntryRecord[] | undefined,
): boolean {
  if (outage === null) return true;
  const answers = outageEntriesSince(unit.id, outage, entries);
  return bedsConfirmedSinceOutage(unit, outage) && OUTAGE_ENTRY_ITEMS.every((item) => answers[item] !== undefined);
}

/**
 * The beds (numbered 1 to the ward's bed count) not confirmed since the outage: every bed until the
 * ward confirms, then none. Empty when no outage is recorded.
 */
export function bedsNotConfirmedSinceOutage(unit: CatchUpUnit, outage: OutageWindowRecord | null): number[] {
  if (bedsConfirmedSinceOutage(unit, outage)) return [];
  return Array.from({ length: Math.max(0, unit.beds) }, (_, index) => index + 1);
}

/** True when this one bed has not been confirmed since the outage. */
export function bedNotConfirmedSinceOutage(
  unit: CatchUpUnit,
  bedNumber: number,
  outage: OutageWindowRecord | null,
): boolean {
  return (
    Number.isInteger(bedNumber) && bedNumber >= 1 && bedNumber <= unit.beds && !bedsConfirmedSinceOutage(unit, outage)
  );
}

export type WardCatchUp = {
  unitId: string;
  /** Beds confirmed and all four paper items answered since the outage ended. */
  caughtUp: boolean;
  bedsConfirmed: boolean;
  /** The items answered since the outage ended. An absent item is not answered. */
  entries: Partial<Record<OutageEntryItem, OutageEntryAnswer>>;
  outage: OutageWindowRecord;
  /** The ward's own last confirmation, or `null`. Shown as recorded, never judged. */
  confirmedAt: Instant | null;
  /** The ward's last pack print at or before the outage ended, or `null` if none was recorded. */
  lastPackPrintedAt: Instant | null;
};

/**
 * What a ward's catch-up prompt reads from: the outage, whether the ward has caught up, and when
 * its last downtime pack was printed (item 24). `null` when no outage is recorded.
 */
export function wardCatchUp(
  unit: CatchUpUnit,
  state: {
    outageWindows?: readonly OutageWindowRecord[];
    outageEntries?: readonly OutageEntryRecord[];
    downtimePackPrints?: readonly DowntimePackPrintRecord[];
  },
  now: Instant,
): WardCatchUp | null {
  const outage = latestOutage(state.outageWindows, now);
  if (outage === null) return null;
  return {
    unitId: unit.id,
    caughtUp: wardCaughtUp(unit, outage, state.outageEntries),
    bedsConfirmed: bedsConfirmedSinceOutage(unit, outage),
    entries: outageEntriesSince(unit.id, outage, state.outageEntries),
    outage,
    confirmedAt: wardOwnConfirmationAt(unit),
    lastPackPrintedAt: lastPackPrintedAt(state.downtimePackPrints, unit.id, outage.to),
  };
}

/** The wards not yet caught up after the latest outage, in the order given. Empty when none is recorded. */
export function wardsNotCaughtUp(
  units: readonly CatchUpUnit[],
  records: readonly OutageWindowRecord[] | undefined,
  now: Instant,
  entries: readonly OutageEntryRecord[] | undefined,
): string[] {
  const outage = latestOutage(records, now);
  if (outage === null) return [];
  return units.filter((unit) => !wardCaughtUp(unit, outage, entries)).map((unit) => unit.id);
}
