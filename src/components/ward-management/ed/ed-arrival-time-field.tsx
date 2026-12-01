"use client";

import { DateField } from "@/components/wf";
import { calendarDateOf, perthIsoDay, type Instant } from "@/components/ward-management/ward-clock";
import {
  ED_ARRIVAL_EARLIER_DAY,
  ED_ARRIVAL_FUTURE_REFUSAL,
  ED_ARRIVAL_HELPER,
  ED_ARRIVAL_LABEL,
  edArrivalHelperText,
  readEdArrival,
} from "@/components/ward-management/ward-ed-arrival-time";
import { EdTimeBox } from "./ed-referral-choices";
import arrivalStyles from "./ed-arrival-time.module.css";
import missingStyles from "./ed-raise-missing.module.css";
import styles from "./ed.module.css";

export type EdArrivalAnswer = { edArrivalTime: string; edArrivalDate: string; edArrivalEarlierDay: boolean };

/**
 * Item 2 (D-296): "ED arrival time" on the ED's "Ask for a bed" form, second after the patient.
 * One typed time box (the form's own `EdTimeBox`), never prefilled with now. The day is worked out
 * from the time; "Earlier day" adds the form's own date box for an arrival more than a day ago.
 * The helper line turns into "Today · in ED 3 h 10 min" once a real time is typed, so a slip
 * shows before anything is sent.
 */
export function EdArrivalTimeField({
  answer,
  now,
  dayZero,
  missing,
  onChange,
}: {
  answer: EdArrivalAnswer;
  now: Instant;
  dayZero: Date;
  missing: boolean;
  onChange: (next: Partial<EdArrivalAnswer>) => void;
}) {
  const reading = readEdArrival(answer.edArrivalTime, answer.edArrivalDate, now, dayZero);
  const helper =
    reading.kind === "ok"
      ? edArrivalHelperText(reading.arrivedAt, now, dayZero)
      : reading.kind === "future"
        ? ED_ARRIVAL_FUTURE_REFUSAL
        : ED_ARRIVAL_HELPER;
  return (
    <div
      className={`${styles.referralField} ${missing ? missingStyles.missing : ""}`}
      data-testid="ward-ed-referral-ed-arrival"
    >
      <span aria-hidden="true">{ED_ARRIVAL_LABEL}</span>
      <div className={arrivalStyles.boxes}>
        <EdTimeBox
          label={ED_ARRIVAL_LABEL}
          testId="ward-ed-referral-ed-arrival-time"
          invalid={missing || reading.kind === "future"}
          value={answer.edArrivalTime}
          onChange={(edArrivalTime) => onChange({ edArrivalTime })}
        />
        {answer.edArrivalEarlierDay ? (
          <div className={arrivalStyles.dateBox}>
            <DateField
              data-testid="ward-ed-referral-ed-arrival-date"
              aria-label="Date"
              invalid={reading.kind === "future" || undefined}
              value={answer.edArrivalDate}
              onValueChange={(edArrivalDate) => onChange({ edArrivalDate })}
            />
          </div>
        ) : null}
      </div>
      <p
        className={`${arrivalStyles.helperRow} ${reading.kind === "future" ? missingStyles.note : arrivalStyles.helper}`}
        data-state={reading.kind === "ok" ? "read" : undefined}
        data-testid="ward-ed-referral-ed-arrival-helper"
        aria-live="polite"
      >
        <span>{helper}</span>
        {answer.edArrivalEarlierDay ? null : (
          <button
            type="button"
            className={arrivalStyles.earlier}
            data-testid="ward-ed-referral-ed-arrival-earlier-day"
            onClick={() =>
              onChange({
                edArrivalEarlierDay: true,
                // The day the time already reads as, so opening the date changes nothing typed.
                edArrivalDate: perthIsoDay(calendarDateOf(reading.kind === "ok" ? reading.arrivedAt : now, dayZero)),
              })
            }
          >
            {ED_ARRIVAL_EARLIER_DAY}
          </button>
        )}
      </p>
      {missing ? <span className={missingStyles.note}>Not answered</span> : null}
    </div>
  );
}

/** The form's draft fields for a recorded presence (an inbox referral), or blank when none. */
export function edArrivalAnswerFrom(at: Instant | undefined, now: Instant, dayZero: Date): EdArrivalAnswer {
  if (at === undefined || at > now) return { edArrivalTime: "", edArrivalDate: "", edArrivalEarlierDay: false };
  const wrapped = ((at % 1440) + 1440) % 1440;
  const time = `${String(Math.floor(wrapped / 60)).padStart(2, "0")}:${String(wrapped % 60).padStart(2, "0")}`;
  // Within the last day the time alone reads back to the same instant; earlier needs its date.
  const sameFromTime = readEdArrival(time, "", now, dayZero);
  return sameFromTime.kind === "ok" && sameFromTime.arrivedAt === at
    ? { edArrivalTime: time, edArrivalDate: "", edArrivalEarlierDay: false }
    : { edArrivalTime: time, edArrivalDate: perthIsoDay(calendarDateOf(at, dayZero)), edArrivalEarlierDay: true };
}
