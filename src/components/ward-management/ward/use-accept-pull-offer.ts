"use client";

import { useEffect, useRef, useState } from "react";

import { networkNamedHolds, readyBedsNow } from "@/components/ward-management/ward-bed-states";
import { useWardFlowSelect } from "@/components/ward-management/ward-flow-provider";
import type { Movement, Unit } from "@/components/ward-management/ward-model";
import { observationIsRecorded } from "@/components/ward-management/ward-observation";

/**
 * Q4 (D-330): the accept dialog offers "Accept and pull bed" only when the pull could go through
 * now: a Ready bed (`readyBedsNow`, the shared Ready), the ward open to admissions, nothing blocking
 * the answer (no answer-blocked or override reason) and the observation level recorded (D-188).
 */
export function acceptCanPullNow({
  unit,
  movement,
  readyNow,
  blockedReason,
  needsOverride,
}: {
  unit: Unit;
  movement: Movement;
  readyNow: number;
  blockedReason: string | null | undefined;
  needsOverride: boolean;
}): boolean {
  if (unit.isClosed || blockedReason || needsOverride) return false;
  if (!observationIsRecorded(movement.observation)) return false;
  return readyNow > 0;
}

/** The accept dialog's two Q4 props for one waiting referral on this ward's Home. */
export function useAcceptPullOffer(
  unit: Unit,
  onAcceptAndPull: ((movementId: string, unitId: string, extendedHold: boolean) => void) | undefined,
) {
  const {
    admissions = [],
    bedReleases,
    movements,
    wardReferralInbox,
  } = useWardFlowSelect("admissions", "bedReleases", "movements", "wardReferralInbox");
  // The shared Ready, with this ward's named holds as its board counts them (A16-25), read through
  // the ward's own referral inbox so the ward never holds every referral (FD-23).
  const readyNow = readyBedsNow(
    unit,
    admissions,
    bedReleases,
    networkNamedHolds(movements, wardReferralInbox?.(unit.id) ?? []),
  );
  return (
    movement: Movement,
    extended: boolean,
    blockedReason: string | undefined,
    needsOverride: boolean,
    close: () => void,
  ) => ({
    canPullNow: acceptCanPullNow({
      unit,
      movement,
      readyNow,
      blockedReason,
      needsOverride,
    }),
    onConfirmAndPull: onAcceptAndPull
      ? () => {
          close();
          onAcceptAndPull(movement.id, unit.id, extended);
        }
      : undefined,
  });
}

/**
 * Q4 (D-330): "Accept and pull bed" pulls once the accept has landed, on a later render, so the pull
 * and its Undo read the accepted movement rather than the one from before the accept. The pull is the
 * existing one: its toast and Undo (D-262), and "Pull the bed not recorded: ..." if refused, which
 * leaves the accept standing.
 */
export function useAcceptThenPull(
  movements: readonly Movement[],
  pull: (movementId: string) => void,
  accept: (movementId: string, unitId: string, extendedHold: boolean, report: (recorded?: boolean) => void) => void,
) {
  const pending = useRef<{ movementId: string; unitId: string } | null>(null);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const want = pending.current;
    if (!want) return;
    const accepted = movements.find((movement) => movement.id === want.movementId);
    if (accepted?.stage !== "accepted_awaiting_bed" || accepted.acceptedUnitId !== want.unitId) return;
    pending.current = null;
    pull(want.movementId);
  }, [tick, movements, pull]);
  return (movementId: string, unitId: string, extendedHold: boolean) =>
    accept(movementId, unitId, extendedHold, (recorded) => {
      if (!recorded) return;
      pending.current = { movementId, unitId };
      setTick((value) => value + 1);
    });
}
