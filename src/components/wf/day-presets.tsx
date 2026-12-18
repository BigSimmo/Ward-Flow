"use client";

import { cx } from "./cx";
import { SrOnly } from "./primitives";
import styles from "./time-presets.module.css";

/**
 * DAY QUICK PICKS FOR A DATE (item 7, 18 Dec 2026): Today, Tomorrow and +2 days, in place of a day
 * stepper. Same quiet buttons as `TimePresets`.
 *
 * - The caller owns the day, as a count of days after today (0, 1, 2). The kit does not read the
 *   clock: pass `dayLabel` to say the date a pick lands on, for the screen reader only.
 * - A pick only sets the day. Nothing is saved until the caller's form is, and nothing is picked
 *   until the caller says so (`value` null shows no pick).
 * - A day outside the three (a date already recorded) shows as a fourth, picked button with its own
 *   words (`otherLabel`), so the person sees what is set. It is not offered as a new pick.
 *
 * Example:
 *
 *     const [day, setDay] = useState(0);
 *     <DayPresets label="Expected discharge day" value={day} onPick={setDay} otherLabel="In 5 days" />
 */

/** Days after today for each button. */
export const DAY_PRESET_OFFSETS = [0, 1, 2] as const;

const WORDS = ["Today", "Tomorrow", "+2 days"] as const;

export function DayPresets({
  label,
  value,
  onPick,
  otherLabel,
  dayLabel,
  unavailable = false,
  className,
}: {
  /** The field's own label; the row is announced as "<label>: quick days". */
  label: string;
  /** Days after today, or null for no pick. */
  value: number | null;
  /** Receives 0, 1 or 2. */
  onPick: (day: number) => void;
  /** Words for a `value` outside 0 to 2 ("In 5 days"). Shown as a picked fourth button. */
  otherLabel?: string;
  /** Spoken date for a pick ("Friday 19 December"), read after the button's words. */
  dayLabel?: (day: number) => string;
  /** Presses do nothing (saving, or the connection is down). Each button stays focusable. */
  unavailable?: boolean;
  className?: string;
}) {
  const other = value !== null && !DAY_PRESET_OFFSETS.some((day) => day === value);
  return (
    <div className={cx(styles.row, className)} role="group" aria-label={`${label}: quick days`}>
      {DAY_PRESET_OFFSETS.map((day) => {
        const spoken = dayLabel?.(day);
        return (
          <button
            key={day}
            type="button"
            className={cx(styles.preset, value === day && styles.presetOn)}
            aria-pressed={value === day}
            aria-disabled={unavailable || undefined}
            onClick={() => {
              if (!unavailable) onPick(day);
            }}
          >
            {WORDS[day]}
            {spoken ? <SrOnly>, {spoken}</SrOnly> : null}
          </button>
        );
      })}
      {other && otherLabel ? (
        <span className={cx(styles.preset, styles.presetOn)} aria-current="true">
          {otherLabel}
        </span>
      ) : null}
    </div>
  );
}
