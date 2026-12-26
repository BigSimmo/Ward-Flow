"use client";

import { useId, useState } from "react";

import { Button, buttonClass } from "@/components/wf";
import { useUndoableStep, type UndoableStepOptions } from "@/components/ward-management/use-undoable-step";
import {
  CANCEL_TRANSPORT_REASONS,
  RELEASE_PULL_REASONS,
  changeReasonLabels,
} from "@/components/ward-management/ward-change-reasons";
import { useDeskActingWard } from "@/components/ward-management/ward-desk-acting-ward";
import type { Movement } from "@/components/ward-management/ward-model";
import { useRoleGate, useRouteRole } from "@/components/ward-management/ward-role-gate";

import styles from "./ward-extend-hold.module.css";

type Which = "release" | "cancel";

/**
 * 154 (friction, Josh 18 Dec 2026): "Release bed" and "Cancel transport" sit beside "Extend pull",
 * not under "Review and corrections". Each opens the same reason chips (one picker, nothing chosen
 * for you), one tap on a reason records it, and the toast keeps its Undo (D-421, `UNDO_RELEASE_STEP`).
 * Each shows only while the engine would take it, as `RELEASE_PULL` and `CANCEL_TRANSPORT` check.
 */
export function ReleaseCancelControls({
  movement,
  dispatch,
  rejections,
  now,
  patientName,
  identityLine,
}: {
  movement: Movement;
  patientName: string;
  /** CT-19: "Name · UMRN" as `patientIdentityLine` writes it (a hidden-identity desk gets its own words). */
  identityLine?: string;
} & Pick<UndoableStepOptions, "dispatch" | "rejections" | "now">) {
  const routeRole = useRouteRole();
  const gate = useRoleGate();
  const { acting } = useDeskActingWard(routeRole, movement.acceptedUnitId);
  const { run } = useUndoableStep({ dispatch, rejections, now, routeRole });
  const [open, setOpen] = useState<Which | null>(null);
  const chipsId = useId();
  const whoId = useId();
  const transport = movement.transport;
  const activeTransport = transport !== undefined && transport.cancelledAt === undefined;
  const releasable = movement.stage === "pulled" && !movement.closure;
  const canRelease = releasable && !activeTransport;
  // PJ-22 (WLQ-11): a ward may cancel only the transport it booked, and acts as that ward to do it.
  const bookedBy = transport?.bookedBy;
  const { acting: bookingWard, bedElsewhere: notItsBooking } = useDeskActingWard(
    routeRole,
    bookedBy?.role === "ward" ? bookedBy.unitId : undefined,
  );
  const canCancel =
    activeTransport &&
    transport.collectedAt === undefined &&
    transport.arrivedAt === undefined &&
    !movement.closure &&
    !notItsBooking;
  const releaseGate = gate("RELEASE_PULL", movement.id);
  const cancelGate = gate("CANCEL_TRANSPORT", movement.id);
  if (!releasable && !canCancel) return null;

  const toggle = (which: Which, allowed: boolean) => () => {
    if (allowed) setOpen((current) => (current === which ? null : which));
  };
  const reasons =
    open === "release"
      ? RELEASE_PULL_REASONS.map((reason) => ({ id: reason, label: changeReasonLabels[reason] }))
      : CANCEL_TRANSPORT_REASONS.map((reason) => ({ id: reason, label: changeReasonLabels[reason] }));

  const choose = (reasonId: string) => {
    const which = open;
    setOpen(null);
    if (which === "release") {
      run(
        {
          type: "RELEASE_PULL",
          role: routeRole,
          now,
          movementId: movement.id,
          reason: reasonId as (typeof RELEASE_PULL_REASONS)[number],
          ...acting,
        },
        {
          success: "Pulled bed released",
          who: patientName,
          undo: (at) => ({ type: "UNDO_RELEASE_STEP", role: routeRole, now: at, movementId: movement.id, ...acting }),
          undone: "Undone: The bed is pulled again",
        },
      );
    } else if (which === "cancel") {
      run(
        {
          type: "CANCEL_TRANSPORT",
          role: routeRole,
          now,
          movementId: movement.id,
          reason: reasonId as (typeof CANCEL_TRANSPORT_REASONS)[number],
          ...bookingWard,
        },
        {
          success: "Transport cancelled",
          who: patientName,
          undo: (at) => ({
            type: "UNDO_RELEASE_STEP",
            role: routeRole,
            now: at,
            movementId: movement.id,
            ...bookingWard,
          }),
          undone: "Undone: The transport is booked again",
        },
      );
    }
  };

  return (
    <div className={styles.extend} data-testid={`release-cancel-${movement.id}`}>
      {canRelease ? (
        <>
          <button
            type="button"
            className={buttonClass({ variant: "sec", size: "sm" })}
            data-testid="ward-release-bed-open"
            aria-expanded={open === "release"}
            aria-controls={open === "release" ? chipsId : undefined}
            {...releaseGate.buttonProps}
            onClick={toggle("release", releaseGate.allowed)}
          >
            Release bed
          </button>
          {releaseGate.note}
        </>
      ) : releasable ? (
        <Button
          variant="sec"
          size="sm"
          data-testid="ward-release-bed-open"
          disabledReason="Cancel the active transport booking first"
        >
          Release bed
        </Button>
      ) : null}
      {canCancel ? (
        <>
          <button
            type="button"
            className={buttonClass({ variant: "sec", size: "sm" })}
            data-testid="ward-cancel-transport-open"
            aria-expanded={open === "cancel"}
            aria-controls={open === "cancel" ? chipsId : undefined}
            {...cancelGate.buttonProps}
            onClick={toggle("cancel", cancelGate.allowed)}
          >
            Cancel transport
          </button>
          {cancelGate.note}
        </>
      ) : null}
      {open !== null && identityLine ? (
        <p id={whoId} className={styles.note} data-testid="ward-release-cancel-who">
          For {identityLine}
        </p>
      ) : null}
      {open !== null ? (
        <div
          id={chipsId}
          aria-describedby={identityLine ? whoId : undefined}
          className={styles.chips}
          role="group"
          aria-label={open === "release" ? "Why the bed is released" : "Why the transport is cancelled"}
          data-testid="ward-release-cancel-reasons"
        >
          {reasons.map((reason) => (
            <button
              key={reason.id}
              type="button"
              className={buttonClass({ variant: "tint", size: "sm" })}
              onClick={() => choose(reason.id)}
            >
              {reason.label}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
