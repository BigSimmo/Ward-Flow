"use client";

import { refocusIfLost } from "@/components/ward-management/refocus-if-lost";
import { useState, type ReactNode } from "react";

import { Button, DateField, DayPresets, Field, isoDateAsTyped, parseTypedDate, StatusGlyph } from "@/components/wf";
import {
  DEFAULT_DELAY_OWNER,
  DELAY_OWNER_LABELS,
  DELAY_OWNERS,
  DELAYED_DISCHARGE_REASONS,
  type DelayedDischargeReason,
  type DelayOwner,
} from "@/components/ward-management/ward-admissions";
import {
  dayOf,
  MINUTES_PER_DAY,
  perthDayLabel,
  perthIsoDay,
  calendarDateOf,
  perthMidnight,
  type Instant,
} from "@/components/ward-management/ward-clock";
import type { WardRaise } from "@/components/ward-management/ward-flow-raise";
import type { WardCommandDispatch } from "@/components/ward-management/ward-shared-client";

import { ChoiceChips } from "../ward/ward-bed-dossier-bits";
import styles from "./board.module.css";

const REASON_CHOICES = DELAYED_DISCHARGE_REASONS.map((reason) => ({ id: reason, label: reason }));
// D-333 item 2: who chases the delay. Offered from the reason's default; the ward can change it.
const OWNER_CHOICES = DELAY_OWNERS.map((owner) => ({ id: owner, label: DELAY_OWNER_LABELS[owner] }));
import type { Occupant } from "./ward-board-model";

/** "2026-11-04" as the instant of that Perth midnight on the demo clock; null when not a real day. */
function dayInstant(iso: string, dayZero: Date): Instant | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/u.exec(iso);
  if (!match) return null;
  const midnight = perthMidnight(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return Math.round((midnight.getTime() - dayZero.getTime()) / 60_000);
}

/**
 * Item 5 (Josh, 9 Nov 2026): "Clinically ready since [date]" and the one reason they have not gone,
 * beside the long-stay hold-up on the board's detail panel. The day is typed in the kit's date box;
 * the reason is chosen from `DELAYED_DISCHARGE_REASONS` as kit chips (Q36). Clearing removes both.
 * Its fields and save sit in one `<form>`, which the shared board holds from the first touch.
 * D-333 item 2 (Josh, 2 Dec 2026): an owner who chases it and an optional chase-by day.
 */
export function ClinicallyReadyControl({
  occupant,
  arrivedAt,
  unitId,
  now,
  dayZero,
  raise,
  dispatchAndReport,
  onClear,
  nameFor,
  linkedReason,
  reasonLink,
  askingWhy,
  holdUp,
}: {
  occupant: Occupant;
  arrivedAt: Instant | null;
  unitId: string;
  now: Instant;
  dayZero: Date;
  raise: WardRaise;
  dispatchAndReport: (record: () => ReturnType<WardCommandDispatch>, success: string, who?: string) => void;
  /** REG-95: clears the record and offers Undo. The screen that stays on raises the toast. */
  onClear: (record: () => ReturnType<WardCommandDispatch>, admissionId: string, who: string) => void;
  nameFor: (admissionId: string) => string;
  /**
   * A2 / CP 23a (Josh, 5 Dec 2026): when given, the reason is the one "Why are they not leaving?"
   * answer, shown read-only (null: that answer is not on the delay list yet), not a second list.
   */
  linkedReason?: DelayedDischargeReason | null;
  /** Where that answer is changed, beside the read-only reason (the board links to the bed record). */
  reasonLink?: ReactNode;
  /** The reason is being asked for beside this form, so the "record why first" line stays out. */
  askingWhy?: boolean;
  /** MOCK-UP CARE-1 (D-394 item 6): the hold-up recorded above when it is not a delay reason. */
  holdUp?: string;
}) {
  const recorded = occupant.clinicallyReady;
  const recordedDay = recorded ? perthIsoDay(calendarDateOf(recorded.since, dayZero)) : "";
  const [day, setDay] = useState(recordedDay);
  const [typed, setTyped] = useState(isoDateAsTyped(recordedDay));
  const [chosenReason, setReason] = useState<DelayedDischargeReason | "">(recorded?.reason ?? "");
  const linked = linkedReason !== undefined;
  const reason: DelayedDischargeReason | "" = linked ? (linkedReason ?? "") : chosenReason;
  const recordedChase = recorded?.chaseBy !== undefined ? perthIsoDay(calendarDateOf(recorded.chaseBy, dayZero)) : "";
  const [owner, setOwner] = useState<DelayOwner | "">(recorded?.owner ?? "");
  const [chaseDay, setChaseDay] = useState(recordedChase);
  const [chaseTyped, setChaseTyped] = useState(isoDateAsTyped(recordedChase));
  // The fields follow the saved record once the store holds it, so a refused Clear leaves them
  // showing what is still recorded (PR #1583 review).
  const recordedKey = recorded
    ? `${recorded.since}|${recorded.reason}|${recorded.owner ?? ""}|${recorded.chaseBy ?? ""}`
    : "";
  const [shownKey, setShownKey] = useState(recordedKey);
  if (recordedKey !== shownKey) {
    setShownKey(recordedKey);
    setDay(recordedDay);
    setTyped(isoDateAsTyped(recordedDay));
    setReason(recorded?.reason ?? "");
    setOwner(recorded?.owner ?? "");
    setChaseDay(recordedChase);
    setChaseTyped(isoDateAsTyped(recordedChase));
  }
  // The owner follows the reason's default until the ward picks one itself.
  const shownOwner: DelayOwner | "" = owner !== "" ? owner : reason !== "" ? DEFAULT_DELAY_OWNER[reason] : "";
  const chaseBy = chaseDay === "" ? null : dayInstant(chaseDay, dayZero);
  const chaseNotADay = chaseTyped.replace(/\D/gu, "").length >= 8 && parseTypedDate(chaseTyped) === null;
  const chaseError = chaseNotADay
    ? "Type a real date."
    : // Only a changed day is checked: the saved one may have passed since it was recorded.
      chaseBy !== null && chaseDay !== recordedChase && dayOf(chaseBy) < dayOf(now)
      ? "Choose today or a later day."
      : null;
  // Item 194 (friction, Josh 18 Dec 2026): Today, Tomorrow and +2 days set the chase day in one tap.
  // A day further out is still typed in the box below, which shows it, so no fourth button is added.
  const today = dayOf(now);
  const chaseOffset = chaseBy !== null ? dayOf(chaseBy) - today : null;
  const offsetDay = (offset: number) => perthIsoDay(calendarDateOf((today + offset) * MINUTES_PER_DAY, dayZero));
  const since = day === "" ? null : dayInstant(day, dayZero);
  const notADay = typed.replace(/\D/gu, "").length >= 8 && parseTypedDate(typed) === null;
  const tooLate = since !== null && dayOf(since) > dayOf(now);
  const tooEarly = since !== null && arrivedAt !== null && dayOf(since) < dayOf(arrivedAt);
  const error = notADay
    ? "Type a real date."
    : tooLate
      ? "Choose today or an earlier day."
      : tooEarly
        ? "Choose a day on or after arrival."
        : null;
  const unchanged =
    recorded !== null &&
    since === recorded.since &&
    reason === recorded.reason &&
    shownOwner === (recorded.owner ?? "") &&
    (chaseBy ?? undefined) === recorded.chaseBy;
  const canRecord = since !== null && reason !== "" && error === null && chaseError === null && !unchanged;
  const name = nameFor(occupant.key);

  return (
    <form
      className={`${styles.barrierSelectGroup} ${styles.fullRowSpaced}`}
      data-testid="ward-board-ready-form"
      onSubmit={(event) => {
        event.preventDefault();
        if (!canRecord) return;
        dispatchAndReport(
          () =>
            raise("SET_CLINICALLY_READY", {
              actingUnitId: unitId,
              admissionId: occupant.key,
              ready: {
                since,
                reason,
                ...(shownOwner !== "" ? { owner: shownOwner } : {}),
                ...(chaseBy !== null ? { chaseBy } : {}),
              },
            }),
          `${name}: clinically ready, waiting on ${reason}.`,
          name,
        );
      }}
    >
      <Field label="Clinically ready since" hint="DD/MM/YYYY" id="ward-board-ready-since" error={error}>
        <DateField
          data-testid="ward-board-ready-since"
          value={day}
          onValueChange={setDay}
          rawText={typed}
          onRawTextChange={setTyped}
        />
      </Field>
      {linked && reason === "" && askingWhy ? null : linked ? (
        <p className={styles.personLine} data-testid="ward-board-ready-reason-linked">
          <span className={styles.readyReasonLabel}>Why not gone</span>{" "}
          {reason !== "" ? reason : "Record why they are not leaving first."} {reasonLink}
        </p>
      ) : (
        <div>
          <span className={styles.readyReasonLabel}>Why not gone</span>
          {holdUp ? (
            <p className={styles.personLine} data-testid="ward-board-ready-reason-ask">
              {holdUp} is recorded. Choose the delay reason it comes under, so it counts in the delay reports.
            </p>
          ) : null}
          <ChoiceChips
            label="Why not gone"
            items={REASON_CHOICES}
            value={reason}
            onChange={setReason}
            testId="ward-board-ready-reason"
          />
        </div>
      )}
      {reason !== "" ? (
        <div>
          <span className={styles.readyReasonLabel}>Who chases it</span>
          <ChoiceChips
            label="Who chases it"
            items={OWNER_CHOICES}
            value={shownOwner}
            onChange={setOwner}
            testId="ward-board-ready-owner"
          />
        </div>
      ) : null}
      {reason !== "" ? (
        <Field label="Chase by" hint="DD/MM/YYYY, optional" id="ward-board-ready-chase" error={chaseError}>
          <DayPresets
            label="Chase by"
            value={chaseOffset}
            onPick={(offset) => {
              const iso = offsetDay(offset);
              setChaseDay(iso);
              setChaseTyped(isoDateAsTyped(iso));
            }}
            dayLabel={(offset) => perthDayLabel((today + offset) * MINUTES_PER_DAY, dayZero)}
          />
          <DateField
            data-testid="ward-board-ready-chase"
            value={chaseDay}
            onValueChange={setChaseDay}
            rawText={chaseTyped}
            onRawTextChange={setChaseTyped}
          />
          {/* REG-95: a saved chase day that has gone by says so, so it is not read as still to come. */}
          {chaseBy !== null && chaseDay === recordedChase && dayOf(chaseBy) < today ? (
            <p className={styles.personLine} data-testid="ward-board-ready-chase-passed">
              <StatusGlyph tone="warning" /> This day has passed.
            </p>
          ) : null}
        </Field>
      ) : null}
      <Button type="submit" variant="sec" disabled={!canRecord} data-testid="ward-board-ready-record">
        {recorded ? "Update" : "Record ready"}
      </Button>
      {recorded ? (
        <Button
          type="button"
          variant="ghost"
          data-testid="ward-board-ready-clear"
          onClick={(event) => {
            const form = event.currentTarget.form;
            refocusIfLost(
              () => form?.querySelector<HTMLElement>("input:not(:disabled), button:not(:disabled)") ?? null,
            );
            onClear(
              () => raise("SET_CLINICALLY_READY", { actingUnitId: unitId, admissionId: occupant.key, ready: null }),
              occupant.key,
              name,
            );
          }}
        >
          Clear ready date
        </Button>
      ) : null}
    </form>
  );
}
