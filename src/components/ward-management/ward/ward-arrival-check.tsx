"use client";

import { ArrivalIdentityDialog, type ArrivalTimes } from "@/components/ward-management/arrival-identity-dialog";
import { originPlaceLabel } from "@/components/ward-management/ward-movement-origin";
import { crewArrivalTime } from "@/components/ward-management/ward-crew-arrival-time";
import { useWardFlowSelect } from "@/components/ward-management/ward-flow-provider";
import type { Movement } from "@/components/ward-management/ward-model";
import { patientIdentityLine } from "@/components/ward-management/ward-patient-resolver";
import { ArrivalBed } from "../ward-arrival-bed";
import type { BedItem } from "./ward-bed-tone";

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
  const who = resolvePatientIdentity(movement);
  return (
    <ArrivalBed movement={movement} unit={unit} beds={beds} onClose={onClose}>
      {(bed, bedNumber) => (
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
          onConfirm={(late) => onConfirm(late, bedNumber)}
        />
      )}
    </ArrivalBed>
  );
}
