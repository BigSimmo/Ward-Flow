import type { LegalStatus } from "./ward-model";
import { isNotVoluntary } from "@/components/ward-management/ward-legal-meaning";

/**
 * Findings 6 and 78 (Josh, 27 Oct 2026): a legal form that does not fit the legal status is a
 * warning, never a block. The clinician still chooses both (owner, 24 Aug 2026: "avoid any hard
 * rules now"), so only the two plain contradictions are named: a form for a voluntary patient, and
 * no form for a status that rests on one. Which form fits which status is not judged here.
 *
 * `formCode` is the chosen form's code, `null` for "No form", or `undefined` while unanswered.
 *
 * D-186 item 5: this is the pairing half of the legal order rules, which live together in
 * `ward-legal-order-rules.ts` (`legalRecordWarnings`) for the record actions and the sample check.
 */
export function legalFormStatusWarning(
  legalStatus: LegalStatus | "" | undefined,
  formCode: string | null | undefined,
): string | null {
  if (!legalStatus || formCode === undefined) return null;
  if (legalStatus === "Voluntary" && formCode !== null) {
    return `Check the legal form: Form ${formCode} is chosen, but the legal status is Voluntary.`;
  }
  if (isNotVoluntary(legalStatus) && formCode === null) {
    return `Check the legal form: no form is chosen, but the legal status is ${legalStatus}.`;
  }
  return null;
}

/** The pull form's "No form" answer, as the form choice lists carry it. */
export const NO_LEGAL_FORM_CHOICE = "none";

/**
 * Item 19 (30 Nov 2026 rulings, psychology audit P42): the legal form choices on Pull the bed with
 * the ones that fit the chosen legal status first, and every other choice below. Order only:
 * nothing is removed, and "fits" is only the absence of `legalFormStatusWarning`'s two plain
 * contradictions, so no form is judged likelier than another. With no status chosen, the list keeps
 * its own order as one group. `choices` are form codes plus `NO_LEGAL_FORM_CHOICE`.
 */
export function legalFormChoicesByFit<T extends { value: string }>(
  legalStatus: LegalStatus | "" | undefined,
  choices: readonly T[],
): { fitting: T[]; rest: T[] } {
  if (!legalStatus) return { fitting: [], rest: [...choices] };
  const fits = (choice: T) =>
    legalFormStatusWarning(legalStatus, choice.value === NO_LEGAL_FORM_CHOICE ? null : choice.value) === null;
  return { fitting: choices.filter(fits), rest: choices.filter((choice) => !fits(choice)) };
}
