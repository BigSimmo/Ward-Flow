import { CircleAlert, CircleDot } from "lucide-react";

import { dueSoonThresholdsOf, type Instant } from "@/components/ward-management/ward-clock";
import { isOpen, type InboxItem } from "@/components/ward-management/ward-derivations";
import type { WardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { INBOX_CATEGORIES } from "@/components/ward-management/ward-inbox-reducer";
import { admittedOnAForm } from "@/components/ward-management/ward-legal-admitted";
import {
  formEndsWithinWords,
  legalEndMarks,
  RECORDED_END_TIME_PASSED,
  type LegalEndMark,
} from "@/components/ward-management/ward-legal-end-time";
import { currentLegalPosition } from "@/components/ward-management/ward-legal-form-progression";
import { legalFormName } from "@/components/ward-management/ward-legal-forms";
import { typedTimePhrase } from "@/components/ward-management/ward-legal-time-as-typed";
import type { Movement } from "@/components/ward-management/ward-model";

/**
 * THE ALERT ROWS FOR A TYPED END TIME (clinical sitting 26 Dec 2026, Q9 and Q10). Amber within the
 * Settings soon warning (3 hours), red under Act now within the urgent one (1 hour). A replaced form
 * keeps its own row, soon, near and passed, until a person records how it ended (REG-8).
 *
 * The passed row for the form on file is not built here: `buildActionInbox` and
 * `admittedLegalInboxItems` already raise it.
 */

/** One row's category for each stage. A new stage is a new row id, so a snooze never hides the next. */
function categoryOf(mark: LegalEndMark): keyof typeof INBOX_CATEGORIES | undefined {
  const earlier = mark.earlierIndex !== undefined;
  if (mark.standing === "passed") return earlier ? "earlier_form_end_passed" : undefined;
  if (mark.standing === "urgent") return earlier ? "earlier_form_ending_now" : "form_ending_now";
  return earlier ? "earlier_form_ending_soon" : "form_ending_soon";
}

/**
 * Who can act on it, in the owner words `inboxOwnerRoles` reads (Q18): the ward for a person in its
 * bed, otherwise the team sending them, who also keep it while the person travels.
 */
export function legalEndOwner(movement: Movement, admitted: boolean): string {
  if (admitted) return "Nurse in charge";
  return movement.originEdId === undefined ? "Community team" : "Sending team";
}

function formNameOf(mark: LegalEndMark): string {
  const form = currentLegalPosition(mark.movement).form;
  if (mark.earlierIndex === undefined) return form ? legalFormName(form) : mark.formWords;
  return `Earlier ${legalFormName({ code: mark.formCode })}`;
}

export function legalEndInboxItems(
  source: Pick<WardFlowState, "movements" | "configuration"> & {
    admissions?: readonly WardFlowState["admissions"][number][];
    dayZero?: Date;
  },
  now: Instant,
): InboxItem[] {
  const thresholds = dueSoonThresholdsOf(source.configuration);
  const people = [
    ...source.movements.filter(isOpen).map((movement) => ({ movement, admitted: false })),
    ...admittedOnAForm(source.movements, source.admissions ?? []).map((movement) => ({ movement, admitted: true })),
  ];
  const rows = new Map<string, InboxItem>();
  for (const { movement, admitted } of people) {
    // Earliest typed end first, so two replaced forms at one stage show the one that comes first.
    const marks = legalEndMarks(movement, now, thresholds).sort((a, b) => a.dueAt - b.dueAt);
    for (const mark of marks) {
      const key = categoryOf(mark);
      if (key === undefined) continue;
      const { idPrefix, kind } = INBOX_CATEGORIES[key];
      const id = `${idPrefix}${movement.id}`;
      if (rows.has(id)) continue;
      const title =
        mark.standing === "passed" ? RECORDED_END_TIME_PASSED : formEndsWithinWords(mark.standing, thresholds);
      rows.set(id, {
        id,
        kind,
        tone: mark.standing === "soon" ? "warning" : "danger",
        icon: mark.standing === "soon" ? CircleDot : CircleAlert,
        title:
          mark.earlierIndex === undefined ? title : `Earlier form: ${title.charAt(0).toLowerCase()}${title.slice(1)}`,
        detail: `${movement.id} · ${admitted ? "admitted · " : ""}${formNameOf(mark)} · ${typedTimePhrase(mark.dueAt, now, source.dayZero)}`,
        owner: legalEndOwner(movement, admitted),
        movementId: movement.id,
        formWords: mark.formWords,
        dueAt: mark.dueAt,
      });
    }
  }
  return [...rows.values()];
}
