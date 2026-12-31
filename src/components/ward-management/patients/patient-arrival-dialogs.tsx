"use client";

import dynamic from "next/dynamic";

import { arrivalBedWords } from "@/components/ward-management/arrival-bed-words";
import {
  ArrivalIdentityDialog,
  type ArrivalIdentityPerson,
  type ArrivalTimes,
} from "@/components/ward-management/arrival-identity-dialog";
import { TransportExceptionDialog } from "@/components/ward-management/transport-exception-dialog";
import { withLoadRetry } from "@/components/ward-management/load-retry";
import type { Admission } from "@/components/ward-management/ward-admissions";
import { arrivalGaps } from "@/components/ward-management/ward-arrival-gaps";
import { crewArrivalTime } from "@/components/ward-management/ward-crew-arrival-time";
import type { WardFlowEvent } from "@/components/ward-management/ward-flow-events";
import type { Movement, Unit } from "@/components/ward-management/ward-model";

const WardArrivalBed = dynamic(
  withLoadRetry(() => import("@/components/ward-management/ward/ward-arrival-bed").then((m) => m.WardArrivalBed)),
  { ssr: false },
);

/**
 * What a check-in may carry beside the arrival: the coded reason for an open check, a late time, or
 * which arrival time the ward confirmed (R2-7-17).
 */
export type ArrivalExtra = Pick<Extract<WardFlowEvent, { type: "PATIENT_ARRIVED" }>, "exception" | "bedNumber"> &
  ArrivalTimes;

/** The two check-in dialogs on the patient's page: the identity check, or the reason a check is open. */
export function PatientArrivalDialogs({
  asking,
  movement,
  admissions,
  person,
  identity,
  unit,
  comingFrom,
  onClose,
  onRecord,
}: {
  asking: "exception" | "identity" | null;
  movement: Movement;
  admissions: readonly Admission[];
  person?: ArrivalIdentityPerson;
  identity: string;
  unit: Unit;
  comingFrom?: string;
  onClose: () => void;
  onRecord: (extra: ArrivalExtra) => void;
}) {
  if (asking === null) return null;
  // MR-21: with no bed pulled, the bed is chosen before either check-in dialog.
  return (
    <WardArrivalBed movement={movement} unit={unit} onClose={onClose}>
      {(bed, bedNumber) => {
        const record = (extra: ArrivalExtra) =>
          onRecord({ ...extra, ...(bedNumber === undefined ? {} : { bedNumber }) });
        return (
          <>
            <ArrivalIdentityDialog
              open={asking === "identity"}
              person={person}
              identity={identity}
              wardName={unit.name}
              comingFrom={comingFrom}
              bed={bed ?? arrivalBedWords(movement, admissions)}
              onClose={onClose}
              enteredLate={movement}
              crewArrivedAt={crewArrivalTime(movement)}
              onConfirm={record}
              testId="ward-patient-arrival-identity"
            />
            <TransportExceptionDialog
              open={asking === "exception"}
              who={identity}
              action="Record check-in"
              gaps={arrivalGaps(movement)}
              onClose={onClose}
              enteredLate={movement}
              crewArrivedAt={crewArrivalTime(movement)}
              onConfirm={(reason, late) => record({ exception: { gaps: arrivalGaps(movement), reason }, ...late })}
              testId="ward-patient-arrive-check"
            />
          </>
        );
      }}
    </WardArrivalBed>
  );
}
