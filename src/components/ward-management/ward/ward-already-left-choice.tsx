"use client";

import { useState } from "react";
import type { Admission } from "@/components/ward-management/ward-admissions";
import { ALREADY_LEFT_REASONS, type AlreadyLeftReason } from "@/components/ward-management/ward-clinical-reasons";
import { departureNeedsPaperAuthority } from "@/components/ward-management/ward-discharge-records";
import { useWardFlowSelect } from "@/components/ward-management/ward-flow-provider";
import { Field, Select } from "@/components/wf";

/** What the held step says. `where` names the part of the screen that records the paper. */
export const paperFirstWords = (where: string) => `Record the paper, or say they have already left, under ${where}`;

/** The same words on Discharges and the Bed board, where the paper is recorded on another screen. */
export const PAPER_FIRST_ELSEWHERE =
  "Record the paper on the bed's panel in My ward, under Going to, or say they have already left";

/** Whether this stay must have its paper recorded before it is recorded as having left (WT-02). */
export function useLeaveNeedsPaperAuthority(
  admission: Admission | undefined,
  destination: Admission["leavingDestination"],
): boolean {
  const { patients, movements, plannedAdmissions } = useWardFlowSelect("patients", "movements", "plannedAdmissions");
  return (
    admission !== undefined &&
    admission.state === "occupied" &&
    departureNeedsPaperAuthority({ patients, movements, plannedAdmissions }, admission, destination)
  );
}

/**
 * Clinical sitting 26 Dec 2026, Q27e: an involuntary person going home with no paper recorded stays
 * stopped, but somebody who has already left must still be recordable, with a reason. The choice
 * belongs to one stay and is never carried to the next.
 */
export function useAlreadyLeftChoice(
  admission: Admission | undefined,
  destination: Admission["leavingDestination"],
  testId: string,
) {
  const [choice, setChoice] = useState<{ admissionId: string; reason: AlreadyLeftReason } | null>(null);
  const needsPaper = useLeaveNeedsPaperAuthority(admission, destination);
  const reason = needsPaper && choice?.admissionId === admission?.id ? choice?.reason : undefined;
  return {
    needsPaper,
    reason,
    /** Held until the paper is recorded or a reason is chosen. */
    held: needsPaper && reason === undefined,
    entry: reason === undefined ? {} : { alreadyLeftReason: reason },
    field:
      needsPaper && admission ? (
        <Field label="If they have already left, say why" hint="This does not end the order. Record the paper as well.">
          <Select
            data-testid={testId}
            value={reason ?? ""}
            onChange={(event) => {
              const next = ALREADY_LEFT_REASONS.find((option) => option === event.target.value);
              setChoice(next ? { admissionId: admission.id, reason: next } : null);
            }}
          >
            <option value="">They have not left yet</option>
            {ALREADY_LEFT_REASONS.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </Select>
        </Field>
      ) : null,
  };
}
