"use client";
// Fork of src/components/ward-management/settings/settings-rows.tsx: a read-only rule shows its value as text.
// Round 3: a rule away from its default says so, the row and stepper carry this folder's own classes
// (no `[class*="_x__"]` overrides, which the shareable copy drops), and "Applies now" is plain words.

import type { ReactNode } from "react";
import { RotateCcw } from "lucide-react";

import { SrOnly, StatusGlyph, Stepper, cx } from "@/components/wf";

import styles from "@/components/ward-management/settings/settings.module.css";
import rx from "./settings-layout.module.css";
import { minuteOfDayFromClockText } from "@/components/ward-management/ward-clock";

/** One line under the band per tab: whether its changes wait for Save or apply at once. */
export function ScopeLine({ kind }: { kind: "save" | "live" }) {
  return (
    <p className={styles.scopeLine}>
      {kind === "save" ? (
        // Not a checked chip: nothing is unsaved until a rule changes (device audit 11 Oct 2026).
        <span className={styles.scopeTag}>Save to apply</span>
      ) : (
        <span className={cx(styles.scopeTag, rx.scopeTagPlain)}>
          <StatusGlyph tone="success" size={8} />
          Applies now
        </span>
      )}
      <span>{kind === "save" ? "Each save is recorded in the audit." : "Preferences for this browser."}</span>
    </p>
  );
}

/** A labelled setting: name and short line on the left, its control on the right. */
export function SettingRow({
  setting,
  title,
  sub,
  subTestId,
  stacked = false,
  testId,
  children,
}: {
  /** Find a setting target (`data-setting`). */
  setting: string;
  title: ReactNode;
  sub?: ReactNode;
  subTestId?: string;
  /** Control sits under the words (chip groups). */
  stacked?: boolean;
  testId?: string;
  children?: ReactNode;
}) {
  return (
    <div className={cx(styles.row, stacked && styles.rowStacked)} data-setting={setting} data-testid={testId}>
      <span className={styles.rowText}>
        <span className={styles.rowTitle}>{title}</span>
        {sub ? (
          <span className={styles.rowSub} data-testid={subTestId}>
            {sub}
          </span>
        ) : null}
      </span>
      {children ? <span className={styles.rowControl}>{children}</span> : null}
    </div>
  );
}

/** "Home, ED, Movements" reads "Shown on Home, ED and Movements". */
export function shownOn(pages: string): string {
  const list = pages
    .split(",")
    .map((page) => page.trim())
    .filter(Boolean);
  const last = list.pop();
  return `Shown on ${list.length ? `${list.join(", ")} and ${last}` : (last ?? "")}`;
}

export type RuleRange = {
  /** Names the written range line (`<id>-range`) for tests. */
  readonly id?: string;
  readonly min: number;
  readonly max: number;
  readonly step: number;
  readonly minLabel: string;
  readonly maxLabel: string;
};

/** "07:30", "1h 30m" and "3 Wards" read as "7:30", "1h30m" and "3wards", so a typed value matches its words. */
function plainWords(text: string): string {
  return text
    .toLowerCase()
    .replace(/\s+/gu, "")
    .replace(/(^|\D)0+(\d)/gu, "$1$2");
}

/**
 * Reads a typed rule value (live walk 16 Nov 2026) against the values the stepper could reach, so
 * typing gives exactly what stepping could and nothing else. The words as shown match ("1h 30m",
 * "07:30", "3 wards"); a bare number matches the one reachable value whose words are that number and
 * a unit ("2" is "2h" when 2m is not reachable). Anything else, or a tie, is null.
 */
export function parseRuleTyped(
  text: string,
  bounds: { readonly min: number; readonly max: number; readonly step: number },
  format: (value: number) => string,
): number | null {
  const typed = plainWords(text);
  if (typed === "") return null;
  const reachable: number[] = [];
  for (let value = bounds.min; value <= bounds.max && reachable.length <= 2000; value += bounds.step) {
    reachable.push(value);
  }
  const exact = reachable.find((value) => plainWords(format(value)) === typed);
  if (exact !== undefined) return exact;
  // A clock value reads am/pm on screen; "10:15", "10.15 am" and "22:15" each name one minute of the day.
  if (/[:.]|[ap]\.?m/u.test(typed)) {
    const minute = minuteOfDayFromClockText(text);
    const clock =
      minute === undefined ? undefined : reachable.find((value) => minuteOfDayFromClockText(format(value)) === minute);
    if (clock !== undefined) return clock;
  }
  if (!/^\d+$/u.test(typed)) return null;
  // The typed digits, then only words (no further digits or clock colon): "3" finds "3 wards", not "30".
  // Compared as text so typed input never builds a pattern.
  const byNumber = reachable.filter((value) => {
    const words = plainWords(format(value));
    return words.startsWith(typed) && /^[^\d:]*$/u.test(words.slice(typed.length));
  });
  return byNumber.length === 1 ? byNumber[0]! : null;
}

/**
 * One coordination rule: words and the allowed range on one line ("Per referral · 1 ward to 3 wards"), a reset to the
 * saved value when changed, one stepper, and its effect and readers on the right.
 *
 * v10: one control per value. The stepper is the only control; the slider that once sat under it
 * is gone, and the range is written out instead. A value at the end of its range stops the
 * stepper there, which is the refusal and its reason in one.
 */
export function RuleRow({
  setting,
  title,
  sub,
  subTestId,
  testId,
  value,
  saved,
  display,
  displayTestId,
  noun,
  max,
  range,
  clampNote,
  onChange,
  savedDisplay,
  onReset,
  effect,
  usedBy,
  unavailableReason,
  defaultValue,
  defaultDisplay,
  format,
}: {
  setting: string;
  title: string;
  sub: string;
  subTestId?: string;
  testId?: string;
  value: number;
  saved: number;
  display: string;
  displayTestId?: string;
  /** Stepper button names: "Decrease <noun>", "Increase <noun>". */
  noun: string;
  /** Stepper ceiling when it is tighter than the range (the first warning stays below the second). */
  max?: number;
  /** Why the live range is tighter than the full one ("Stays below Form early warning (3h)."). */
  clampNote?: string;
  range: RuleRange;
  onChange: (value: number) => void;
  /** The saved value in words ("24h"), read with the Changed tag. */
  savedDisplay?: string;
  onReset?: () => void;
  effect?: ReactNode;
  usedBy?: string;
  unavailableReason?: string;
  /** Round 3: the default, so a rule away from it says "Default 24h" and Show changed only can find it. */
  defaultValue?: number;
  /** The default in words ("24h"). */
  defaultDisplay?: string;
  /** Any value in words, so the value can be typed as well as stepped. */
  format?: (value: number) => string;
}) {
  const changed = value !== saved;
  const atDefault = defaultValue === undefined || value === defaultValue;
  return (
    <div
      className={cx(styles.ruleRow, rx.ruleRow, changed && styles.ruleChanged)}
      data-setting={setting}
      data-testid={testId}
      data-changed={changed || undefined}
      data-at-default={atDefault}
    >
      <span className={styles.rowText}>
        <span className={styles.rowTitle}>{title}</span>
        {/* Simplify Settings (Josh, 8 Nov 2026): the short line and the allowed range share one line,
            "Access measure only · 12h to 36h", so each rule reads in three lines, not five. */}
        <span className={rx.ruleSubLine}>
          <span className={styles.rowSub} data-testid={subTestId}>
            {sub}
          </span>
          {" · "}
          <span className={rx.rangeInline} data-testid={range.id ? `${range.id}-range` : undefined}>
            <SrOnly>Range </SrOnly>
            {range.minLabel} to {range.maxLabel}
            {!atDefault && defaultDisplay ? <span className={rx.defaultMark}> · Default {defaultDisplay}</span> : null}
          </span>
        </span>
        {clampNote ? (
          <span className={rx.rangeInline} data-testid={range.id ? `${range.id}-clamp` : undefined}>
            {clampNote}
          </span>
        ) : null}
      </span>
      <span className={styles.resetCell}>
        {changed && onReset ? (
          <button
            type="button"
            className={styles.resetButton}
            onClick={onReset}
            aria-label={`Reset ${title.toLowerCase()} to saved`}
            title="Back to saved"
          >
            <RotateCcw size={14} aria-hidden="true" />
          </button>
        ) : null}
      </span>
      <span className={styles.ruleValue}>
        {/* Redesign (Josh, 30 Oct 2026): a rule this desk cannot change was a stepper with greyed
            buttons and the value lost in a near-empty box. It reads as the value in words now; the
            reason is on hover and for screen readers, and the band's "Read only" line says it once. */}
        {unavailableReason ? (
          <span className={rx.ruleReadValue} data-testid={displayTestId} title={unavailableReason}>
            {display}
            <SrOnly>. {unavailableReason}</SrOnly>
          </span>
        ) : (
          <Stepper
            className={cx(styles.ruleStepper, rx.ruleStepper)}
            value={value}
            onChange={(next) => {
              if (!unavailableReason) onChange(next);
            }}
            unavailable={!!unavailableReason}
            note={unavailableReason}
            min={range.min}
            max={max ?? range.max}
            step={range.step}
            noun={noun}
            valueText={display}
            display={display}
            valueTestId={displayTestId}
            parse={
              format
                ? (text) => parseRuleTyped(text, { min: range.min, max: max ?? range.max, step: range.step }, format)
                : undefined
            }
          />
        )}
        {changed ? (
          <span className={styles.changedTag}>
            Changed<SrOnly>, saved value {savedDisplay ?? saved}</SrOnly>
          </span>
        ) : null}
      </span>
      <span className={cx(styles.effectCell, rx.effectCell)}>
        {/* Site review (12 Oct 2026): plain words, no build notes. */}
        {effect ? <span className={cx(styles.effectLine, rx.effectLine)}>{effect}</span> : null}
        {usedBy ? (
          <span className={cx(styles.usedBy, rx.usedBy)} title={shownOn(usedBy)}>
            {shownOn(usedBy)}
          </span>
        ) : null}
      </span>
    </div>
  );
}
