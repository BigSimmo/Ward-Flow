"use client";

import { StatusGlyph } from "@/components/wf";
import {
  LOCKED_VOLUNTARY_NOTE,
  LOCKED_VOLUNTARY_TITLE,
  lockedWardReminder,
  type WardChoiceReasons,
} from "@/components/ward-management/ward-choice-checks";
import type { Unit } from "@/components/ward-management/ward-model";
import { Field, SelectBox } from "./ward-referral-drawer-fields";
import styles from "./ward-referral-drawer.module.css";
import type { WardReferralDrawerState } from "./use-ward-referral-drawer-state";

/**
 * Clinical sitting 26 Dec 2026, Q27b, Q27d and P6: under a chosen ward, what it warns about. A ward
 * for the other sex and a ward off the register need a listed reason; a locked ward is a reminder.
 */
export function WardChoiceChecks({ s, unit }: { s: WardReferralDrawerState; unit: Unit }) {
  const { sectionId, choiceChecks, choiceReasons, setChoiceReasons, legalStatus, unidentifiedName, currentPatient } = s;
  const checks = choiceChecks[unit.id] ?? [];
  const given = choiceReasons[unit.id];
  const name = unidentifiedName || currentPatient.name;
  const recordedAs = (
    s.referralGender === "Female" || s.referralGender === "Male" ? s.referralGender : s.referralSex
  ).toLowerCase();
  return (
    <>
      {lockedWardReminder(legalStatus, unit) ? (
        <p className={styles.choiceReminder} data-testid={`ward-choice-locked-${unit.id}`}>
          <StatusGlyph tone="warning" size={9} />
          <span>
            <strong>{LOCKED_VOLUNTARY_TITLE}</strong> {LOCKED_VOLUNTARY_NOTE}
          </span>
        </p>
      ) : null}
      {checks.map((check) => {
        const id = `${sectionId}-ward-choice-${unit.id}-${check.kind}`;
        return (
          <div
            key={check.kind}
            // The first unanswered ward's box is where the form's error line leads.
            id={s.choiceError?.includes(unit.name) ? `${sectionId}-ward-choice-reason` : undefined}
            tabIndex={-1}
            className={styles.choiceCheck}
            data-testid={`ward-choice-${check.kind}-${unit.id}`}
          >
            <p>
              <StatusGlyph tone="warning" size={9} /> <strong>{check.title}</strong>
            </p>
            {check.kind === "otherSex" ? (
              <>
                <p>
                  <strong>{name}</strong> is recorded as {recordedAs}. {unit.name} takes{" "}
                  {unit.sexDesignation === "Female only" ? "women" : "men"} only.
                </p>
                <p>You can still send the referral. A reason is needed.</p>
              </>
            ) : (
              <p>This person is on {legalStatus}.</p>
            )}
            <Field label={check.kind === "otherSex" ? "Reason" : "Reason for choosing this ward"} htmlFor={id} required>
              <SelectBox>
                <select
                  id={id}
                  autoComplete="off"
                  className={styles.fieldSelect}
                  value={given?.[check.kind] ?? ""}
                  onChange={(event) => {
                    const reason = event.target.value;
                    setChoiceReasons((all) => {
                      const next: WardChoiceReasons = { ...all[unit.id] };
                      if (reason) Object.assign(next, { [check.kind]: reason });
                      else delete next[check.kind];
                      return { ...all, [unit.id]: next };
                    });
                  }}
                >
                  <option value="">Choose a reason</option>
                  {check.reasons.map((reason) => (
                    <option key={reason}>{reason}</option>
                  ))}
                </select>
              </SelectBox>
            </Field>
            <p className={styles.fieldHint}>The reason is kept on the referral.</p>
          </div>
        );
      })}
    </>
  );
}
