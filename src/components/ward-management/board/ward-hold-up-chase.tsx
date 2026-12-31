"use client";

import { useState } from "react";

import { Button, DateField, DayPresets, Field, isoDateAsTyped, parseTypedDate, StatusGlyph } from "@/components/wf";
import { DELAY_OWNER_LABELS, DELAY_OWNERS, type DelayOwner } from "@/components/ward-management/ward-admissions";
import {
  calendarDateOf,
  dayOf,
  MINUTES_PER_DAY,
  perthDayLabel,
  perthIsoDay,
  perthMidnight,
  type Instant,
} from "@/components/ward-management/ward-clock";
import type { HoldUpChase } from "@/components/ward-management/ward-delayed-discharge";

import { ChoiceChips } from "../ward/ward-bed-dossier-bits";
import styles from "./board.module.css";

/** D-333 item 2: who chases a hold-up, always a role from the fixed list and never a name. */
export const OWNER_CHOICES = DELAY_OWNERS.map((owner) => ({ id: owner, label: DELAY_OWNER_LABELS[owner] }));
const OPTIONAL_OWNER_CHOICES = [{ id: "none" as const, label: "Not set" }, ...OWNER_CHOICES];

/** "2026-11-04" as the instant of that Perth midnight on the demo clock; null when not a real day. */
export function dayInstant(iso: string, dayZero: Date): Instant | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/u.exec(iso);
  if (!match) return null;
  const midnight = perthMidnight(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return Math.round((midnight.getTime() - dayZero.getTime()) / 60_000);
}

/** The typed chase-by day: its instant, what is wrong with it, and what the box shows. */
export function useChaseBy(recorded: Instant | null | undefined, now: Instant, dayZero: Date) {
  const recordedDay = recorded != null ? perthIsoDay(calendarDateOf(recorded, dayZero)) : "";
  const [day, setDay] = useState(recordedDay);
  const [typed, setTyped] = useState(isoDateAsTyped(recordedDay));
  const chaseBy = day === "" ? null : dayInstant(day, dayZero);
  const notADay = typed.replace(/\D/gu, "").length >= 8 && parseTypedDate(typed) === null;
  const error = notADay
    ? "Type a real date."
    : // Only a changed day is checked: the saved one may have passed since it was recorded.
      chaseBy !== null && day !== recordedDay && dayOf(chaseBy) < dayOf(now)
      ? "Choose today or a later day."
      : null;
  const pick = (iso: string) => {
    setDay(iso);
    setTyped(isoDateAsTyped(iso));
  };
  // REG-95: a saved chase day that has gone by says so, so it is not read as still to come.
  const passed = chaseBy !== null && day === recordedDay && dayOf(chaseBy) < dayOf(now);
  return { chaseBy, passed, error, day, setDay, typed, setTyped, pick, reset: () => pick(recordedDay) };
}

/** The optional "Chase by" day. Item 194: Today, Tomorrow and +2 days in one tap; later days are typed. */
export function ChaseByField({
  id,
  chase,
  now,
  dayZero,
}: {
  id: string;
  chase: ReturnType<typeof useChaseBy>;
  now: Instant;
  dayZero: Date;
}) {
  const today = dayOf(now);
  return (
    <Field label="Chase by" hint="DD/MM/YYYY, optional" id={id} error={chase.error}>
      <DayPresets
        label="Chase by"
        value={chase.chaseBy !== null ? dayOf(chase.chaseBy) - today : null}
        onPick={(offset) => chase.pick(perthIsoDay(calendarDateOf((today + offset) * MINUTES_PER_DAY, dayZero)))}
        dayLabel={(offset) => perthDayLabel((today + offset) * MINUTES_PER_DAY, dayZero)}
      />
      <DateField
        data-testid={id}
        value={chase.day}
        onValueChange={chase.setDay}
        rawText={chase.typed}
        onRawTextChange={chase.setTyped}
      />
      {chase.passed ? (
        <p className={styles.personLine} data-testid={`${id}-passed`}>
          <StatusGlyph tone="warning" /> This day has passed.
        </p>
      ) : null}
    </Field>
  );
}

/** Who chases the hold-up, "Not set" until the ward picks a role. */
export function OptionalOwnerChips({
  owner,
  onChange,
  testId,
}: {
  owner: DelayOwner | null;
  onChange: (owner: DelayOwner | null) => void;
  testId: string;
}) {
  return (
    <div>
      <span className={styles.readyReasonLabel}>Who chases it</span>
      <ChoiceChips
        label="Who chases it"
        items={OPTIONAL_OWNER_CHOICES}
        value={owner ?? "none"}
        onChange={(id) => onChange(id === "none" ? null : id)}
        testId={testId}
      />
    </div>
  );
}

/**
 * FR-18 (D-708): who chases a recorded hold-up and the day to chase it by, both optional. Mount it
 * per open, so it always starts from what is recorded.
 */
export function HoldUpChaseForm({
  recorded,
  now,
  dayZero,
  onSave,
  onCancel,
}: {
  recorded: HoldUpChase | null;
  now: Instant;
  dayZero: Date;
  onSave: (owner: DelayOwner | null, chaseBy: Instant | null) => void;
  onCancel: () => void;
}) {
  const [owner, setOwner] = useState<DelayOwner | null>(recorded?.owner ?? null);
  const chase = useChaseBy(recorded?.chaseBy, now, dayZero);
  const unchanged = owner === (recorded?.owner ?? null) && chase.chaseBy === (recorded?.chaseBy ?? null);
  // A half-typed day would otherwise be dropped silently by Save.
  const unfinished = chase.chaseBy === null && chase.typed.trim() !== "";
  return (
    <form
      className={styles.barrierSelectGroup}
      data-testid="ward-hold-up-chase-form"
      onSubmit={(event) => {
        event.preventDefault();
        if (!unchanged && !unfinished && chase.error === null) onSave(owner, chase.chaseBy);
      }}
    >
      <OptionalOwnerChips owner={owner} onChange={setOwner} testId="ward-hold-up-chase-owner" />
      <ChaseByField id="ward-hold-up-chase-by" chase={chase} now={now} dayZero={dayZero} />
      <Button
        type="submit"
        variant="sec"
        disabled={unchanged || unfinished || chase.error !== null}
        data-testid="ward-hold-up-chase-save"
      >
        Save
      </Button>
      <Button type="button" variant="ghost" onClick={onCancel}>
        Cancel
      </Button>
    </form>
  );
}
