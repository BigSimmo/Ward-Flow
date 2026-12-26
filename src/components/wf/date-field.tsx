"use client";

import { useState, type ReactNode } from "react";

import { useControlError } from "./form-field";
import { TextInput, type TextInputProps } from "./form-text";
import { cx } from "./cx";
import styles from "./form.module.css";

/**
 * THE KIT'S TYPED DATE BOX (bug list row 25, Josh 31 October 2026): one DD/MM/YYYY text box in place
 * of the browser's date picker, which showed mm/dd/yyyy in some browsers.
 *
 * - The person types the day as written on the form: "31/10/2026", "31-10-2026", "31.10.2026" or
 *   "31102026". One-digit days and months are fine with separators ("1/9/2026").
 * - The caller's value stays YYYY-MM-DD (or "" while incomplete or not a real day), so existing
 *   readers such as `instantFromDateAndTimeInputs` keep working unchanged.
 * - Nothing is filled in for the person, and nothing is worked out from the date: a legal-form
 *   date is shown as typed (D5, D-70).
 * - A finished entry that is not a real day (31/02/2026) is marked invalid and says so under the box:
 *   `DATE_FIELD_ERROR` by default (spec item 13, 13 Nov 2026), or the caller's Field `error` words.
 *   Unfinished text ("1/1/26") says the same once the person leaves the box (F-139).
 *
 * Example:
 *
 *     const [admitted, setAdmitted] = useState("");
 *     <Field label="Date written" hint="DD/MM/YYYY">
 *       <DateField value={admitted} onValueChange={setAdmitted} />
 *     </Field>
 */

/**
 * "31/10/2026" (or 31-10-2026, 31.10.2026, 31102026, 2026-10-31) as "2026-10-31"; null when not a real
 * day. Friction S10 (D-373): with `twoDigitYear: "past"` a two-digit year ("5/5/90") is the most recent
 * such year that is not in a future year, so a birth date reads in the past ("90" is 1990, and next
 * year's "27" is 1927). Without it a two-digit year is refused, because a date that may lie ahead
 * (a review day, a legal-form time) cannot be guessed to be in the past.
 */
export function parseTypedDate(text: string, options: { twoDigitYear?: "past" } = {}): string | null {
  const trimmed = text.trim();
  // S10: "1990-01-01" (year first, four digits) cannot be read two ways, so it is accepted and
  // rewritten to DD/MM/YYYY when the person leaves the box.
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})$/u.exec(trimmed);
  const match = iso
    ? [iso[0], iso[3], iso[2], iso[1]]
    : (/^(\d{1,2})[/.\-\s](\d{1,2})[/.\-\s](\d{4})$/u.exec(trimmed) ?? /^(\d{2})(\d{2})(\d{4})$/u.exec(trimmed));
  const short =
    match || options.twoDigitYear !== "past" ? null : /^(\d{1,2})[/.\-\s](\d{1,2})[/.\-\s](\d{2})$/u.exec(trimmed);
  if (!match && !short) return null;
  const parts = (match ?? short)!;
  const day = Number(parts[1]);
  const month = Number(parts[2]);
  let year = Number(parts[3]);
  if (short) {
    const thisYear = new Date().getFullYear();
    year += thisYear - (thisYear % 100); // the current century
    if (year > thisYear) year -= 100;
  }
  if (month < 1 || month > 12 || day < 1 || year < 1900 || year > 2999) return null;
  // A day past the month's end (31/02) would roll over; refuse it rather than move it.
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  if (day > lastDay) return null;
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/** "2026-10-31" as "31/10/2026"; anything else as "". */
export function isoDateAsTyped(iso: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/u.exec(iso);
  return match ? `${match[3]}/${match[2]}/${match[1]}` : "";
}

/** Looks finished (enough digits for a whole date), so a failed parse is an error, not typing. */
function looksFinished(text: string): boolean {
  return (text.match(/\d/gu)?.length ?? 0) >= 8;
}

/**
 * Typed date text that is not a real day: a finished entry that does not parse (31/02/2026), or, once
 * the person has left the box, any unfinished text ("1/1/26", "1/1"). While typing, only a finished
 * entry counts, so "31/10" is not flagged mid-way (F-139, PR E review, 13 Nov 2026).
 */
function dateTextWrong(text: string, left: boolean, twoDigitYear?: "past"): boolean {
  if (parseTypedDate(text, { twoDigitYear }) !== null) return false;
  return looksFinished(text) || (left && text.trim() !== "");
}

/** The words under a date box whose typed day does not exist, or a caller's check finds unfinished. */
export const DATE_FIELD_ERROR = "Type a real date, DD/MM/YYYY";

export type DateFieldProps = Omit<TextInputProps, "value" | "defaultValue" | "onChange" | "type"> & {
  /**
   * Words under the box while the typed day does not exist. Defaults to `DATE_FIELD_ERROR`; `false`
   * leaves the message to the caller (a pair that draws one line for both boxes).
   */
  errorText?: ReactNode | false;
  /**
   * `"past"` reads "5/5/90" as the latest past year (1990), for a birth date. Leave it off for a date
   * that may lie ahead: a two-digit year is then refused rather than guessed.
   */
  twoDigitYear?: "past";
  /** YYYY-MM-DD, or "" for none. */
  value: string;
  /** Called with YYYY-MM-DD when the typed text is a real day, otherwise with "". */
  onValueChange: (iso: string) => void;
  /** Optional memory-only draft text, including incomplete or invalid typing. */
  rawText?: string;
  /** Pair with rawText when the form must retain unfinished typing across hiding/unmounting. */
  onRawTextChange?: (text: string) => void;
};

export function DateField({
  value,
  onValueChange,
  rawText,
  onRawTextChange,
  twoDigitYear,
  invalid,
  placeholder = "DD/MM/YYYY",
  errorText = DATE_FIELD_ERROR,
  onBlur,
  "aria-describedby": describedBy,
  ...inputProps
}: DateFieldProps) {
  const [localTyped, setTyped] = useState(() => isoDateAsTyped(value));
  const typed = rawText ?? localTyped;
  // Set when the person leaves the box, cleared when they type again (F-139).
  const [left, setLeft] = useState(false);
  // A new value from the caller (a reset, or a record loaded) replaces the typed text; the person's
  // own unfinished typing (value "") is left alone.
  const [lastValue, setLastValue] = useState(value);
  if (value !== lastValue) {
    setLastValue(value);
    if (rawText === undefined && value !== (parseTypedDate(typed, { twoDigitYear }) ?? ""))
      setTyped(isoDateAsTyped(value));
  }
  const wrong = dateTextWrong(typed, left, twoDigitYear);
  const { errorId, line } = useControlError(wrong && errorText !== false ? errorText : null);
  return (
    <>
      <TextInput
        {...inputProps}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        maxLength={10}
        placeholder={placeholder}
        value={typed}
        invalid={invalid || wrong}
        aria-describedby={cx(describedBy, errorId) || undefined}
        onBlur={(event) => {
          setLeft(true);
          // S10: a day typed another way (1990-01-01) is shown the way the form writes it.
          const parsed = parseTypedDate(typed, { twoDigitYear });
          if (parsed !== null && isoDateAsTyped(parsed) !== typed) {
            const written = isoDateAsTyped(parsed);
            setTyped(written);
            onRawTextChange?.(written);
          }
          onBlur?.(event);
        }}
        onChange={(event) => {
          const text = event.target.value;
          setLeft(false);
          setTyped(text);
          onRawTextChange?.(text);
          onValueChange(parseTypedDate(text, { twoDigitYear }) ?? "");
        }}
      />
      {line}
    </>
  );
}

/**
 * "14:30" (or 1430, 14.30, 9:05) as "14:30", and an am/pm time ("2:30 pm", "2.30pm", "9 am",
 * "12 a.m.") as the same 24-hour text ("14:30", "09:00", "00:00"); null when not a real time. Every
 * time box takes both faces (D-254). With no separator and no am/pm it takes exactly four digits, so
 * "143" is never read as 01:43 (design audit, PR #1474 review). The am/pm rule is the same one
 * `minuteOfDayFromClockText` keeps in ward-clock.ts; the kit cannot import it (ward-flow-seam).
 */
export function parseTypedTime(text: string): string | null {
  const trimmed = text.trim();
  // Hours 1 to 12 with am or pm; 12 am is midnight and 12 pm is noon.
  const meridiem = /^(\d{1,2})(?:[:.](\d{2}))?\s*([ap])\.?\s*m\.?$/iu.exec(trimmed);
  if (meridiem) {
    const hour = Number(meridiem[1]);
    const minute = Number(meridiem[2] ?? "0");
    if (hour < 1 || hour > 12 || minute > 59) return null;
    const hours24 = (hour % 12) + (meridiem[3].toLowerCase() === "p" ? 12 : 0);
    return `${String(hours24).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
  }
  const match = /^(\d{1,2})[:.\s](\d{2})$/u.exec(trimmed) ?? /^(\d{2})(\d{2})$/u.exec(trimmed);
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours > 23 || minutes > 59) return null;
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
}

/**
 * Typed time text that cannot become a time: four or more digits that do not parse (25:00), a
 * finished am/pm time that is not real ("13:00 pm", "0 am"), or any character a time never holds
 * ("9h30"). Typing on the way to an am/pm time ("9:30 p") is not flagged. There is no length cap, so
 * a pasted "11:45pm" is never cut short to a different time.
 */
export function timeTextWrong(text: string): boolean {
  if (parseTypedTime(text) !== null) return false;
  const trimmed = text.trim();
  // Only digits, separators and the letters of am/pm (with optional dots) belong in a time.
  if (/[^\d:.\sapm]/iu.test(trimmed)) return true;
  const letters = trimmed.replace(/[^a-z]/giu, "").toLowerCase();
  if (letters !== "") {
    // Letters must be a, p, am or pm, after the digits; once the "m" is there the time is finished.
    if (!/^\d[\d:.\s]*[ap]\.?\s*m?\.?$/iu.test(trimmed)) return true;
    return letters.endsWith("m");
  }
  return (trimmed.match(/\d/gu)?.length ?? 0) >= 4;
}

/**
 * Item 167 (Josh, 18 Dec 2026; D-254, D-264(1)): a stored "HH:MM" as the screen shows times, am/pm
 * ("14:30" reads "2:30 pm", "00:05" reads "12:05 am"). Text that is not a stored time is returned as
 * it is. Only what the box shows changes: the value saved, printed and exported stays 24-hour.
 */
export function timeOnScreen(time: string): string {
  const match = /^(\d{2}):(\d{2})$/u.exec(time);
  if (!match) return time;
  const hours = Number(match[1]);
  if (hours > 23) return time;
  return `${hours % 12 === 0 ? 12 : hours % 12}:${match[2]} ${hours < 12 ? "am" : "pm"}`;
}

/** The Field error a caller shows when its submit finds a TimeField unfinished or not a real time. */
export const TIME_FIELD_ERROR = "Type a time, like 2:30 pm or 14:30";

export type TimeFieldProps = Omit<TextInputProps, "value" | "defaultValue" | "onChange" | "type"> & {
  /** "HH:MM" (24-hour), or "" for none. */
  value: string;
  /** Called with "HH:MM" (24-hour) when the typed text is a real time, am/pm or 24-hour, otherwise with "". */
  onValueChange: (time: string) => void;
  /** Called with the text as typed, so a caller can tell an empty box from an unfinished or wrong one. */
  onTextChange?: (text: string) => void;
  /** Words under the box while the typed time is not a real one. Defaults to `TIME_FIELD_ERROR`. */
  errorText?: ReactNode | false;
};

/**
 * THE KIT'S TYPED TIME BOX (W14, design audit 5 Nov 2026): one typed time box in place of
 * the browser's `<input type="time">`. The person types a 24-hour time ("14:30", "1430", "14.30",
 * "9:05") or an am/pm time ("2:30 pm", "2.30pm", "9 am"), as D-254 rules for every time box; the
 * caller's value stays 24-hour "HH:MM" (or "" while unfinished or not a real time), the shape
 * `type="time"` gave, so reducers and checks are unchanged. Nothing is filled in for the person (D5,
 * D-70). A finished entry that is not a real time (25:00, "13:00 pm") is marked invalid and says
 * `TIME_FIELD_ERROR` under the box (spec item 13); on leaving the box it shows the time back am/pm,
 * as every screen does (item 167: "2:30pm" and "1430" both read back "2:30 pm"). A caller whose submit finds the value "" shows `TIME_FIELD_ERROR`
 * through its Field and does not save.
 *
 *     <Field label="Arrival time" hint="HH:MM or am/pm">
 *       <TimeField value={time} onValueChange={setTime} />
 *     </Field>
 */
export function TimeField({
  value,
  onValueChange,
  invalid,
  placeholder = "HH:MM or am/pm",
  onBlur,
  onTextChange,
  errorText = TIME_FIELD_ERROR,
  "aria-describedby": describedBy,
  ...inputProps
}: TimeFieldProps) {
  const [typed, setTyped] = useState(() => timeOnScreen(value));
  // A new value from the caller (a reset, or a record loaded) replaces the typed text; the person's
  // own unfinished typing (value "") is left alone.
  const [lastValue, setLastValue] = useState(value);
  if (value !== lastValue) {
    setLastValue(value);
    if (value !== (parseTypedTime(typed) ?? "")) setTyped(timeOnScreen(value));
  }
  const wrong = timeTextWrong(typed);
  const { errorId, line } = useControlError(wrong && errorText !== false ? errorText : null);
  return (
    <>
      <TextInput
        {...inputProps}
        type="text"
        // No numeric keypad: an am/pm time needs letters (D-254).
        inputMode="text"
        autoCapitalize="none"
        autoComplete="off"
        placeholder={placeholder}
        value={typed}
        invalid={invalid || wrong}
        aria-describedby={cx(describedBy, errorId) || undefined}
        onBlur={(event) => {
          // Show the time that will be saved in the screen's am/pm face ("1430" and "2:30pm" read
          // back as 2:30 pm). The value handed on stays 24-hour.
          const stored = parseTypedTime(typed);
          if (stored !== null && timeOnScreen(stored) !== typed) setTyped(timeOnScreen(stored));
          onBlur?.(event);
        }}
        onChange={(event) => {
          const text = event.target.value;
          setTyped(text);
          onTextChange?.(text);
          const next = parseTypedTime(text) ?? "";
          setLastValue(next);
          onValueChange(next);
        }}
      />
      {line}
    </>
  );
}

/** "2026-10-31T14:30" split into its date and time parts; "" parts when it is not one. */
function splitDateTime(value: string): { date: string; time: string } {
  const match = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})/u.exec(value);
  return match ? { date: match[1], time: match[2] } : { date: "", time: "" };
}

export type DateTimeFieldProps = {
  /** The date box's id, so a `<label htmlFor>` or kit Field points at it. */
  id?: string;
  /** "YYYY-MM-DDTHH:MM" (the old datetime-local shape), or "" for none. Leave out for a form read by name. */
  value?: string;
  /** Starting value when `value` is left out. */
  defaultValue?: string;
  /** Called with "YYYY-MM-DDTHH:MM" once both boxes hold a real date and time, otherwise with "". */
  onValueChange?: (value: string) => void;
  /** A hidden input of this name carries the joined value, for forms read with FormData. */
  name?: string;
  required?: boolean;
  invalid?: boolean;
  disabled?: boolean;
  /**
   * What the time box is for, spoken as "<label> time, for example 2:30 pm or 14:30" so two pairs on one form can be
   * told apart. The date box takes its name from the caller's own `<label>`.
   */
  label: string;
  "data-testid"?: string;
};

/**
 * THE KIT'S TYPED DATE AND TIME (phone audit, 1 Nov 2026): a DD/MM/YYYY box and a typed time
 * box (24-hour or am/pm, D-254) in place of `<input type="datetime-local">`, whose picker showed mm/dd/yyyy and AM/PM on many
 * phones. The value stays "YYYY-MM-DDTHH:MM", so readers such as `perthDateTimeLocal` are unchanged.
 * Nothing is filled in for the person, and nothing is worked out from what they type (D5, D-70).
 *
 *     <label htmlFor="written">Date and time written</label>
 *     <DateTimeField id="written" value={written} onValueChange={setWritten} label="Written" />
 */
export function DateTimeField({
  id,
  value,
  defaultValue = "",
  onValueChange,
  name,
  required,
  invalid,
  disabled,
  label,
  "data-testid": testId,
}: DateTimeFieldProps) {
  const [own, setOwn] = useState(defaultValue);
  const current = value ?? own;
  const parts = splitDateTime(current);
  const [date, setDate] = useState(parts.date);
  const [timeText, setTimeText] = useState(() => timeOnScreen(parts.time));
  const [dateText, setDateText] = useState(() => isoDateAsTyped(parts.date));
  const [dateLeft, setDateLeft] = useState(false);
  // A new value from the caller (a reset, or a record loaded) replaces both parts. `lastValue` is
  // also what this box last sent, so the caller echoing it back leaves the typing alone.
  const [lastValue, setLastValue] = useState(current);
  if (current !== lastValue) {
    setLastValue(current);
    setDate(parts.date);
    setTimeText(timeOnScreen(parts.time));
    setDateText(isoDateAsTyped(parts.date));
  }
  const emit = (nextDate: string, nextTime: string) => {
    const time = parseTypedTime(nextTime);
    const joined = nextDate !== "" && time !== null ? `${nextDate}T${time}` : "";
    setLastValue(joined);
    if (value === undefined) setOwn(joined);
    onValueChange?.(joined);
  };
  const timeWrong = timeTextWrong(timeText);
  const dateWrong = dateTextWrong(dateText, dateLeft);
  // One line under the pair, for whichever box is wrong first.
  const { errorId, line } = useControlError(dateWrong ? DATE_FIELD_ERROR : timeWrong ? TIME_FIELD_ERROR : null);
  return (
    <div className={styles.dateTime} data-wf-date-time="" data-testid={testId}>
      <DateField
        id={id}
        errorText={false}
        aria-describedby={errorId}
        onRawTextChange={(text) => {
          setDateLeft(false);
          setDateText(text);
        }}
        onBlur={() => setDateLeft(true)}
        value={date}
        required={required}
        disabled={disabled}
        invalid={invalid}
        data-testid={testId ? `${testId}-date` : undefined}
        onValueChange={(nextDate) => {
          setDate(nextDate);
          emit(nextDate, timeText);
        }}
      />
      <TextInput
        type="text"
        inputMode="text"
        autoCapitalize="none"
        autoComplete="off"
        placeholder="HH:MM or am/pm"
        value={timeText}
        required={required}
        disabled={disabled}
        invalid={invalid || timeWrong}
        aria-describedby={errorId}
        aria-label={`${label} time, for example 2:30 pm or 14:30`}
        data-testid={testId ? `${testId}-time` : undefined}
        onBlur={() => {
          // Item 167: the typed time reads back am/pm, as the screen shows times.
          const stored = parseTypedTime(timeText);
          if (stored !== null && timeOnScreen(stored) !== timeText) setTimeText(timeOnScreen(stored));
        }}
        onChange={(event) => {
          setTimeText(event.target.value);
          emit(date, event.target.value);
        }}
      />
      {line ? <div className={styles.dateTimeError}>{line}</div> : null}
      {name ? <input type="hidden" name={name} value={current} /> : null}
    </div>
  );
}
