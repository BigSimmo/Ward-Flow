"use client";

/**
 * FE-17, FR-09, R2-28-04 (D-562 item 14): the result of a person's 7-day follow-up, "Spoke by phone"
 * included, recorded on the live community team page as the team's contact record. It took the place
 * of the picker the removed Midland demo had (D-686). Chosen, never typed; nothing pre-picked (D-71).
 */

import { confirmedWardCommand } from "@/components/ward-management/ward-command-completion";
import { SAVE_NOT_CONFIRMED } from "@/components/ward-management/ward-save-failure";
import { refusalReasonText } from "@/components/ward-management/ward-refusal-words";
import { useWardRaise } from "@/components/ward-management/ward-flow-raise";
import { useRouteRole } from "@/components/ward-management/ward-role-gate";
import type { ActionToast } from "@/components/ward-management/ward-action-toast";
import type { WardFlowState } from "@/components/ward-management/ward-flow-reducer";
import type { Instant } from "@/components/ward-management/ward-clock";
import {
  CLINICAL_FOLLOW_UP_RESULTS,
  CLINICAL_FOLLOW_UP_WORDS,
  FOLLOW_UP_UMRN,
  type ClinicalFollowUpResult,
} from "../ward-clinical-follow-up";
import { ChoiceChips } from "../ward/ward-bed-dossier-bits";
import { contactSavedLine } from "./use-community-contact-save";
import styles from "./community.module.css";

/** The latest result this team recorded for this person since they left hospital. */
export function latestFollowUpResult(
  contacts: WardFlowState["clinicalContacts"],
  teamId: string,
  umrn: string,
  since: Instant | null,
): ClinicalFollowUpResult | undefined {
  return contacts.findLast(
    (contact) =>
      contact.teamId === teamId && contact.followUp?.umrn === umrn && (since === null || contact.at >= since),
  )?.followUp?.result;
}

export function CommunitySevenDayFollowUp({
  admissionId,
  teamId,
  person,
  result,
  onMessage,
}: {
  admissionId: string;
  teamId: string;
  person: { formalName: string; umrn: string };
  result: ClinicalFollowUpResult | undefined;
  onMessage: (message: ActionToast) => void;
}) {
  // The desk is the session's (D-222), never typed here.
  const raise = useWardRaise(useRouteRole());
  // The contact record keeps a UMRN, so someone without one has no result to keep.
  if (!FOLLOW_UP_UMRN.test(person.umrn)) return null;
  const record = (picked: ClinicalFollowUpResult) => {
    const followUp = { umrn: person.umrn, result: picked };
    void Promise.resolve(confirmedWardCommand(raise("RECORD_CLINICAL_CONTACT", { teamId, followUp })))
      .then((outcome) => {
        if (outcome.status === "accepted") onMessage(contactSavedLine(followUp, person.formalName));
        else if (outcome.status === "refused")
          onMessage({
            warning: `Follow-up not recorded. ${outcome.message ? refusalReasonText(outcome.message) : ""}`.trim(),
          });
        else onMessage({ warning: outcome.message ? refusalReasonText(outcome.message) : SAVE_NOT_CONFIRMED });
      })
      .catch(() => onMessage({ warning: SAVE_NOT_CONFIRMED }));
  };
  return (
    <div className={styles.followUpReply} data-testid={`ward-community-seven-day-${admissionId}`}>
      <div>
        <span className={styles.followUpReplyLabel}>7-day follow-up</span>
        <ChoiceChips
          label="7-day follow-up"
          items={CLINICAL_FOLLOW_UP_RESULTS.map((id) => ({ id, label: CLINICAL_FOLLOW_UP_WORDS[id] }))}
          value={result ?? ""}
          onChange={record}
        />
      </div>
    </div>
  );
}
