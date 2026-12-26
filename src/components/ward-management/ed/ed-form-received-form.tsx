"use client";

import { useState } from "react";
import { ignoreUnavailableActivation } from "@/components/primitive-recipes/ignore-unavailable-activation";
import { DateField, DisabledReason, ListPicker } from "@/components/wf";
import { LATE_ENTRY_REASONS, type LateEntryReason } from "@/components/ward-management/ward-clinical-reasons";
import { needsLateReason } from "@/components/ward-management/ward-entered-late";
import { calendarDateOf, perthClock24, perthIsoDay, type Instant } from "@/components/ward-management/ward-clock";
import { EdTimeBox } from "./ed-referral-choices";
import { instantFromDateAndTimeInputs } from "./ed-screen-model";
import styles from "./ed.module.css";

/**
 * REG-5: when the form was received, filled with the time it was opened and editable. The date box
 * is here so a form received before midnight is never read as today's. Records the receipt only: it
 * starts no clock (D-70). More than 24 hours ago asks for a listed reason (Q12, 26 Dec 2026).
 */
export function EdFormReceivedForm({
  movementId,
  patientName,
  now,
  dayZero,
  onSave,
  formRef,
}: {
  movementId: string;
  patientName: string;
  now: Instant;
  dayZero: Date;
  onSave: (received: { receivedAt: Instant; lateReason?: LateEntryReason }) => void;
  /** Called with the box as it opens, so the page can bring it into view. */
  formRef?: (form: HTMLElement | null) => void;
}) {
  const [date, setDate] = useState(() => perthIsoDay(calendarDateOf(now, dayZero)));
  const [time, setTime] = useState(() => perthClock24(calendarDateOf(now, dayZero)));
  const receivedAt = instantFromDateAndTimeInputs(date, time, dayZero);
  const [chosen, setChosen] = useState<string | null>(null);
  const late = receivedAt !== undefined && receivedAt <= now && needsLateReason(receivedAt, now);
  const lateReason = late ? LATE_ENTRY_REASONS.find((entry) => entry === chosen) : undefined;
  const blocked =
    receivedAt === undefined
      ? "Enter the date and time received first."
      : receivedAt > now
        ? "The time received can't be later than now. Check the date and time."
        : late && lateReason === undefined
          ? "Choose why it is entered late."
          : undefined;
  const reasonId = `ed-form-received-reason-${movementId}`;
  return (
    <form
      ref={formRef}
      tabIndex={-1}
      className={styles.declineForm}
      onSubmit={(event) => {
        event.preventDefault();
        if (blocked || receivedAt === undefined) return;
        onSave({ receivedAt, ...(lateReason === undefined ? {} : { lateReason }) });
      }}
      data-testid={`ed-form-received-${movementId}`}
    >
      <fieldset className={styles.declineFieldset}>
        <legend className={styles.declineLegend}>{`Form 1A received for ${patientName}`}</legend>
        <label className={styles.referralField}>
          Date
          <DateField data-testid={`ed-form-received-date-${movementId}`} value={date} onValueChange={setDate} />
        </label>
        <div className={styles.referralField}>
          <span aria-hidden="true">Time</span>
          <EdTimeBox
            label="Time received"
            testId={`ed-form-received-time-${movementId}`}
            value={time}
            onChange={setTime}
          />
        </div>
        {late ? (
          <ListPicker
            label="Why it is entered late"
            placeholder="Choose a reason"
            value={chosen}
            onChange={setChosen}
            options={LATE_ENTRY_REASONS.map((entry) => ({ value: entry, label: entry }))}
            required
            testId={`ed-form-received-late-${movementId}`}
          />
        ) : null}
      </fieldset>
      <button
        type="submit"
        className={styles.declineSubmit}
        aria-disabled={blocked ? "true" : undefined}
        aria-describedby={blocked ? reasonId : undefined}
        title={blocked}
        onClick={blocked ? ignoreUnavailableActivation : undefined}
        data-testid={`ed-form-received-save-${movementId}`}
      >
        Save time received
      </button>
      {blocked ? <DisabledReason id={reasonId}>{blocked}</DisabledReason> : null}
    </form>
  );
}
