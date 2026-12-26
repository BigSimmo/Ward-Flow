"use client";

import { useId, useState } from "react";

import { Button, ChipGroup, FilterChip } from "@/components/wf";
import { correctedLine } from "@/components/ward-management/ward-corrections";
import { formatInstantWithDay } from "@/components/ward-management/ward-clock";
import { useWardFlowClock } from "@/components/ward-management/ward-flow-provider";
import { useWardRaise } from "@/components/ward-management/ward-flow-raise";
import {
  BED_RELEASE_WAITING_ON,
  type BedRelease,
  type BedReleaseWaitingOn,
} from "@/components/ward-management/ward-model";
import { useRoleGate, useRouteRole } from "@/components/ward-management/ward-role-gate";
import { SaveFailedLine } from "@/components/ward-management/ward-save-failed-line";
import { useHoldOpenForm } from "@/components/ward-management/use-hold-open-form";
import { useWardFormSave } from "@/components/ward-management/use-ward-form-save";

/**
 * R2-37-2 (Josh, 26 Dec 2026): a confirmed discharge that falls through goes back to expected once
 * the five minute Undo has closed. It asks what the discharge is waiting on (`REVERT_BED_RELEASE`);
 * the confirmation it takes back stays listed, marked Corrected.
 */
export function DischargeBackToExpected({ release }: { release: BedRelease }) {
  const role = useRouteRole();
  const now = useWardFlowClock();
  const raise = useWardRaise(role);
  const gate = useRoleGate()("REVERT_BED_RELEASE");
  const save = useWardFormSave(`back-to-expected-${release.id}`);
  const [open, setOpen] = useState(false);
  const [waitingOn, setWaitingOn] = useState<BedReleaseWaitingOn | "">("");
  const labelId = useId();
  useHoldOpenForm(open && release.state === "confirmed" && gate.allowed);
  const corrections = (release.confirmationCorrections ?? []).map((correction) => (
    <p key={correction.at} data-testid="discharge-confirmation-corrected">
      Discharge confirmed {formatInstantWithDay(correction.confirmedAt, now)}. {correctedLine(correction, now)}.
    </p>
  ));
  if (release.state !== "confirmed" || !gate.allowed) return corrections.length > 0 ? <>{corrections}</> : null;
  if (!open)
    return (
      <>
        {corrections}
        <Button
          variant="ghost"
          size="sm"
          onClick={() => setOpen(true)}
          data-testid={`discharge-back-to-expected-${release.id}`}
        >
          Back to expected
        </Button>
      </>
    );
  return (
    <div>
      {corrections}
      <p id={labelId}>What is it waiting on?</p>
      <ChipGroup label="What is it waiting on?" labelledBy={labelId}>
        {BED_RELEASE_WAITING_ON.map((choice) => (
          <FilterChip
            key={choice}
            pressed={waitingOn === choice}
            unavailable={save.pending}
            onPressedChange={(on) => {
              if (!save.pending) setWaitingOn(on ? choice : "");
            }}
          >
            {choice}
          </FilterChip>
        ))}
      </ChipGroup>
      <SaveFailedLine save={save} />
      <Button
        variant="sec"
        size="sm"
        disabledReason={save.pending ? "Saving" : waitingOn === "" ? "Choose what it is waiting on" : undefined}
        reasonDisplay="tooltip"
        onClick={() => {
          if (waitingOn === "") return;
          save.submit(
            () => raise("REVERT_BED_RELEASE", { releaseId: release.id, actingUnitId: release.unitId, waitingOn }),
            () => {
              setOpen(false);
              setWaitingOn("");
            },
          );
        }}
        data-testid={`discharge-back-to-expected-save-${release.id}`}
      >
        Back to expected
      </Button>{" "}
      <Button variant="ghost" size="sm" onClick={() => setOpen(false)}>
        Cancel
      </Button>
    </div>
  );
}
