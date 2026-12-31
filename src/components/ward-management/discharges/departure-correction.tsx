"use client";

import { useState } from "react";

import { Button, useOptionalToast } from "@/components/wf";
import { correctedLine } from "@/components/ward-management/ward-corrections";
import { formatInstantWithDay } from "@/components/ward-management/ward-clock";
import { useWardFlowClock, useWardFlowSelect } from "@/components/ward-management/ward-flow-provider";
import { useWardRaise } from "@/components/ward-management/ward-flow-raise";
import { useRoleGate, useRouteRole } from "@/components/ward-management/ward-role-gate";
import { SaveFailedLine } from "@/components/ward-management/ward-save-failed-line";
import { useWardFormSave } from "@/components/ward-management/use-ward-form-save";

/**
 * R2-14-7 (Josh, 26 Dec 2026): a departure recorded in error is put back, "still here", once the five
 * minute Undo has closed and only while the bed has not been given to someone else. Two taps, because
 * it takes the bed again. The departure stays listed, marked Corrected.
 */
export function DepartureCorrection({
  admissionId,
  onCorrected,
}: {
  admissionId: string;
  /** NEW-39: the correction can take this entry off the list, so the panel around it closes. */
  onCorrected?: () => void;
}) {
  const toast = useOptionalToast();
  const role = useRouteRole();
  const now = useWardFlowClock();
  const { admissions } = useWardFlowSelect("admissions");
  const raise = useWardRaise(role);
  const gate = useRoleGate()("CORRECT_DEPARTURE");
  const save = useWardFormSave(`departure-correction-${admissionId}`);
  const [asking, setAsking] = useState(false);
  const stay = admissions.find((admission) => admission.id === admissionId);
  if (!stay) return null;
  const canCorrect = stay.state === "departed" && gate.allowed;
  const corrections = stay.departureCorrections ?? [];
  if (!canCorrect && corrections.length === 0) return null;
  return (
    <div>
      {corrections.map((correction) => (
        <p key={correction.at} data-testid="departure-corrected">
          Left the ward {formatInstantWithDay(correction.leftAt, now)}. {correctedLine(correction, now)}.
        </p>
      ))}
      {canCorrect && !asking ? (
        <Button variant="ghost" size="sm" onClick={() => setAsking(true)} data-testid="departure-correct">
          Recorded in error, still here
        </Button>
      ) : null}
      {canCorrect && asking ? (
        <>
          <p>This puts the person back in their bed. It works only if the bed has not been given to someone else.</p>
          <Button
            variant="sec"
            size="sm"
            disabledReason={save.pending ? "Saving" : undefined}
            reasonDisplay="tooltip"
            onClick={() =>
              save.submit(
                () => {
                  const completion = raise("CORRECT_DEPARTURE", { admissionId, actingUnitId: stay.unitId });
                  // Read off the command itself: this form can be gone by the time the answer lands.
                  void Promise.resolve(completion).then((outcome) => {
                    if (outcome?.status !== "accepted" || !onCorrected) return;
                    toast?.push({ tone: "success", title: "Recorded as still here. Back in their bed." });
                    onCorrected();
                  });
                  return completion;
                },
                () => setAsking(false),
              )
            }
            data-testid="departure-correct-save"
          >
            Still here
          </Button>{" "}
          <Button variant="ghost" size="sm" onClick={() => setAsking(false)}>
            Cancel
          </Button>
        </>
      ) : null}
      <SaveFailedLine save={save} />
    </div>
  );
}
