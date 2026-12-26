"use client";

import { useState } from "react";

import { Button, useOptionalToast } from "@/components/wf";
import { ArrivalIdentityDialog } from "@/components/ward-management/arrival-identity-dialog";
import { plannedArrivalNeedsBedCountReason } from "@/components/ward-management/capacity/planned-admissions-reducer";
import type { PlannedAdmission } from "@/components/ward-management/ward-admissions";
import {
  useOptionalWardFlowSelect,
  useWardFlowClock,
  useWardFlowSelect,
} from "@/components/ward-management/ward-flow-provider";
import { plannedArrivalUndoStep } from "@/components/ward-management/capacity/planned-arrival-undo";
import { useUndoableStep } from "@/components/ward-management/use-undoable-step";
import { usePatientOf } from "@/components/ward-management/ward-patient-name";
import { patientIdentityLine } from "@/components/ward-management/ward-patient-resolver";
import { useRouteRole } from "@/components/ward-management/ward-role-gate";
import { dispatchPermission } from "@/components/ward-management/ward-role-permissions";

/**
 * Audit four item 13 (A3-30, approved "with the shared control"): a planned-arrival alert that is
 * due offers Record check-in as its filled foot step. It asks through the one shared arrival confirm
 * (`ArrivalIdentityDialog`, item 45, "Check in at the ward?") and records the booking's own
 * arrival (`CONVERT_PLANNED_ADMISSION`), as the Planned panel does. A booking whose ward's bed count
 * is old needs a reason the Planned panel asks for, so then this returns null and Open bookings
 * stays the filled step. Item 93: the identity check stays, and the arrival then offers the standard
 * Undo toast (`plannedArrivalUndoStep`), which the engine refuses once anything has changed since.
 */
export function usePlannedArrivalOffered(booking: PlannedAdmission | undefined): boolean {
  const flow = useOptionalWardFlowSelect("units");
  const now = useWardFlowClock();
  const role = useRouteRole();
  if (
    !flow ||
    !booking ||
    booking.state !== "booked" ||
    booking.expectedArrivalAt === null ||
    booking.expectedArrivalAt > now
  )
    return false;
  if (!dispatchPermission(role, "CONVERT_PLANNED_ADMISSION").allowed) return false;
  const unit = flow.units.find((candidate) => candidate.id === booking.unitId);
  if (!unit || unit.isClosed) return false;
  return !plannedArrivalNeedsBedCountReason(booking, unit, now);
}

export function AlertPlannedArrival({
  booking,
  displayName,
  wardName,
  className,
}: {
  booking: PlannedAdmission;
  displayName: string;
  wardName: string;
  className?: string;
}) {
  const role = useRouteRole();
  const { dispatch, rejections } = useWardFlowSelect("dispatch", "rejections");
  const now = useWardFlowClock();
  const toast = useOptionalToast();
  const { run } = useUndoableStep({ dispatch, rejections, now, routeRole: role, toast });
  const patientOf = usePatientOf();
  const [asking, setAsking] = useState(false);
  // D-14: the booking's patient link is read through the resolver only, never off the record here.
  const resolved = role !== "executive" ? patientOf(booking) : undefined;
  const person = resolved?.patient ? resolved : undefined;

  const record = () => {
    setAsking(false);
    // Item 93 (18 Dec 2026, the D-421 pattern): the arrival offers the standard Undo toast.
    run(
      {
        type: "CONVERT_PLANNED_ADMISSION",
        role,
        now,
        ...(role === "ward" ? { actingUnitId: booking.unitId } : {}),
        plannedAdmissionId: booking.id,
        unitId: booking.unitId,
      },
      { ...plannedArrivalUndoStep(booking, role, displayName), success: `${displayName} arrived at ${wardName}` },
    );
  };

  return (
    <>
      <Button variant="pri" className={className} onClick={() => setAsking(true)} data-testid="alerts-planned-arrival">
        {/* Safety rule 5: every main button names the person. */}
        Check in for {displayName}
      </Button>
      <ArrivalIdentityDialog
        open={asking}
        person={person?.patient}
        identity={person ? patientIdentityLine(person) : displayName}
        wardName={wardName}
        onClose={() => setAsking(false)}
        onConfirm={record}
        testId="alerts-planned-arrival-identity"
      />
    </>
  );
}
