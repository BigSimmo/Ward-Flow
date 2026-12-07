"use client";

import { useState, type FormEvent } from "react";
import { Button, Stepper, TimeField } from "@/components/wf";
import { GatedButton, permitFromRoleGate } from "@/components/ward-management/shell/gated-action";
import { dayOf, formatInstantWithDay, type Instant } from "../ward-clock";
import { clockInputValue } from "../capacity/planned-admissions-draft";
import { useWardFlowClock, useWardFlowSelect } from "../ward-flow-provider";
import { useWardRaise } from "../ward-flow-raise";
import { useWardFormSave } from "../use-ward-form-save";
import { useUndoableStep } from "../use-undoable-step";
import { useRoleGate, useRouteRole } from "../ward-role-gate";
import { DISCHARGE_DAYS, dayOptionLabel, typedTimeToInstant } from "../patients/patient-ward-change-card";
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
  const { dayZero, dispatch, rejections } = useWardFlowSelect("dayZero", "dispatch", "rejections");
  const now = useWardFlowClock();
  const routeRole = useRouteRole();
  // D-411 (Josh, 7 Dec 2026): a date saved by mistake comes back from its toast.
  const { offer: offerUndo } = useUndoableStep({ dispatch, rejections, now, routeRole });
  const raise = useWardRaise(routeRole);
  const gate = useRoleGate()("UPDATE_EXPECTED_DISCHARGE", `drawer-${admissionId}`);
  const save = useWardFormSave(`drawer-discharge-${admissionId}`);
  const [open, setOpen] = useState(false);
  const [day, setDay] = useState(0);
  const [time, setTime] = useState("");
  const [reason, setReason] = useState<DelayedDischargeReason | null>(null);
  const [openedAt, setOpenedAt] = useState(now);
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
        offerUndo(
          {
            success: "Discharge date saved",
            undo: (at) => ({
              type: "UNDO_STAY_STEP",
              role: routeRole,
              now: at,
              aspect: "discharge-date",
              admissionId,
              ...(routeRole === "ward" ? { actingUnitId: unitId } : {}),
            }),
            undone: "Undone: Discharge date",
          },
          { completion: outcome },
        );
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
      {/* WH1 (Josh, 3 Nov 2026): the kit stepper in place of a 43 row browser drop-down. */}
      <div className={styles.day}>
        <span>Day</span>
        <Stepper
          noun="discharge day"
          unavailable={save.pending}
          value={day}
          min={0}
          max={DISCHARGE_DAYS.length - 1}
          onChange={(value) => {
            if (!save.pending) setDay(value);
          }}
          display={dayLabel}
          valueText={dayLabel}
          valueTestId="ward-drawer-discharge-day"
        />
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
          Save date
        </Button>
        <Button variant="sec" size="sm" onClick={() => setOpen(false)}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
