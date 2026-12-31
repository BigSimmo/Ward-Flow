"use client";

// MR-21: the one "which bed?" step before a check-in, shared by the ward's own check (`WardArrivalCheck`),
// the Bed board and the patient page, so no screen picks a bed unseen.

import dynamic from "next/dynamic";
import { useState, type ReactNode } from "react";

import { withLoadRetry } from "@/components/ward-management/load-retry";
import { wardBedItems } from "@/components/ward-management/ward-bed-list-pack-rows";
import { useWardFlowClock, useWardFlowSelect } from "@/components/ward-management/ward-flow-provider";
import type { Movement, Unit } from "@/components/ward-management/ward-model";
import { bedAtCheckIn, bedWords, NO_BED_READY_AT_CHECK_IN } from "./ward/ward-bed-at-check-in";
import type { BedItem } from "./ward/ward-bed-tone";

const PullBedChoiceSheet = dynamic(
  withLoadRetry(() => import("./ward/ward-pull-bed-choice-sheet").then((m) => m.PullBedChoiceSheet)),
  { ssr: false },
);

export type ArrivalBedProps = {
  movement: Movement;
  unit: { readonly name: string; readonly speciallingCapacity: number };
  onClose: () => void;
  /** The check-in step: the bed line (unset when this list cannot say) and the bed chosen here. */
  children: (bed: string | undefined, bedNumber: number | undefined) => ReactNode;
};

/** Someone here with no bed pulled has theirs chosen first; with none ready, check-in still goes on. */
export function ArrivalBed({
  movement,
  unit,
  beds,
  onClose,
  children,
}: ArrivalBedProps & { beds: readonly BedItem[] }) {
  const { resolvePatientIdentity } = useWardFlowSelect("resolvePatientIdentity");
  const [chosen, setChosen] = useState<number | undefined>();
  const at = bedAtCheckIn(movement, beds);
  if (at.kind === "choose" && chosen === undefined)
    return (
      <PullBedChoiceSheet
        movement={movement}
        name={resolvePatientIdentity(movement).formalName}
        unitName={unit.name}
        beds={beds}
        isMixed={beds.some((bed) => bed.designation !== undefined)}
        askBed
        arriving
        heldBed={movement.heldBedNumber}
        speciallingPlaces={unit.speciallingCapacity}
        onChoose={({ bedNumber }) => setChosen(bedNumber)}
        onCancel={onClose}
      />
    );
  const words =
    chosen !== undefined
      ? bedWords(chosen)
      : at.kind === "pulled"
        ? bedWords(at.bedNumber)
        : at.kind === "none"
          ? NO_BED_READY_AT_CHECK_IN
          : undefined;
  return children(words, chosen);
}

/** The same step away from the ward's own page, building that ward's bed list from the records. */
export function WardArrivalBed(props: ArrivalBedProps & { unit: Unit }) {
  const flow = useWardFlowSelect(
    "admissions",
    "bedReleases",
    "leaveBeds",
    "movements",
    "patients",
    "plannedAdmissions",
    "resolvePatientIdentity",
    "wardReferralInbox",
    "dayZero",
  );
  const now = useWardFlowClock();
  // The criteria chip is not read here, so it is left off.
  const beds = wardBedItems({ ...flow, unit: props.unit, now, criteriaLedOn: false });
  return <ArrivalBed {...props} beds={beds} />;
}
