"use client";

import { arrivalBedWords } from "@/components/ward-management/arrival-bed-words";
import {
  ArrivalIdentityDialog,
  type ArrivalIdentityPerson,
} from "@/components/ward-management/arrival-identity-dialog";
import { TransportExceptionDialog } from "@/components/ward-management/transport-exception-dialog";
import type { Admission } from "@/components/ward-management/ward-admissions";
import { arrivalGaps } from "@/components/ward-management/ward-arrival-gaps";
import type { LateEntry } from "@/components/ward-management/ward-entered-late";
import type { WardFlowEvent } from "@/components/ward-management/ward-flow-events";
import type { Movement } from "@/components/ward-management/ward-model";

/** What a check-in may carry beside the arrival: the coded reason for an open check, and a late time. */
export type ArrivalExtra = Pick<Extract<WardFlowEvent, { type: "PATIENT_ARRIVED" }>, "exception"> & LateEntry;

/** The two check-in dialogs on the patient's page: the identity check, or the reason a check is open. */
export function PatientArrivalDialogs({
  asking,
  movement,
  admissions,
  person,
  identity,
  wardName,
  comingFrom,
  onClose,
  onRecord,
}: {
  asking: "exception" | "identity" | null;
  movement: Movement;
  admissions: readonly Admission[];
  person?: ArrivalIdentityPerson;
  identity: string;
  wardName: string;
  comingFrom?: string;
  onClose: () => void;
  onRecord: (extra: ArrivalExtra) => void;
}) {
  return (
    <>
      <ArrivalIdentityDialog
        open={asking === "identity"}
        person={person}
        identity={identity}
        wardName={wardName}
        comingFrom={comingFrom}
        bed={arrivalBedWords(movement, admissions)}
        onClose={onClose}
        enteredLate={movement}
        onConfirm={onRecord}
        testId="ward-patient-arrival-identity"
      />
      <TransportExceptionDialog
        open={asking === "exception"}
        who={identity}
        action="Record check-in"
        gaps={arrivalGaps(movement)}
        onClose={onClose}
        enteredLate={movement}
        onConfirm={(reason, late) => onRecord({ exception: { gaps: arrivalGaps(movement), reason }, ...late })}
        testId="ward-patient-arrive-check"
      />
    </>
  );
}
