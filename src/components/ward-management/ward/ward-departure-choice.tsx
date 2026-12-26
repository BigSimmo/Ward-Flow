"use client";

import { useState } from "react";
import { endedInWardTransfer, type Admission } from "@/components/ward-management/ward-admissions";
import type { DepartureEntry } from "@/components/ward-management/ward-discharge-records";
import { useWardFlowSelect } from "@/components/ward-management/ward-flow-provider";
import { ListPicker } from "@/components/wf";
import { useAlreadyLeftChoice } from "./ward-already-left-choice";

/** MR-24: whether this destination is another psychiatric ward, so the sheet asks which one. */
export const asksReceivingWard = (destination: Admission["leavingDestination"]) =>
  endedInWardTransfer({ leavingDestination: destination });

/**
 * MR-24 (clinical sitting 26 Dec 2026): a move to another psychiatric ward asks which ward. It never
 * holds the step: left alone, every screen says the receiving ward is not recorded. A ward already on
 * the stay's own transfer record shows as the answer. The choice belongs to one stay.
 */
function useReceivingWardChoice(
  admission: Admission | undefined,
  destination: Admission["leavingDestination"],
  testId: string,
) {
  const { units } = useWardFlowSelect("units");
  const [choice, setChoice] = useState<{ admissionId: string; unitId: string } | null>(null);
  if (!admission || !asksReceivingWard(destination)) return { entry: {}, field: null };
  const transfer = admission.careJourney?.transfer;
  const recorded = transfer && transfer.step !== "cancelled" ? transfer.receivingUnitId : "";
  const unitId = choice?.admissionId === admission.id ? choice.unitId : recorded;
  const wards = units
    .filter((unit) => unit.id !== admission.unitId)
    .sort((left, right) => left.name.localeCompare(right.name));
  return {
    entry: unitId === "" ? {} : { receivingUnitId: unitId },
    field: (
      <ListPicker
        label="Receiving ward"
        placeholder="Not recorded"
        value={unitId === "" ? null : unitId}
        onChange={(next) => setChoice({ admissionId: admission.id, unitId: next ?? "" })}
        options={wards.map((unit) => ({ value: unit.id, label: unit.name }))}
        testId={testId}
      />
    ),
  };
}

/** What a departure still asks once its destination is chosen: the receiving ward, or why paper is missing. */
export function useDepartureChoice(
  admission: Admission | undefined,
  destination: Admission["leavingDestination"],
  testId: string,
) {
  const alreadyLeft = useAlreadyLeftChoice(admission, destination, `${testId}-already-left`);
  const receiving = useReceivingWardChoice(admission, destination, `${testId}-receiving-ward`);
  const entry: DepartureEntry = { ...alreadyLeft.entry, ...receiving.entry };
  return {
    needsPaper: alreadyLeft.needsPaper,
    held: alreadyLeft.held,
    entry,
    field:
      alreadyLeft.field || receiving.field ? (
        <>
          {receiving.field}
          {alreadyLeft.field}
        </>
      ) : null,
  };
}
