"use client";

import { Fragment } from "react";

import { ChipGroup, FilterChip } from "@/components/wf";
import type { Movement } from "../ward-model";
import { legalFormName, SELECTABLE_LEGAL_FORMS } from "../ward-legal-forms";
import { legalFormChoicesByFit, legalFormStatusWarning, NO_LEGAL_FORM_CHOICE } from "../ward-legal-form-fit";
import { isNotVoluntary } from "../ward-legal-meaning";
import { pullFactSource, pullFactSourceText } from "../pull-bed-facts";
import styles from "./patient-transit-operations.module.css";

/**
 * U8 (Q2, Josh 30 Nov 2026): the legal facts on the transit panel's Pull the bed. Recorded, legal
 * status and form are two read lines; a missing form is asked here, as the Home form does, with the
 * same source line. Item 46 (30 Nov 2026 rulings): the chosen form stays on the pull and is never
 * saved to the journey (D-188 point b, D-289). Moved out of `patient-transit-operations.tsx` to keep
 * that file within its line limit; behaviour unchanged.
 */
export function PullBedLegalFacts({
  movement,
  formAsked,
  form,
  pending,
  desk,
  onChoose,
}: {
  movement: Movement;
  formAsked: boolean;
  form: string;
  pending: boolean;
  desk: "ward" | "coordinator";
  onChoose: (value: string) => void;
}) {
  const choices = legalFormChoicesByFit(
    movement.legalStatus,
    [{ value: NO_LEGAL_FORM_CHOICE, label: "No form" }].concat(
      SELECTABLE_LEGAL_FORMS.map((candidate) => ({ value: candidate.code, label: legalFormName(candidate) })),
    ),
  );
  // Finding 78: a form that does not fit the status warns and never blocks, as on the Home form.
  const warning =
    form === "" ? null : legalFormStatusWarning(movement.legalStatus, form === NO_LEGAL_FORM_CHOICE ? null : form);
  const groups = [
    { label: `Legal form · fits ${movement.legalStatus}`, choices: choices.fitting },
    { label: choices.fitting.length > 0 ? "Other choices" : "Legal form", choices: choices.rest },
  ].filter((group) => group.choices.length > 0);
  return (
    <>
      {/* U8 fix: one two-row label and value grid; where the facts came from is said once. */}
      <div className={styles.pullFactsBlock}>
        <dl className={styles.pullFacts} data-testid="ward-transit-pull-facts">
          <dt>Legal status</dt>
          <dd>{movement.legalStatus}</dd>
          {formAsked ? null : (
            <>
              <dt>Legal form</dt>
              <dd>
                {movement.legalForm
                  ? legalFormName(movement.legalForm)
                  : isNotVoluntary(movement.legalStatus)
                    ? "Not recorded"
                    : "No form"}
              </dd>
            </>
          )}
        </dl>
        <p className={styles.pullFactsSource}>
          {pullFactSourceText(pullFactSource(true, false, "Recorded on the journey", "coordinator"))}
        </p>
      </div>
      {formAsked ? (
        <div data-testid="ward-transit-pull-form" data-value={form}>
          {/* Item 19 (30 Nov 2026 rulings, P42): the forms that fit the status first, the rest below. */}
          {groups.map((group) => (
            <Fragment key={group.label}>
              <p className={styles.deckHint} aria-hidden="true">
                {group.label}
              </p>
              <ChipGroup label={group.label}>
                {group.choices.map((choice) => (
                  <FilterChip
                    key={choice.value}
                    pressed={form === choice.value}
                    unavailable={pending}
                    onPressedChange={() => {
                      if (pending) return;
                      onChoose(choice.value);
                    }}
                  >
                    {choice.label}
                  </FilterChip>
                ))}
              </ChipGroup>
            </Fragment>
          ))}
          <p className={styles.deckHint}>{pullFactSourceText(pullFactSource(false, form !== "", "", desk))}</p>
          {warning ? (
            <p className={styles.deckHint} role="status" data-testid="ward-transit-pull-form-mismatch">
              {warning} You can still pull the bed.
            </p>
          ) : null}
        </div>
      ) : null}
    </>
  );
}
