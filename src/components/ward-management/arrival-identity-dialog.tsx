"use client";

import type { LateEntry } from "@/components/ward-management/ward-entered-late";
import { useId, useState, type ReactNode } from "react";
import { Dialog } from "@/components/wf";
import { useOptionalWardFlowSelect, useWardFlowClock } from "@/components/ward-management/ward-flow-provider";
import { calendarDateOf, formatInstantWithDay, type Instant } from "@/components/ward-management/ward-clock";
import { crewArrivalDiffers, crewArrivalWords } from "@/components/ward-management/ward-crew-arrival-time";
import { arrivalFloor, type JourneySteps } from "@/components/ward-management/ward-entered-late";
import { useEnteredLateField } from "@/components/ward-management/ward-entered-late-field";
import type { Patient } from "@/components/ward-management/ward-patients";
import { formatDateOfBirth, patientAgeYears } from "@/components/ward-management/ward-patients";
import { UMRN_NOT_RECORDED } from "@/components/ward-management/ward-patient-resolver";
import styles from "./arrival-identity-dialog.module.css";

/**
 * The arrival's time, when it is not simply now: D-339 item 3's typed outage time, or which time the
 * ward confirmed when the crew had recorded an earlier arrival (R2-7-17). Never both.
 */
export type ArrivalTimes = LateEntry & { arrivalTime?: "crew" | "now" };

/** The person the check names: the record's own fields, read for display only. */
export type ArrivalIdentityPerson = Pick<Patient, "familyName" | "givenName" | "umrn" | "dateOfBirth">;

/**
 * Walk-through WT-11 (26 Oct 2026): Confirm arrival took one tap with no second identifier, unlike
 * a departure, which checks the name and UMRN first (DA-08). The ward now confirms who is in front
 * of them, and where, before the arrival is recorded. Cancel leaves everything as it was.
 *
 * R-MOVE-10 (Josh, 14 Nov 2026): the ward's last identity check before a bed and a legal form attach
 * to a person. Titled for the ward, it lists three identifiers in one name order (surname first, in
 * capitals as on a wristband), the UMRN, the date of birth with age, and where the person came from.
 */
export function ArrivalIdentityDialog({
  open,
  person,
  identity,
  wardName,
  comingFrom,
  bed,
  onConfirm,
  onClose,
  testId = "ward-arrival-identity",
  confirmDisabledReason,
  children,
  step = "arrival",
  enteredLate,
  crewArrivedAt,
}: {
  open: boolean;
  /** The linked person, when there is one; otherwise the check reads `identity`. */
  person?: ArrivalIdentityPerson;
  /** What to check when no person is linked (initials only, or a name not shown to this desk). */
  identity: string;
  wardName: string;
  /** Where the person is coming from, when known. */
  comingFrom?: string;
  /** MR-21: the bed check-in puts them in ("Bed 07"), so it is never a surprise. */
  bed?: string;
  /** D-339 item 3: `happenedAt` is the typed real time, when `enteredLate` offered it and one was typed. */
  onConfirm: (late: ArrivalTimes) => void;
  onClose: () => void;
  testId?: string;
  /** Why Record check-in cannot be pressed yet, drawn under it; left out, it can. */
  confirmDisabledReason?: string;
  /** A field the arrival needs before it is recorded (D-223: a reason for an old bed count). */
  children?: ReactNode;
  /**
   * Item 5 (30 Nov 2026 rulings): the same three-identifier check before transport collects the
   * person. "collection" words the title and button for the collection; the facts are the same.
   */
  step?: "arrival" | "collection";
  /**
   * D-339 item 3, Q12 (26 Dec 2026): the journey checked in, which offers "When it happened" at any time; a typed
   * time cannot be before its last recorded step. Only callers that send the typed time on to `PATIENT_ARRIVED` turn it on.
   */
  enteredLate?: JourneySteps;
  /**
   * R2-7-17: the time the crew recorded reaching the ward. When it is more than a few minutes before
   * now, the ward sees both times and picks one; otherwise nothing more is asked.
   */
  crewArrivedAt?: Instant;
}) {
  const late = useEnteredLateField(`${testId}-happened-at`, open, arrivalFloor(enteredLate));
  const offerLate = Boolean(enteredLate) && step === "arrival";
  const now = useWardFlowClock(0);
  const timeGroup = useId();
  const [arrivalTime, setArrivalTime] = useState<"crew" | "now" | null>(null);
  // A choice never carries to the next person or the next opening.
  const timeKey = `${open}:${crewArrivedAt}`;
  const [lastTimeKey, setLastTimeKey] = useState(timeKey);
  if (timeKey !== lastTimeKey) {
    setLastTimeKey(timeKey);
    setArrivalTime(null);
  }
  const typedLate = offerLate ? late.happenedAt : undefined;
  // A typed outage time settles it, so the two times are then not asked about.
  const askTime = step === "arrival" && typedLate === undefined && crewArrivalDiffers(crewArrivedAt, now);
  const disabledReason =
    confirmDisabledReason ??
    (offerLate ? late.block : undefined) ??
    (askTime && arrivalTime === null ? "Choose the arrival time." : undefined);
  const dayZero = useOptionalWardFlowSelect("dayZero")?.dayZero;
  const age =
    person?.dateOfBirth && dayZero !== undefined ? patientAgeYears(person, calendarDateOf(now, dayZero)) : undefined;
  return (
    <Dialog
      open={open}
      onClose={onClose}
      size="sm"
      // Audit four #45: one arrival confirm on every desk, Josh's wording of 26 Nov 2026.
      title={step === "collection" ? "Record the person collected?" : "Check in at the ward?"}
      description={
        step === "collection"
          ? `Check the wristband matches before transport takes the person to ${wardName}.`
          : `Check the wristband matches before you record the arrival at ${wardName}.`
      }
      secondary={[{ label: "Not yet", onAction: onClose }]}
      primary={{
        label: step === "collection" ? "Record collected" : "Record check-in",
        onAction: () =>
          onConfirm({
            ...(offerLate ? late.entry : {}),
            ...(askTime && arrivalTime !== null ? { arrivalTime } : {}),
          }),
        ...(disabledReason ? { disabledReason } : {}),
      }}
      data-testid={testId}
    >
      <dl className={styles.facts} data-testid={`${testId}-check`}>
        {person ? (
          <>
            <dt>Name</dt>
            <dd className={styles.name}>
              {person.familyName.toUpperCase()}, {person.givenName}
            </dd>
            <dt>UMRN</dt>
            <dd className={styles.mono}>{person.umrn.trim() || UMRN_NOT_RECORDED}</dd>
            <dt>Date of birth</dt>
            <dd>
              {formatDateOfBirth(person.dateOfBirth)}
              {age !== undefined && Number.isFinite(age) && age >= 0 ? ` · ${age} y` : null}
            </dd>
          </>
        ) : (
          <>
            <dt>Check</dt>
            <dd>{identity}</dd>
          </>
        )}
        {comingFrom ? (
          <>
            <dt>Coming from</dt>
            <dd>{comingFrom}</dd>
          </>
        ) : null}
        {bed ? (
          <>
            <dt>Bed</dt>
            <dd data-testid={`${testId}-bed`}>{bed}</dd>
          </>
        ) : null}
      </dl>
      {askTime ? (
        <fieldset className={styles.times} data-testid={`${testId}-times`}>
          <legend>Which arrival time is right?</legend>
          {(
            [
              ["crew", crewArrivalWords(crewArrivedAt, now)],
              ["now", `Checking in now ${formatInstantWithDay(now, now)}`],
            ] as const
          ).map(([value, words]) => (
            <label key={value}>
              <input
                type="radio"
                name={timeGroup}
                value={value}
                checked={arrivalTime === value}
                onChange={() => setArrivalTime(value)}
              />
              {words}
            </label>
          ))}
        </fieldset>
      ) : null}
      {children}
      {offerLate ? late.field : null}
    </Dialog>
  );
}
