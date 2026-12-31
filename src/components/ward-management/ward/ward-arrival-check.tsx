"use client";

import dynamic from "next/dynamic";
import { useState } from "react";

import { ArrivalIdentityDialog, type ArrivalTimes } from "@/components/ward-management/arrival-identity-dialog";
import { withLoadRetry } from "@/components/ward-management/load-retry";
import { originPlaceLabel } from "@/components/ward-management/ward-movement-origin";
import { crewArrivalTime } from "@/components/ward-management/ward-crew-arrival-time";
import { useWardFlowSelect } from "@/components/ward-management/ward-flow-provider";
import type { Movement } from "@/components/ward-management/ward-model";
import { patientIdentityLine } from "@/components/ward-management/ward-patient-resolver";
import type { BedItem } from "./ward-bed-tone";
import { bedAtCheckIn, NO_BED_READY_AT_CHECK_IN, bedWords } from "./ward-bed-at-check-in";

const PullBedChoiceSheet = dynamic(
  withLoadRetry(() => import("./ward-pull-bed-choice-sheet").then((m) => m.PullBedChoiceSheet)),
  { ssr: false },
);

/**
 * MR-21: check-in on the ward names the bed. Someone here with no bed pulled has theirs chosen
 * first, in the pull step's own bed list, so no bed is picked unseen. With no bed ready, check-in
 * still goes on and says so: an arrival is always recorded. Mount it keyed by the movement.
 */
export function WardArrivalCheck({
  movement,
  unit,
  beds,
  onConfirm,
  onClose,
}: {
  movement: Movement;
  unit: { readonly name: string; readonly speciallingCapacity: number };
  beds: readonly BedItem[];
  onConfirm: (late: ArrivalTimes, bedNumber?: number) => void;
  onClose: () => void;
}) {
  const { resolvePatientIdentity } = useWardFlowSelect("resolvePatientIdentity");
  const [chosen, setChosen] = useState<number | undefined>();
  const who = resolvePatientIdentity(movement);
  const at = bedAtCheckIn(movement, beds);
  if (at.kind === "choose" && chosen === undefined)
    return (
      <PullBedChoiceSheet
        movement={movement}
        name={who.formalName}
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
  const bed =
    chosen !== undefined
      ? bedWords(chosen)
      : at.kind === "pulled"
        ? bedWords(at.bedNumber)
        : at.kind === "none"
          ? NO_BED_READY_AT_CHECK_IN
          : undefined;
  return (
    <ArrivalIdentityDialog
      open
      person={who.patient}
      identity={patientIdentityLine(who)}
      wardName={unit.name}
      comingFrom={originPlaceLabel(movement)}
      bed={bed}
      onClose={onClose}
      enteredLate={movement}
      crewArrivedAt={crewArrivalTime(movement)}
      onConfirm={(late) => onConfirm(late, chosen)}
    />
  );
}
