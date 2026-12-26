"use client";

import { useMemo } from "react";

import { capacityBreakdown } from "@/components/ward-management/ward-bed-availability";
import { bedStates, networkNamedHolds } from "@/components/ward-management/ward-bed-states";
import type { DueSoonThresholds } from "@/components/ward-management/ward-clock";
import { unitCapacity } from "@/components/ward-management/ward-derivations";
import type { LeaveBed, Unit } from "@/components/ward-management/ward-model";
import { wardOccupancy } from "@/components/ward-management/ward-occupancy";
import {
  admittedLegalExpiryPassed,
  admittedLegalUpcoming,
  communityOrderEndStandings,
} from "@/components/ward-management/ward-legal-admitted";
import { onOrderLeaveReturnPassed, voluntaryLeaveReturnPassed } from "@/components/ward-management/ward-absence-tasks";
import { strandedFlags } from "@/components/ward-management/ward-stranded";
import { LEAVE_BED_OPEN_WARNING_MINUTES } from "@/components/ward-management/ward-operational-defaults";

import { wardBedRoster, wardLiveFormAlerts } from "./ward-screen-derivations";

type RosterInputs = Parameters<typeof wardBedRoster>[0];

/**
 * The ward screen's heavy derivations (bed states, occupancy, capacity, the bed roster and live
 * form alerts), each memoised on its own inputs. The screen is
 * skipped by the React Compiler, so without this every keystroke in its Find box or a sheet opening
 * re-derived all of them. Pure: the same inputs give the same figures as calling each directly.
 * `null` while the ward is not found, so the hook runs before the screen's not-found return.
 */
export function useWardScreenFigures(
  inputs: Omit<RosterInputs, "unit" | "states"> & {
    unit: Unit | undefined;
    leaveBeds: LeaveBed[];
    thresholds: DueSoonThresholds;
  },
) {
  const { unit, admissions, bedReleases, leaveBeds, now, unitLeaveBeds, accepted, movements } = inputs;
  const { resolvePatientIdentity, thresholds, criteriaLedOn, patients, plannedAdmissions, dayZero } = inputs;
  const { wardReferralInbox } = inputs;
  const steady = useMemo(() => {
    if (!unit) return undefined;
    // A16-25 (3.4): the ward's named holds, as its board counts them, so Ready matches Capacity.
    // A9-13 (Audit 9): a bed pulled on the board for an accepted referral now lowers the hero too.
    const states = bedStates(
      unit,
      admissions,
      bedReleases,
      leaveBeds,
      networkNamedHolds(movements, wardReferralInbox?.(unit.id) ?? []),
    );
    return {
      // P-510, R2-4-2: `available` is the shared Ready, never the raw offered count, so a bed named
      // for someone or still being made ready is not Ready in Decisions or Confirm numbers either.
      capacity: {
        ...unitCapacity(unit, bedReleases),
        available: states.ready,
        beingMadeReady: states.beingMadeReady,
      },
      states,
      occupancy: wardOccupancy([unit], admissions, bedReleases),
    };
  }, [unit, admissions, bedReleases, leaveBeds, movements, wardReferralInbox]);
  const breakdown = useMemo(
    () => unit && capacityBreakdown(unit, bedReleases, leaveBeds, now),
    [unit, bedReleases, leaveBeds, now],
  );
  const overdueLeaveBeds = useMemo(
    () => unitLeaveBeds.filter((leaveBed) => now - leaveBed.confirmedAt >= LEAVE_BED_OPEN_WARNING_MINUTES),
    [unitLeaveBeds, now],
  );
  const liveFormAlerts = useMemo(
    () =>
      unit &&
      wardLiveFormAlerts({
        resolvePatientIdentity,
        accepted,
        now,
        thresholds,
        overdueLeaveBeds,
        unit,
        dayZero,
        // Audit M1, D-210 (Josh, 14 Nov 2026) ruling 2: this ward's admitted people on a form.
        admittedLegalPassed: admittedLegalExpiryPassed(movements, admissions, now).filter(
          (movement) => movement.acceptedUnitId === unit.id,
        ),
        // D-332 items 1 and 6: the same bands before the typed end, and no end time recorded.
        admittedLegalUpcoming: admittedLegalUpcoming(movements, admissions, now, thresholds).filter(
          ({ movement }) => movement.acceptedUnitId === unit.id,
        ),
        // D-332 item 12: this ward's voluntary people whose typed leave return time has passed.
        voluntaryReturnPassed: voluntaryLeaveReturnPassed(
          { leaveBeds: unitLeaveBeds, admissions, movements, patients, plannedAdmissions },
          now,
        ),
        // Item 3 (30 Nov 2026): this ward's people on an order past their typed return time, act now.
        onOrderReturnPassed: onOrderLeaveReturnPassed(
          { leaveBeds: unitLeaveBeds, admissions, movements, patients, plannedAdmissions },
          now,
        ),
        // D-332 item 13: this ward's people whose CTO's typed end is near or has passed.
        communityOrderEnds: communityOrderEndStandings(
          admissions.filter((admission) => admission.unitId === unit.id),
          patients ?? [],
          now,
          thresholds,
        ),
        // R-HOME-11: this ward's stays at the long-stay line with no discharge plan recorded.
        longStayNoPlanCount: strandedFlags(
          admissions.filter((admission) => admission.unitId === unit.id),
          now,
        ).filter((flag) => flag.reasons.includes("no-expected-date")).length,
      }).liveFormAlerts,
    [
      resolvePatientIdentity,
      accepted,
      now,
      thresholds,
      overdueLeaveBeds,
      unit,
      dayZero,
      movements,
      admissions,
      unitLeaveBeds,
      patients,
      plannedAdmissions,
    ],
  );
  const states = steady?.states;
  const roster = useMemo(
    () =>
      unit &&
      states &&
      wardBedRoster({
        unit,
        unitLeaveBeds,
        admissions,
        bedReleases,
        states,
        accepted,
        movements,
        resolvePatientIdentity,
        now,
        thresholds,
        criteriaLedOn,
        patients,
        plannedAdmissions,
        dayZero,
        wardReferralInbox,
      }),
    [
      unit,
      unitLeaveBeds,
      admissions,
      bedReleases,
      states,
      accepted,
      movements,
      resolvePatientIdentity,
      now,
      thresholds,
      criteriaLedOn,
      patients,
      plannedAdmissions,
      dayZero,
      wardReferralInbox,
    ],
  );
  if (!steady || !breakdown || !liveFormAlerts || !roster) return null;
  return { ...steady, breakdown, liveFormAlerts, roster };
}
