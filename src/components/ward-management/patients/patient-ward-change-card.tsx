"use client";

import type { LateEntry } from "@/components/ward-management/ward-entered-late";
import { LateEntryBoxes, onPerthDate, type LateBoxes } from "@/components/ward-management/ward-entered-late-field";
import {
  ColleagueEntryLine,
  REPLACE_LABEL,
  useColleagueEntry,
  type RecordedEntry,
} from "@/components/ward-management/ward-colleague-entry";
import { useId, useState } from "react";
import { CalendarDays, DoorOpen, Stethoscope, UserRoundX } from "lucide-react";
import {
  Button,
  Card,
  CardHead,
  cx,
  DateField,
  DisabledReason,
  ListPicker,
  Segmented,
  Sheet,
  StatusGlyph,
  timeTextWrong,
  useIsPhone,
} from "@/components/wf";
import {
  MINUTES_PER_DAY,
  perthDayLabel,
  formatInstant,
  formatInstantWithDay,
  minuteOfDayFromClockText,
  splitDuration,
  type Instant,
} from "@/components/ward-management/ward-clock";
import { inferLeaveSpan, type LeaveSpan } from "@/components/ward-management/ward-model-leave";
import type { RoleLimit } from "@/components/ward-management/ward-role-gate";
import { DischargeDateForecastNote } from "@/components/ward-management/discharge-date-forecast-note";
import { ALREADY_LEFT_REASONS, type AlreadyLeftReason } from "@/components/ward-management/ward-clinical-reasons";
import styles from "./patient-ward-change-card.module.css";

/** "return": D-332 item 12, "Change return time" while the person is on leave. */
export type WardChangeForm = "none" | "leave" | "discharge" | "return";
export type LeaveKind = "off_ward" | "medical_trip";
export type RecordLeave = (
  expectedReturn: Instant,
  kind: LeaveKind,
  psychiatristAuthorised?: boolean,
  carerTold?: boolean,
  span?: LeaveSpan,
  /** Clinical sitting 26 Dec 2026, Q22 and Q27g. */
  extra?: { returnTimeNotKnown?: true; alreadyLeftReason?: AlreadyLeftReason } & LateEntry,
) => void;
export type { LeaveSpan };

const LEAVE_DAYS = [0, 1, 2, 3, 7] as const;
const ANOTHER_DATE = "another";
/** A planned discharge can sit weeks out (seeded stays run 8 to 10 days ahead), so offer six weeks. */
export const DISCHARGE_DAYS = Array.from({ length: 43 }, (_, day) => day);

/** "Today", "Tomorrow" or "In 9 days", with the calendar date for anything further out. */
export function dayOptionLabel(day: number, now: Instant, dayZero: Date): string {
  if (day === 0) return "Today";
  if (day === 1) return "Tomorrow";
  const instant = Math.floor(now / MINUTES_PER_DAY) * MINUTES_PER_DAY + day * MINUTES_PER_DAY;
  return `In ${day} days, ${perthDayLabel(instant, dayZero)}`;
}

/** v10 phone: the leave sheet offers four return times as chips (a past one is not offered). */
const LEAVE_PRESETS = [
  { id: "13", time: "13:00", day: 0 },
  { id: "16", time: "16:00", day: 0 },
  { id: "18", time: "18:00", day: 0 },
  { id: "t10", time: "10:00", day: 1 },
] as const;

/** A preset chip's words on the screen's am/pm face: "1:00 pm", "Tomorrow 10:00 am". */
function leavePresetLabel(preset: (typeof LEAVE_PRESETS)[number]): string {
  const clock = formatInstant(minuteOfDayFromClockText(preset.time) ?? 0);
  return preset.day === 0 ? clock : `Tomorrow ${clock}`;
}

const KIND_LABELS: Record<LeaveKind, string> = { off_ward: "Off-ward leave", medical_trip: "Medical trip" };

/**
 * A typed time on a chosen day, as an instant: 24-hour ("14:30", "1430") or am/pm ("2:30 pm"), by the
 * one clock-text rule (D-254). Undefined when the time is not a real clock time.
 */
export function typedTimeToInstant(time: string, dayOffset: number, now: Instant): Instant | undefined {
  const minute = minuteOfDayFromClockText(time);
  if (minute === undefined) return undefined;
  return Math.floor(now / MINUTES_PER_DAY) * MINUTES_PER_DAY + dayOffset * MINUTES_PER_DAY + minute;
}

/** The same typed time on a typed date (YYYY-MM-DD, "" for none yet), or undefined until both are real. */
function typedTimeOnDate(time: string, date: string, dayZero: Date): Instant | undefined {
  const minute = minuteOfDayFromClockText(time);
  const midnight = date === "" ? undefined : onPerthDate(date, "00:00", dayZero);
  return minute === undefined || midnight === undefined ? undefined : midnight + minute;
}

/**
 * The ward's changes to a stay, from the Patient page: start leave with a typed return time, record
 * them gone to ED, or set the expected discharge date. Every time here is one a person typed. A leave
 * return time must be later than now; a discharge time that has passed warns and still saves.
 * Absence without leave stays on the status card.
 */
export function PatientWardChangeCard({
  now,
  dayZero,
  form,
  pending = false,
  onFormChange,
  onRecordLeave,
  onGoneToEd,
  onSaveDischarge,
  refusal,
  saveError,
  roleLimit,
  dischargeInBar = false,
  leaveLegal,
  embedded = false,
  onMarkAbsent,
  onChangeReturn,
  onReturnedEarlier,
  leaveStop,
  recordedDischarge = null,
}: {
  now: Instant;
  dayZero: Date;
  form: WardChangeForm;
  pending?: boolean;
  onFormChange: (form: WardChangeForm) => void;
  /** `psychiatristAuthorised` is the tick's answer, given only when the person is on an order (#101). */
  onRecordLeave: RecordLeave;
  onGoneToEd: () => void;
  onSaveDischarge: (expectedDischargeAt: Instant) => void;
  /** The engine's reason when it refused the last change made here. */
  refusal?: string;
  /** The save outcome verbatim: an uncertain save must not be presented as a definite refusal. */
  saveError?: string;
  /** Why the route's role may not raise this event, or undefined; `null` leaves its button out (F-54). */
  roleLimit: RoleLimit;
  /** v10 phone: the discharge date is the pinned bar's primary, so the chip row leaves it out. */
  dischargeInBar?: boolean;
  /**
   * Audit S-32 (13 Oct 2026): the legal form and status shown in the leave sheet, and whether the
   * person is on an order (then the sheet says leave needs the psychiatrist's authority). A prompt,
   * never a block: the ward or coordinator still records the leave.
   */
  leaveLegal?: { form: string; onOrder: boolean };
  /**
   * Josh's approved list (3 Nov 2026): the row sits inside the On ward card as its one action row,
   * in place of a separate Record a change card. Same buttons, forms and test ids.
   */
  embedded?: boolean;
  /** Mark absent, moved here from the old Leave cell so the On ward card has one action row. */
  onMarkAbsent?: () => void;
  /**
   * D-332 (Josh, 2 Dec 2026), item 12: given while the person is on leave. The row then offers only
   * "Change return time", a typed day and time like Start leave's; the earlier time is kept.
   */
  onChangeReturn?: (expectedReturn: Instant, returnTimeNotKnown?: true) => void;
  /** Q12 (26 Dec 2026): records a return after it happened, at its real time. */
  onReturnedEarlier?: () => void;
  /**
   * Clinical sitting 26 Dec 2026, Q27g: why leave cannot start now (seclusion in use). Leave the
   * person has already gone on is still recorded, with a reason from the list.
   */
  leaveStop?: string;
  /** R2-11-2: the discharge date now on the stay, shown when a colleague saved it while the form was open. */
  recordedDischarge?: RecordedEntry | null;
}) {
  const colleague = useColleagueEntry(form === "discharge" ? form : null, recordedDischarge);
  const [time, setTime] = useState("");
  const [day, setDay] = useState(0);
  // R2-46-13 (questions page no. 94, 26 Dec 2026): any return date, typed after "Another date".
  const [otherDate, setOtherDate] = useState<string | null>(null);
  // A9-15 (Audit 9, Josh 13 Nov 2026: no clinical choice starts selected): no kind of leave and no
  // return time is chosen until the nurse chooses them, and Record leave waits for both.
  const [kind, setKind] = useState<LeaveKind | "">("");
  // #101 (Josh, 27 Oct 2026): for a patient on an order, the ward ticks that the treating
  // psychiatrist authorised the leave. Unticked is a warning, never a block. Opens unticked, and the
  // answer is saved on the leave.
  const [authorised, setAuthorised] = useState(false);
  // Item 15 (27a): the advisory "carer or nominated person told" tick, as admission, transfer and
  // discharge ask. Opens unticked, is saved on the leave, and never blocks Record leave.
  const [carerTold, setCarerTold] = useState(false);
  // Josh, 5 Dec 2026: Day or Overnight. Until the nurse picks one it follows the return time (after
  // midnight or a later day reads Overnight); picking one keeps it whatever the time becomes.
  const [spanChoice, setSpanChoice] = useState<LeaveSpan | null>(null);
  /* v10 Patient, phone: "Record a change" is a heading over a row of chips, and the form rises
   * as a bottom sheet with Cancel beside its one primary. Desktop and tablet keep the card. */
  const isPhone = useIsPhone();
  // Phone leave: a preset return time is chosen from the chips (none is chosen for the nurse, A9-15);
  // "Other time" opens the typed day and time.
  const [presetId, setPresetId] = useState<string | null>(null);
  const [customTime, setCustomTime] = useState(false);
  // Q22: no return time is known, so staff type when to check instead.
  const [notKnown, setNotKnown] = useState(false);
  // Q27g: why leave is recorded although it could not start now. Chosen, never typed.
  const [leftReason, setLeftReason] = useState<AlreadyLeftReason | "">("");
  // Q12: when they really left, when leave is entered after they went.
  const [late, setLate] = useState<LateBoxes>();
  const alreadyLeft = form === "leave" && leaveStop !== undefined;
  const baseId = useId();
  const failureMessage = saveError ?? (refusal ? `Not recorded: ${refusal}` : undefined);
  const futurePresets = LEAVE_PRESETS.filter((preset) => {
    const at = typedTimeToInstant(preset.time, preset.day, now);
    return at !== undefined && at > now;
  });
  const phonePresets = isPhone && form === "leave" && !customTime && !notKnown;
  const preset = phonePresets ? futurePresets.find((option) => option.id === presetId) : undefined;
  const parsed = preset
    ? typedTimeToInstant(preset.time, preset.day, now)
    : otherDate === null
      ? typedTimeToInstant(time, day, now)
      : typedTimeOnDate(time, otherDate, dayZero);
  const future = parsed !== undefined && parsed > now;
  // Form rule (design audit, Josh's card 3, 5 Nov 2026), as on the bed drawer: a discharge time
  // that has passed warns and still saves as typed. A leave return time stays future-only.
  const span: LeaveSpan = spanChoice ?? (parsed === undefined ? "day" : inferLeaveSpan(now, parsed));
  const canSave =
    parsed !== undefined &&
    (future || form === "discharge") &&
    (form !== "leave" || kind !== "") &&
    (!alreadyLeft || leftReason !== "") &&
    (form !== "leave" || late?.block === undefined);
  const leaveTime = form === "leave" || form === "return";
  // REG-267: a finished time that does not exist is named under its box, and Record leave says what is missing.
  const badTime = !phonePresets && parsed === undefined && timeTextWrong(time);
  const missingTime = parsed === undefined || !future;
  const missing =
    pending || canSave || !leaveTime
      ? undefined
      : form === "leave" && kind === ""
        ? missingTime
          ? "Choose the kind of leave and a return time"
          : "Choose the kind of leave"
        : missingTime
          ? "Choose a return time"
          : alreadyLeft && leftReason === ""
            ? "Choose a reason"
            : undefined;
  const missingLine = missing ? (
    <div className={styles.missing} role="status">
      <DisabledReason id={`${baseId}-pn-missing`}>{missing}</DisabledReason>
    </div>
  ) : null;
  const formTitle = alreadyLeft
    ? "Already left"
    : form === "leave"
      ? "Start leave"
      : form === "return"
        ? "Change return time"
        : "Set discharge date";
  const saveLabel =
    form === "leave"
      ? "Record leave"
      : form === "return"
        ? "Save return time"
        : colleague
          ? REPLACE_LABEL
          : "Save date";
  // F-54 (A9-35): `null` is a change this desk can never record, so its button is left out.
  const leaveLimit = roleLimit("RECORD_LEAVE_BED");
  const edLimit = roleLimit("RECORD_AWAY_AT_EMERGENCY_DEPARTMENT");
  const dischargeLimit = roleLimit("UPDATE_EXPECTED_DISCHARGE");
  const absentLimit = roleLimit("RECORD_ABSENT_WITHOUT_LEAVE");
  const returnLimit = roleLimit("CHANGE_LEAVE_RETURN_TIME");
  const returnedLimit = roleLimit("END_LEAVE_BED");

  function toggle(next: Exclude<WardChangeForm, "none">) {
    if (pending) return;
    onFormChange(form === next ? "none" : next);
    setTime("");
    setDay(0);
    setOtherDate(null);
    setKind("");
    setAuthorised(false);
    setCarerTold(false);
    setSpanChoice(null);
    setPresetId(null);
    setCustomTime(false);
    setNotKnown(false);
    setLeftReason("");
  }

  const chipRow = onChangeReturn ? (
    <div className={styles.changeRow}>
      {returnLimit === null ? null : (
        <Button
          className={styles.tap}
          size="sm"
          icon={CalendarDays}
          aria-pressed={form === "return"}
          disabledReason={pending ? "Saving change…" : returnLimit}
          reasonDisplay="tooltip"
          onClick={() => toggle("return")}
        >
          Change return time
        </Button>
      )}
      {onReturnedEarlier && returnedLimit !== null ? (
        <Button
          className={styles.tap}
          size="sm"
          icon={DoorOpen}
          disabledReason={pending ? "Saving change…" : returnedLimit}
          reasonDisplay="tooltip"
          onClick={onReturnedEarlier}
          data-testid="ward-patient-returned-earlier"
        >
          Returned earlier
        </Button>
      ) : null}
    </div>
  ) : (
    <div className={styles.changeRow}>
      {leaveLimit === null ? null : (
        <Button
          className={styles.tap}
          size="sm"
          icon={DoorOpen}
          aria-pressed={form === "leave" && !alreadyLeft}
          disabledReason={pending ? "Saving change…" : (leaveLimit ?? leaveStop)}
          reasonDisplay={leaveStop ? "page" : "tooltip"}
          onClick={() => toggle("leave")}
        >
          Start leave
        </Button>
      )}
      {edLimit === null ? null : (
        <Button
          className={styles.tap}
          size="sm"
          icon={Stethoscope}
          disabledReason={pending ? "Saving change…" : edLimit}
          reasonDisplay="tooltip"
          onClick={() => {
            if (!pending) onGoneToEd();
          }}
        >
          Away at an ED
        </Button>
      )}
      {dischargeInBar || dischargeLimit === null ? null : (
        <Button
          className={styles.tap}
          size="sm"
          icon={CalendarDays}
          aria-pressed={form === "discharge"}
          disabledReason={pending ? "Saving change…" : dischargeLimit}
          reasonDisplay="tooltip"
          onClick={() => toggle("discharge")}
        >
          Discharge date
        </Button>
      )}
      {onMarkAbsent && absentLimit !== null ? (
        <Button
          className={styles.tap}
          size="sm"
          variant="ghost"
          icon={UserRoundX}
          disabledReason={absentLimit}
          reasonDisplay="tooltip"
          onClick={onMarkAbsent}
        >
          Mark absent
        </Button>
      ) : null}
    </div>
  );

  // Q27g: the reason in words under the row, with the way to record a person who has already gone.
  const leaveStopLine =
    leaveStop && leaveLimit !== null && !onChangeReturn ? (
      <div className={styles.leaveStop} data-testid="ward-patient-leave-stop">
        <p>
          <StatusGlyph tone="warning" size={9} />
          {leaveStop}
        </p>
        <Button
          className={styles.tap}
          size="sm"
          aria-pressed={alreadyLeft}
          disabledReason={pending ? "Saving change…" : leaveLimit}
          reasonDisplay="tooltip"
          onClick={() => toggle("leave")}
        >
          Already left
        </Button>
      </div>
    ) : null;

  // A desk that may record none of these sees no empty "Record a change" heading.
  const nothingToRecord = onChangeReturn
    ? returnLimit === null && (!onReturnedEarlier || returnedLimit === null)
    : leaveLimit === null &&
      edLimit === null &&
      (dischargeInBar || dischargeLimit === null) &&
      (!onMarkAbsent || absentLimit === null);
  if (nothingToRecord && form === "none" && !failureMessage) return null;

  const formElement = (
    <form
      id={`${baseId}-pn-ward-change-form`}
      className={isPhone ? styles.phSheetForm : styles.changeForm}
      aria-label={formTitle}
      onSubmit={(event) => {
        event.preventDefault();
        if (pending || !canSave || parsed === undefined) return;
        if (form === "leave") {
          if (kind === "") return;
          onRecordLeave(parsed, kind, leaveLegal?.onOrder ? authorised : undefined, carerTold, span, {
            ...(notKnown ? { returnTimeNotKnown: true as const } : {}),
            ...(alreadyLeft && leftReason !== "" ? { alreadyLeftReason: leftReason } : {}),
            ...late?.entry,
          });
        } else if (form === "return") onChangeReturn?.(parsed, notKnown ? true : undefined);
        else onSaveDischarge(parsed);
      }}
    >
      {alreadyLeft ? (
        <div className={cx(styles.changeField, styles.fieldGroup)}>
          <ListPicker
            label="Reason"
            placeholder="Choose a reason"
            value={leftReason === "" ? null : leftReason}
            disabled={pending}
            onChange={(next) => setLeftReason(ALREADY_LEFT_REASONS.find((reason) => reason === next) ?? "")}
            options={ALREADY_LEFT_REASONS.map((reason) => ({ value: reason, label: reason }))}
            required
          />
        </div>
      ) : null}
      {form === "leave" && leaveLegal ? (
        <p className={styles.legalLine} data-testid="ward-patient-leave-legal">
          <span>{leaveLegal.form}</span>
          {leaveLegal.onOrder ? <span>On an order: leave needs the treating psychiatrist&apos;s authority</span> : null}
        </p>
      ) : null}
      {form === "leave" && leaveLegal?.onOrder ? (
        <>
          <label className={styles.authorised}>
            <input
              type="checkbox"
              checked={authorised}
              disabled={pending}
              onChange={(event) => {
                if (!pending) setAuthorised(event.target.checked);
              }}
              data-testid="ward-patient-leave-authorised"
            />
            Leave authorised by the treating psychiatrist
          </label>
          {authorised ? null : (
            <p className={styles.authorisedWarn} data-testid="ward-patient-leave-authorised-warning">
              <StatusGlyph tone="warning" size={9} />
              Not ticked. Check the treating psychiatrist has authorised this leave.
            </p>
          )}
        </>
      ) : null}
      {form === "leave" ? (
        <div className={styles.fieldGroup}>
          <span className={styles.fieldLabel}>Kind of leave</span>
          <div className={styles.kindRow} role="group" aria-label="Kind of leave">
            {(Object.keys(KIND_LABELS) as LeaveKind[]).map((option) => (
              <button
                key={option}
                type="button"
                className={styles.kindChoice}
                aria-pressed={kind === option}
                disabled={pending}
                onClick={() => {
                  if (!pending) setKind(option);
                }}
              >
                {KIND_LABELS[option]}
              </button>
            ))}
          </div>
        </div>
      ) : null}
      {form === "leave" ? (
        <LateEntryBoxes
          testId="ward-patient-leave-happened"
          help="Leave blank if they left just now."
          onChange={setLate}
        />
      ) : null}
      {phonePresets ? (
        <>
          <div className={styles.phPresetGroup} role="group" aria-labelledby={`${baseId}-pn-leave-back`}>
            <span id={`${baseId}-pn-leave-back`} className={styles.phFieldLabel}>
              Expected back
            </span>
            <div className={styles.phPresets}>
              {futurePresets.map((option) => (
                <button
                  key={option.id}
                  type="button"
                  className={styles.kindChoice}
                  aria-pressed={preset?.id === option.id}
                  disabled={pending}
                  onClick={() => {
                    if (!pending) setPresetId(option.id);
                  }}
                >
                  {leavePresetLabel(option)}
                </button>
              ))}
            </div>
          </div>
          {/* Only the chosen time is live: the countdown moves each minute and was re-announced (fresh audit A-9). */}
          <p className={styles.phSummary}>
            <span aria-live="polite">
              {parsed !== undefined ? `Due back ${formatInstantWithDay(parsed, now)}` : null}
            </span>
            {parsed !== undefined ? `, in ${splitDuration(parsed - now)}. The bed is held while away.` : null}
          </p>
          <button
            type="button"
            className={styles.phOther}
            disabled={pending}
            onClick={() => {
              if (!pending) setCustomTime(true);
            }}
          >
            Other time
          </button>
        </>
      ) : (
        <>
          {/* Q22 (REG-304): the phone's preset times on a computer too. One fills the day and time below. */}
          {!isPhone && form === "leave" && !notKnown ? (
            <div className={styles.phPresets} role="group" aria-label="Expected back">
              {futurePresets.map((option) => (
                <button
                  key={option.id}
                  type="button"
                  className={styles.kindChoice}
                  aria-pressed={parsed !== undefined && parsed === typedTimeToInstant(option.time, option.day, now)}
                  aria-disabled={pending || undefined}
                  onClick={() => {
                    if (pending) return;
                    setDay(option.day);
                    setOtherDate(null);
                    setTime(option.time);
                  }}
                >
                  {leavePresetLabel(option)}
                </button>
              ))}
            </div>
          ) : null}
          {form === "discharge" ? <DischargeDateForecastNote /> : null}
          <label className={styles.changeField}>
            <span>Day</span>
            <select
              value={otherDate === null ? day : ANOTHER_DATE}
              disabled={pending}
              onChange={(event) => {
                if (pending) return;
                const another = event.target.value === ANOTHER_DATE;
                setOtherDate(another ? "" : null);
                if (!another) setDay(Number(event.target.value));
              }}
            >
              {(leaveTime ? LEAVE_DAYS : DISCHARGE_DAYS).map((option) => (
                <option key={option} value={option}>
                  {dayOptionLabel(option, now, dayZero)}
                </option>
              ))}
              {leaveTime ? <option value={ANOTHER_DATE}>Another date</option> : null}
            </select>
          </label>
          {otherDate !== null ? (
            <label className={styles.changeField}>
              <span>Date</span>
              <DateField
                value={otherDate}
                disabled={pending}
                onValueChange={(iso) => {
                  if (!pending) setOtherDate(iso);
                }}
                data-testid="ward-patient-leave-other-date"
              />
            </label>
          ) : null}
          <div className={styles.timeCell}>
            <label className={styles.changeField}>
              <span>
                {leaveTime && notKnown ? "Check by" : leaveTime ? "Expected back time" : "Expected discharge time"}
              </span>
              {/* Typed in a plain box, 24-hour or am/pm (D-254), never the browser's time picker (Josh, 3 Nov 2026). */}
              <input
                type="text"
                inputMode="text"
                autoCapitalize="none"
                autoComplete="off"
                placeholder="HH:MM or am/pm"
                value={time}
                disabled={pending}
                aria-invalid={badTime || undefined}
                aria-describedby={`${baseId}-pn-time-hint`}
                onChange={(event) => {
                  if (!pending) setTime(event.target.value);
                }}
              />
            </label>
            <p
              id={`${baseId}-pn-time-hint`}
              className={cx(styles.changeHint, badTime && styles.changeHintBad)}
              aria-live="polite"
            >
              {parsed === undefined
                ? badTime
                  ? `${time.trim()} is not a time. Type it like 2:30 pm or 14:30.`
                  : leaveTime && notKnown
                    ? "The late warning runs from this time."
                    : otherDate === ""
                      ? "Type the date and the time"
                      : "Type the time, like 2:30 pm or 14:30"
                : future
                  ? leaveTime && notKnown
                    ? `${formatInstantWithDay(parsed, now)}. The late warning runs from this time.`
                    : formatInstantWithDay(parsed, now)
                  : form === "discharge"
                    ? `${formatInstantWithDay(parsed, now)}. That time has passed.`
                    : "That time has already passed"}
            </p>
          </div>
        </>
      )}
      {leaveTime ? (
        <button
          type="button"
          className={cx(styles.kindChoice, styles.notKnown)}
          aria-pressed={notKnown}
          aria-disabled={pending || undefined}
          onClick={() => {
            if (pending) return;
            setNotKnown(!notKnown);
            setPresetId(null);
          }}
        >
          Return time not known
        </button>
      ) : null}
      {form === "leave" ? (
        <div className={cx(styles.changeField, styles.fieldGroup)} data-testid="ward-patient-leave-span">
          <span>Length of leave</span>
          <Segmented
            label="Length of leave"
            size="md"
            className={styles.spanSeg}
            value={span}
            onChange={(next) => {
              if (!pending) setSpanChoice(next);
            }}
            items={[
              { id: "day" as const, label: "Day leave" },
              { id: "overnight" as const, label: "Overnight" },
            ]}
          />
        </div>
      ) : null}
      {form === "leave" ? (
        <label className={styles.authorised}>
          <input
            type="checkbox"
            checked={carerTold}
            disabled={pending}
            onChange={(event) => {
              if (!pending) setCarerTold(event.target.checked);
            }}
            data-testid="ward-patient-leave-carer-told"
          />
          Carer or nominated person told
        </label>
      ) : null}
      <ColleagueEntryLine entry={colleague} now={now} />
      {isPhone ? null : (
        <div className={styles.saveRow}>
          <Button className={styles.tap} type="submit" size="sm" variant="pri" disabled={pending || !canSave}>
            {saveLabel}
          </Button>
          {missingLine}
        </div>
      )}
    </form>
  );

  if (isPhone)
    return (
      <section
        className={embedded ? styles.embedded : styles.phSection}
        data-testid="ward-patient-change-card"
        aria-labelledby="pn-ward-change"
      >
        {embedded ? (
          <h3 id="pn-ward-change" className={styles.embeddedHead}>
            Record a change
          </h3>
        ) : (
          <h2 id="pn-ward-change" className={styles.phHead}>
            Record a change
          </h2>
        )}
        {chipRow}
        {leaveStopLine}
        {failureMessage ? (
          <p className={styles.refusal} role="alert">
            <StatusGlyph tone="danger" size={9} /> {failureMessage}
          </p>
        ) : null}
        <Sheet
          open={form !== "none"}
          onClose={() => {
            if (!pending) onFormChange("none");
          }}
          title={formTitle}
          description={
            form === "leave"
              ? "Bed held while away"
              : form === "return"
                ? "The earlier time is kept"
                : "Typed by the ward"
          }
          mobilePlacement="bottom"
          testId="ward-patient-change-sheet"
          footer={
            <div className={styles.phSheetFoot}>
              <Button
                className={styles.tap}
                disabled={pending}
                onClick={() => {
                  if (!pending) onFormChange("none");
                }}
              >
                Cancel
              </Button>
              <Button
                className={styles.tap}
                type="submit"
                form={`${baseId}-pn-ward-change-form`}
                variant="pri"
                disabled={pending || !canSave}
              >
                {saveLabel}
              </Button>
              {missingLine}
            </div>
          }
        >
          {form !== "none" ? formElement : null}
        </Sheet>
      </section>
    );

  if (embedded)
    return (
      <section className={styles.embedded} data-testid="ward-patient-change-card" aria-labelledby="pn-ward-change">
        <h3 id="pn-ward-change" className={styles.embeddedHead}>
          Record a change
        </h3>
        {chipRow}
        {leaveStopLine}
        {form !== "none" ? formElement : null}
        {failureMessage ? (
          <p className={styles.refusal} role="alert">
            <StatusGlyph tone="danger" size={9} /> {failureMessage}
          </p>
        ) : null}
      </section>
    );

  return (
    <Card data-testid="ward-patient-change-card" aria-labelledby="pn-ward-change">
      <CardHead id="pn-ward-change" level={2} title="Record a change" meta="Ward" />
      {chipRow}
      {leaveStopLine}
      {form !== "none" ? formElement : null}
      {failureMessage ? (
        <p className={styles.refusal} role="alert">
          <StatusGlyph tone="danger" size={9} /> {failureMessage}
        </p>
      ) : null}
    </Card>
  );
}
