"use client";

import { useWardFeatureFlag } from "@/components/ward-management/shell/ward-feature-flag-store";
import type { Admission } from "@/components/ward-management/ward-admissions";
import { dischargeChecklist, outstandingDischargeChecks } from "@/components/ward-management/ward-discharge-checklist";
import {
  criteriaLedDepartureNote,
  dischargeCriteriaStatus,
} from "@/components/ward-management/ward-discharge-criteria";
import { admissionCriteriaEligibility } from "@/components/ward-management/ward-discharge-records";
import { useWardFlowClock, useWardFlowSelect } from "@/components/ward-management/ward-flow-provider";
import styles from "./board.module.css";

/**
 * REG-96: Before handover's discharge box says what the bed drawer's does before a discharge is
 * recorded: the checklist items still open and where the discharge criteria stand (D-64). Advice
 * only, so nothing here blocks Record discharge (D-333 item 3).
 */
export function WardLeavingOpenNotes({ admission }: { admission: Admission | undefined }) {
  const now = useWardFlowClock();
  const criteriaLedOn = useWardFeatureFlag("top25-criteria-led-discharge");
  const { bedReleases, ...legalRecords } = useWardFlowSelect(
    "bedReleases",
    "movements",
    "patients",
    "plannedAdmissions",
  );
  if (admission?.state !== "occupied") return null;
  const outstanding = outstandingDischargeChecks(
    dischargeChecklist({
      dischargeChecks: admission.dischargeChecks,
      followUp: admission.followUp,
      followUpReply: admission.followUpReply,
      dependencies: bedReleases.find(
        (release) => release.admissionId === admission.id && release.state !== "discharged",
      )?.dependencies,
    }),
  );
  const criteria =
    criteriaLedOn && admission.dischargeCriteria
      ? criteriaLedDepartureNote(
          dischargeCriteriaStatus(
            admission.dischargeCriteria,
            admissionCriteriaEligibility(legalRecords, admission),
            now,
          ),
        )
      : null;
  return (
    <>
      {criteria ? (
        <p className={styles.confirmDialogHint} role="note" data-testid="ward-board-confirm-criteria">
          {criteria}
        </p>
      ) : null}
      {outstanding.length > 0 ? (
        <p className={styles.confirmDialogHint} role="note" data-testid="ward-board-confirm-checklist">
          Still outstanding: {outstanding.join(", ")}. You can still record the discharge.
        </p>
      ) : null}
    </>
  );
}
