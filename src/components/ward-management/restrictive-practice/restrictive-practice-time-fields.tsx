"use client";

import { useState } from "react";
import { Checkbox, DateField, Field } from "@/components/wf";
import {
  dayOf,
  formatClock24,
  formatInstantWithDay,
  MINUTES_PER_DAY,
  minuteOfDayFromClockText,
  pastInstantFromClockText,
  perthDateTimeLocal,
  type Instant,
} from "../ward-clock";
import { useWardFlowSelect } from "../ward-flow-provider";
import {
  isLateRestrictivePracticeEntry,
  LATE_POST_DOWNTIME_ENTRY,
  LATE_POST_DOWNTIME_LABEL,
  typedTimeRefusal,
  type RestrictivePracticeLateEntryReason,
} from "./ward-restrictive-practice";

export function useRestrictivePracticeTime(now: Instant, after?: Instant, allowLateEntry = false) {
  const { dayZero } = useWardFlowSelect("dayZero");
  const [text, setClockText] = useState("");
  const [date, setDateText] = useState("");
  const [rawDate, setRawDate] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const dateEntered = rawDate.trim() !== "";
  const clockMinute = minuteOfDayFromClockText(text);
  const datedMoment =
    date && clockMinute !== undefined ? perthDateTimeLocal(`${date}T${formatClock24(clockMinute)}`) : undefined;
  const at = dateEntered
    ? datedMoment && Math.round((datedMoment.getTime() - dayZero.getTime()) / 60_000)
    : pastInstantFromClockText(text, now);
  const late = allowLateEntry && at !== undefined && isLateRestrictivePracticeEntry(at, now);
  const reason: RestrictivePracticeLateEntryReason | undefined =
    late && confirmed ? LATE_POST_DOWNTIME_ENTRY : undefined;
  // A clock-only end time ahead of today's clock rolls back to yesterday. The nearer reading
  // explains an apparent end-before-start when today's reading would be in the future.
  const aheadOfNow =
    !dateEntered && after !== undefined && at !== undefined && at < after && at + MINUTES_PER_DAY - now < now - at;
  const refusal =
    text.trim() === ""
      ? "Type the time first."
      : at === undefined
        ? dateEntered && clockMinute !== undefined
          ? "Choose a valid date."
          : "Type the time, like 2:30 pm or 14:30."
        : aheadOfNow
          ? "The time cannot be later than now"
          : typedTimeRefusal(at, now, after, allowLateEntry ? { reason } : undefined);

  // MOCK-UP CARE-11: a clock-only time later than now reads as yesterday; the form says so.
  const rolledBackNote =
    !dateEntered && at !== undefined && !refusal && dayOf(at) < dayOf(now)
      ? `Records as ${formatInstantWithDay(at, now)}`
      : undefined;
  return {
    at,
    refusal,
    rolledBackNote,
    text,
    setText(value: string) {
      setClockText(value);
      setConfirmed(false);
    },
    date,
    setDate(value: string) {
      setDateText(value);
      setConfirmed(false);
    },
    rawDate,
    setRawDate,
    allowLateEntry,
    late,
    confirmed,
    setConfirmed,
    lateEntryReason: reason,
    clear() {
      setClockText("");
      setDateText("");
      setRawDate("");
      setConfirmed(false);
    },
  };
}

export function RestrictivePracticeDateFields({
  label,
  time,
}: {
  label: string;
  time: ReturnType<typeof useRestrictivePracticeTime>;
}) {
  if (!time.allowLateEntry) return null;
  return (
    <>
      {time.rolledBackNote ? (
        <p role="status" data-testid="ward-rp-rolled-back">
          <strong>{time.rolledBackNote}.</strong> Add a date if that is wrong.
        </p>
      ) : null}
      <Field label={`${label} date (optional)`}>
        <DateField
          value={time.date}
          onValueChange={time.setDate}
          rawText={time.rawDate}
          onRawTextChange={time.setRawDate}
        />
      </Field>
      {time.late ? (
        <Checkbox
          label={LATE_POST_DOWNTIME_LABEL}
          checked={time.confirmed}
          onChange={(event) => time.setConfirmed(event.target.checked)}
        />
      ) : null}
    </>
  );
}
