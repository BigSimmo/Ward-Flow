"use client";

import { useEffect, useState } from "react";
import { DateField, Field, ListPicker, TimeField, isoDateAsTyped } from "@/components/wf";
import {
  calendarDateOf,
  perthClock24,
  perthIsoDay,
  perthMidnight,
  type Instant,
} from "@/components/ward-management/ward-clock";
import { LATE_ENTRY_REASONS, type LateEntryReason } from "@/components/ward-management/ward-clinical-reasons";
import {
  ENTERED_LATE_FIELD_LABEL,
  enteredLateOutage,
  needsLateReason,
  readRealTime,
  realTimeBlock,
  willShowAs,
  LATE_REASON_AFTER,
  type EnteredLateFloor,
  type LateEntry,
} from "@/components/ward-management/ward-entered-late";
import { useOptionalWardFlowSelect, useWardFlowClock } from "@/components/ward-management/ward-flow-provider";
import styles from "./ward-real-time-field.module.css";

/** A typed Perth day and "HH:MM" as one instant. The boxes only ever hand on a real day and time. */
export function onPerthDate(date: string, time: string, dayZero: Date): Instant | undefined {
  const [year, month, day] = date.split("-").map(Number);
  const [hours, minutes] = time.split(":").map(Number);
  if (year === undefined || month === undefined || day === undefined) return undefined;
  if (hours === undefined || minutes === undefined) return undefined;
  const midnight = perthMidnight(year, month - 1, day);
  const at = Math.round((midnight.getTime() - dayZero.getTime()) / 60_000) + hours * 60 + minutes;
  return Number.isSafeInteger(at) ? at : undefined;
}

/** A recorded instant as the boxes show it, so a correction opens on what is recorded. */
export function boxesFor(at: Instant | undefined, dayZero: Date | undefined) {
  if (at === undefined || dayZero === undefined) return { time: "", date: "" };
  const moment = calendarDateOf(at, dayZero);
  return { time: perthClock24(moment), date: perthIsoDay(moment) };
}

export type RealTimeField = {
  field: React.ReactNode;
  /** The typed time, or undefined while blank or not readable. */
  at: Instant | undefined;
  /** The typed time to send as `happenedAt`, when one is typed and it can stand. */
  happenedAt: Instant | undefined;
  /** `happenedAt` and `lateReason` for the event: empty while blank, which records it as now. */
  entry: LateEntry;
  /** Why it cannot be saved with what is typed, or undefined. */
  block: string | undefined;
  /** The block the box prints itself (a too-early or future time), so a caller need not print it again. */
  shownError: string | undefined;
};

/**
 * THE TYPED REAL TIME (clinical sitting 26 Dec 2026, Q12, from D-339 item 3): "When it happened" with a
 * Date box beside it. Blank means now unless `required`. The line under the boxes says the day before
 * anything is saved, and more than 24 hours late asks for a listed reason. Nothing is worked out for
 * the person beyond which day a time with no date falls on, and that is shown.
 */
export function useRealTimeField({
  testId,
  resetKey,
  label = ENTERED_LATE_FIELD_LABEL,
  initial,
  required = false,
  asksReason = true,
  help = "Leave blank if it happened just now.",
  placeholder,
  lastDayOnly = false,
  notBefore,
  afterOutageOnly = false,
}: {
  testId: string;
  /** A change (a dialog opening or closing) puts the boxes back, so a time never carries to the next person. */
  resetKey?: unknown;
  label?: string;
  initial?: Instant;
  required?: boolean;
  /** Off for a correction, which has its own reason, and for a time that is not when the step happened. */
  asksReason?: boolean;
  help?: string;
  /** The time box's placeholder, where the usual example does not fit. */
  placeholder?: string;
  /** A discharge or a check-in: one time box, read as the last 24 hours or a recent outage. */
  lastDayOnly?: boolean;
  /** The step this one follows, which the typed time cannot be before. */
  notBefore?: EnteredLateFloor;
  /** R2-50-01: a crew step asks only after a recorded outage; otherwise it is recorded as it happens. */
  afterOutageOnly?: boolean;
}): RealTimeField {
  const now = useWardFlowClock(0);
  const world = useOptionalWardFlowSelect("dayZero", "outageWindows");
  const dayZero = world?.dayZero;
  const outageWindows = world?.outageWindows;
  const start = () => {
    const boxes = boxesFor(initial, dayZero);
    return { ...boxes, timeText: boxes.time, dateText: isoDateAsTyped(boxes.date), reason: "" };
  };
  const [typed, setTyped] = useState(start);
  const [lastKey, setLastKey] = useState(resetKey);
  if (resetKey !== lastKey) {
    setLastKey(resetKey);
    setTyped(start());
  }
  if (afterOutageOnly && enteredLateOutage(outageWindows, now) === null)
    return { field: null, at: undefined, happenedAt: undefined, entry: {}, block: undefined, shownError: undefined };
  const reading = readRealTime(typed, now, (date, time) => (dayZero ? onPerthDate(date, time, dayZero) : undefined), {
    outage: lastDayOnly ? enteredLateOutage(outageWindows, now) : null,
    notBefore,
  });
  const at = reading.kind === "ok" ? reading.at : undefined;
  const late = asksReason && !lastDayOnly && at !== undefined && needsLateReason(at, now);
  const reason = LATE_ENTRY_REASONS.find((entry) => entry === typed.reason);
  const problem = realTimeBlock(reading);
  const block =
    problem ??
    (required && reading.kind === "blank"
      ? `Type a time in "${label}".`
      : late && reason === undefined
        ? "Choose why it is entered late."
        : undefined);
  const note =
    at === undefined
      ? required
        ? undefined
        : help
      : `${willShowAs(at, now)}${late ? ` A time ${LATE_REASON_AFTER} ago needs a reason.` : ""}`;
  const field = (
    <div className={styles.group}>
      <div className={styles.boxes}>
        <Field
          label={label}
          optional={lastDayOnly && !required}
          error={reading.kind === "future" || reading.kind === "early" ? problem : undefined}
        >
          <TimeField
            key={`time-${String(lastKey)}`}
            value={typed.time}
            onValueChange={(time) => setTyped((current) => ({ ...current, time }))}
            onTextChange={(timeText) => setTyped((current) => ({ ...current, timeText }))}
            placeholder={placeholder ?? (lastDayOnly ? "Like 2:30 pm or 14:30" : undefined)}
            data-testid={testId}
          />
        </Field>
        {lastDayOnly ? null : (
          <Field label="Date">
            <DateField
              key={`date-${String(lastKey)}`}
              aria-label={`${label}, date`}
              value={typed.date}
              onValueChange={(date) => setTyped((current) => ({ ...current, date }))}
              rawText={typed.dateText}
              onRawTextChange={(dateText) => setTyped((current) => ({ ...current, dateText }))}
              data-testid={`${testId}-date`}
            />
          </Field>
        )}
      </div>
      {note ? (
        <p className={styles.note} aria-live="polite" data-testid={`${testId}-note`}>
          {note}
        </p>
      ) : null}
      {late ? (
        <ListPicker
          label="Why it is entered late"
          placeholder="Choose a reason"
          value={typed.reason === "" ? null : typed.reason}
          onChange={(chosen) => setTyped((current) => ({ ...current, reason: chosen ?? "" }))}
          options={LATE_ENTRY_REASONS.map((entry) => ({ value: entry, label: entry }))}
          required
          testId={`${testId}-reason`}
        />
      ) : null}
    </div>
  );
  const entry = lateEntryOf(block, at, late ? reason : undefined);
  const shownError = reading.kind === "future" || reading.kind === "early" ? problem : undefined;
  return { field, at, happenedAt: entry.happenedAt, entry, block, shownError };
}

function lateEntryOf(
  block: string | undefined,
  at: Instant | undefined,
  reason: LateEntryReason | undefined,
): LateEntry {
  if (block !== undefined || at === undefined) return {};
  return { happenedAt: at, ...(reason === undefined ? {} : { lateReason: reason }) };
}

/** What a form that keeps its answers elsewhere holds of these boxes. */
export type LateBoxes = { entry: LateEntry; block: string | undefined };

/**
 * The same boxes for a form drawn only while it is open, whose answers live above it. It says what is
 * typed each time that changes, and starts blank every time it is drawn.
 */
export function LateEntryBoxes({
  onChange,
  ...options
}: Omit<Parameters<typeof useRealTimeField>[0], "resetKey"> & { onChange: (boxes: LateBoxes) => void }) {
  const { field, entry, block } = useRealTimeField(options);
  const { happenedAt, lateReason } = entry;
  useEffect(() => {
    onChange({
      block,
      entry: happenedAt === undefined ? {} : { happenedAt, ...(lateReason === undefined ? {} : { lateReason }) },
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- Only a change in what is typed is reported; a new callback is not one.
  }, [happenedAt, lateReason, block]);
  return field;
}

/** The time box for the discharge, check-in and transfer dialogs, where blank means it happened now. */
export function useEnteredLateField(
  testId: string,
  resetKey?: unknown,
  notBefore?: EnteredLateFloor,
  {
    afterOutageOnly = false,
    label,
    blankHelp,
    placeholder,
  }: { afterOutageOnly?: boolean; label?: string; blankHelp?: string; placeholder?: string } = {},
): RealTimeField {
  return useRealTimeField({
    testId,
    resetKey,
    notBefore,
    lastDayOnly: true,
    afterOutageOnly,
    label,
    help: blankHelp,
    placeholder,
  });
}
