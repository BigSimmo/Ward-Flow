"use client";

import { useState, type FormEvent } from "react";
import { Button, DayPresets, Stepper, TimeField } from "@/components/wf";
import { GatedButton, permitFromRoleGate } from "@/components/ward-management/shell/gated-action";
import { dayOf, formatInstantWithDay, type Instant } from "../ward-clock";
import { clockInputValue } from "../capacity/planned-admissions-draft";
import { useWardFlowClock, useWardFlowSelect } from "../ward-flow-provider";
import { useWardRaise } from "../ward-flow-raise";
import { useStayStepUndo } from "../use-stay-step-undo";
import { ColleagueEntryLine, dischargeDateEntry, REPLACE_LABEL, useColleagueEntry } from "../ward-colleague-entry";
import { useWardFormSave } from "../use-ward-form-save";
import { useRoleGate, useRouteRole } from "../ward-role-gate";
import { DISCHARGE_DAYS, dayOptionLabel, typedTimeToInstant } from "../patients/patient-ward-change-card";
import { DischargeDateForecastNote } from "@/components/ward-management/discharge-date-forecast-note";
import { DischargeDateMoveReason } from "@/components/ward-management/discharge-date-move-reason";
import type { DelayedDischargeReason } from "../ward-admissions";
import styles from "./ward-drawer-discharge-date.module.css";

/**
 * Walk-through WT-16 (26 Oct 2026): the bed drawer showed "No date" for going out with no way to
 * set it, so only the coordinator could. The nurse in charge now sets or changes the expected
 * discharge date here, with the same days and typed time as the Patient page. The time is the
 * one typed; nothing is worked out. Changing a recorded date opens on that date, so a nudge is
 * one change, and Save waits until it is moved.
 *
 * Form rule (design audit, Josh's card 3, 5 Nov 2026): a time that has already passed warns and
 * still saves as typed. Save is unavailable only with no readable time or no change.
 */
export function WardDrawerDischargeDate({
  admissionId,
  unitId,
  recordedAt,
}: {
  admissionId: string;
  unitId: string;
  /** The expected discharge already recorded, or null. */
  recordedAt: Instant | null;
}) {
  const { dayZero, admissions, leaveBeds } = useWardFlowSelect("dayZero", "admissions", "leaveBeds");
  const now = useWardFlowClock();
  const routeRole = useRouteRole();
  const raise = useWardRaise(routeRole);
  const gate = useRoleGate()("UPDATE_EXPECTED_DISCHARGE", `drawer-${admissionId}`);
  const save = useWardFormSave(`drawer-discharge-${admissionId}`);
  const offerUndo = useStayStepUndo(routeRole);
  const [open, setOpen] = useState(false);
  const [day, setDay] = useState(0);
  const [laterOpen, setLaterOpen] = useState(false);
  const [time, setTime] = useState("");
  const [reason, setReason] = useState<DelayedDischargeReason | null>(null);
  const [openedAt, setOpenedAt] = useState(now);
  const colleague = useColleagueEntry(
    open ? admissionId : null,
    dischargeDateEntry(
      admissions.find((stay) => stay.id === admissionId),
      leaveBeds,
      now,
    ),
  );
  const parsed = typedTimeToInstant(time, day, openedAt);
  const dayFromToday = day + dayOf(openedAt) - dayOf(now);
  const dayLabel =
    dayFromToday === -1
      ? "Yesterday"
      : dayFromToday < 0
        ? `${-dayFromToday} days ago`
        : dayOptionLabel(dayFromToday, now, dayZero);
  const past = parsed !== undefined && parsed <= now;
  const unchanged = parsed !== undefined && parsed === recordedAt;
  const hasDate = recordedAt !== null;
  // The recorded day and time, when it is still on the day list; otherwise today and a blank time.
  const recordedDay = recordedAt === null ? undefined : dayOf(recordedAt) - dayOf(now);
  const startOnRecorded = recordedDay !== undefined && DISCHARGE_DAYS.includes(recordedDay);
  if (!open) {
    // Demo-Actions-AC1-3: a desk that can never set the date is not offered it (F-54). GatedButton
    // draws permit()'s answer: hidden, disabled with its reason, or enabled (D-192 item 5, D-223).
    if (gate.never) return null;
    return (
      <span className={styles.opener}>
        <GatedButton
          permit={permitFromRoleGate(gate)}
          variant="ghost"
          size="sm"
          onPress={() => {
            save.forget();
            setOpenedAt(now);
            setDay(startOnRecorded ? recordedDay : 0);
            setReason(null);
            setTime(startOnRecorded && recordedAt !== null ? clockInputValue(recordedAt) : "");
            setOpen(true);
          }}
          data-testid="ward-drawer-discharge-date-open"
        >
          {hasDate ? "Change discharge date" : "Set discharge date"}
        </GatedButton>
      </span>
    );
  }
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (unchanged || parsed === undefined || !gate.allowed) return;
    save.submit(
      () =>
        raise("UPDATE_EXPECTED_DISCHARGE", {
          admissionId,
          expectedDischargeAt: parsed,
          // D-339 item 4: an optional reason, only when a recorded date is being moved.
          ...(hasDate && reason !== null ? { reason } : {}),
          ...(routeRole === "ward" ? { actingUnitId: unitId } : {}),
        }),
      (outcome) => {
        setOpen(false);
        setTime("");
        setDay(0);
        setLaterOpen(false);
        offerUndo("discharge-date", admissionId, unitId, outcome);
      },
    );
  };
  return (
    <form
      className={styles.form}
      onSubmit={submit}
      aria-label="Set discharge date"
      data-testid="ward-drawer-discharge-date"
    >
      <DischargeDateForecastNote />
      {/* Item 7 (18 Dec 2026): Today, Tomorrow and +2 days, in place of the day stepper (WH1). A date
          further out shows in the stepper below, so the presets carry no extra picked button. */}
      <div className={styles.day} data-testid="ward-drawer-discharge-day" data-day-label={dayLabel}>
        <span>Day</span>
        <DayPresets
          label="Expected discharge day"
          value={day}
          unavailable={save.pending}
          onPick={(offset) => {
            setLaterOpen(false);
            setDay(offset);
          }}
          dayLabel={(offset) => dayOptionLabel(offset + dayOf(openedAt) - dayOf(now), now, dayZero)}
        />
        {/* Leaving dates past +2 days stay reachable (the stepper had 0 to 42): one quiet "Later
            date" button reveals the stepper from day 3. It is not shown on top by default. */}
        {laterOpen || day > 2 ? (
          <Stepper
            noun="discharge day"
            unavailable={save.pending}
            value={Math.max(day, 3)}
            min={3}
            max={DISCHARGE_DAYS.length - 1}
            onChange={(value) => {
              if (!save.pending) setDay(value);
            }}
            display={dayLabel}
            valueText={dayLabel}
          />
        ) : (
          <Button
            variant="ghost"
            size="sm"
            aria-disabled={save.pending || undefined}
            onClick={() => {
              if (save.pending) return;
              setLaterOpen(true);
              setDay(3);
            }}
            data-testid="ward-drawer-discharge-later"
          >
            Later date
          </Button>
        )}
      </div>
      <label>
        Expected discharge time
        <TimeField disabled={save.pending} value={time} onValueChange={setTime} />
      </label>
      <p className={styles.hint} aria-live="polite" data-testid="ward-drawer-discharge-date-hint">
        {parsed === undefined
          ? "Type the time"
          : unchanged
            ? "Change the day or time to save"
            : past
              ? `${formatInstantWithDay(parsed, now)}. That time has passed.`
              : formatInstantWithDay(parsed, now)}
      </p>
      {hasDate ? <DischargeDateMoveReason value={reason} onChange={setReason} unavailable={save.pending} /> : null}
      {save.error ? <p role="alert">{save.error}</p> : null}
      <ColleagueEntryLine entry={colleague} now={now} />
      <div className={styles.actions}>
        <Button
          variant="pri"
          size="sm"
          type="submit"
          reasonDisplay="tooltip"
          disabledReason={
            save.pending
              ? "Saving"
              : parsed === undefined
                ? "Type the time"
                : unchanged
                  ? "Change the day or time to save"
                  : undefined
          }
        >
          {colleague ? REPLACE_LABEL : "Save date"}
        </Button>
        <Button variant="sec" size="sm" onClick={() => setOpen(false)}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
