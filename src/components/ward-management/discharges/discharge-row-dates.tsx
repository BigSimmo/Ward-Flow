"use client";

import { Badge, SrOnly } from "@/components/wf";
import type { Admission } from "@/components/ward-management/ward-admissions";
import type { Instant } from "@/components/ward-management/ward-clock";
import { dischargeMovement } from "@/components/ward-management/ward-discharge-records";
import { useOptionalWardFlowSelect, useWardFlowClock } from "@/components/ward-management/ward-flow-provider";
import { usePrinting } from "@/components/ward-management/use-printing";
import type { Movement } from "@/components/ward-management/ward-model";
import type { WardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { voluntaryAbsence } from "@/components/ward-management/ward-absence-words";
import { leaveStateWords, leaveTimeWords, type LeaveBed } from "@/components/ward-management/ward-model-leave";
import { recordedDate, recordedMoment } from "./discharge-board-model";
import styles from "./discharge-slipping-list.module.css";

export type DischargeRowDateFacts = {
  /** The return time the ward typed for leave in progress. */
  leaveReturn: Instant | null;
  /** The legal form in force and the review by day typed from its paper (`LegalForm.reviewBy`). */
  review: { code: string; at: Instant } | null;
};

/**
 * C13-6 (approved 1 Dec 2026): the two dates a Discharges row was missing, each only when it is
 * recorded. Both are typed by a person and shown as typed; nothing here is worked out from the Act.
 * A form a person recorded as ended has no review in force, so its review day is not shown.
 */
export function dischargeRowDateFacts(
  admission: Admission | undefined,
  state: Pick<WardFlowState, "movements"> & Partial<Pick<WardFlowState, "plannedAdmissions">>,
  leaveBeds: readonly LeaveBed[],
): DischargeRowDateFacts {
  if (!admission) return { leaveReturn: null, review: null };
  const leave = leaveBeds.find((entry) => entry.admissionId === admission.id);
  const form: Movement["legalForm"] = dischargeMovement(state, admission)?.legalForm;
  const reviewAt = form && form.endedBy === undefined ? form.reviewBy : undefined;
  return {
    leaveReturn: leave && Number.isFinite(leave.expectedReturn) ? leave.expectedReturn : null,
    review:
      form && typeof reviewAt === "number" && Number.isFinite(reviewAt) ? { code: form.code, at: reviewAt } : null,
  };
}

/**
 * The row's leave-return and legal review dates, as quiet kit tags. Drawn inside the checklist tag
 * cluster on a discharge still to happen, so they sit beside "Checklist 2/7" at every width.
 */
export function DischargeRowDates({ admissionId }: { admissionId: string | null | undefined }) {
  const flow = useOptionalWardFlowSelect(
    "admissions",
    "movements",
    "plannedAdmissions",
    "leaveBeds",
    "dayZero",
    "patients",
    "referrals",
  );
  const now = useWardFlowClock(0);
  const amPm = !usePrinting();
  if (!flow || !admissionId) return null;
  const admission = flow.admissions.find((entry) => entry.id === admissionId);
  const facts = dischargeRowDateFacts(admission, flow, flow.leaveBeds);
  if (facts.leaveReturn === null && facts.review === null) return null;
  // MR-05: absent, or past the typed time, never reads "On leave".
  const leave = flow.leaveBeds.find((entry) => entry.admissionId === admissionId);
  const state = leave ? leaveStateWords(leave, now, voluntaryAbsence(leave, flow)) : "On leave";
  const returnAt = facts.leaveReturn === null ? "" : recordedMoment(facts.leaveReturn, flow.dayZero, { amPm });
  const leaveWords = leave?.absentWithoutLeave
    ? state
    : state === "On leave" && !leave?.returnTimeNotKnown
      ? `On leave, back ${returnAt}`
      : `${state}, ${leaveTimeWords(leave ?? {}, returnAt, state !== "On leave")}`;
  return (
    <span className={styles.rowDates} data-testid={`ward-discharge-row-dates-${admissionId}`}>
      {facts.leaveReturn !== null ? (
        <>
          <SrOnly>, </SrOnly>
          <Badge
            className={styles.leaveTag}
            size="sm"
            tone={state === "On leave" ? "info" : state === "Absent without leave" ? "danger" : "warning"}
          >
            {leaveWords}
          </Badge>
        </>
      ) : null}
      {facts.review !== null ? (
        <>
          <SrOnly>, </SrOnly>
          <Badge size="sm" tone="neutral">
            Form {facts.review.code} review by {recordedDate(facts.review.at, flow.dayZero)}
          </Badge>
        </>
      ) : null}
    </span>
  );
}
