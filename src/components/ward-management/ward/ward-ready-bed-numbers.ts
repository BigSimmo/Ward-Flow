import type { Admission, BedRelease } from "@/components/ward-management/ward-admissions";
import { lockedBedsFree } from "@/components/ward-management/ward-bed-designation";
import { bedStates, networkNamedHolds } from "@/components/ward-management/ward-bed-states";
import type { LeaveBed, Movement, Referral, Unit } from "@/components/ward-management/ward-model";
import { activeClosedBeds } from "@/components/ward-management/ward-ready-beds";
import { WARD_LOCKED_BED_SPLITS } from "@/components/ward-management/ward-sites";

import { layoutBedNumbers, wardStaySeats, type BedLayoutItem } from "./ward-bed-layout";

/**
 * The bed numbers the ward board shows as Ready, laid out as `wardBedRoster` lays them out, without
 * the names and clinical facts. Close a bed offers only these and the reducer refuses the others: a
 * bed the board already shows as Closed (closed by count) has no mark, so closing it by number took a
 * different, ready bed away.
 */
export function readyBedNumbers(
  unit: Unit,
  admissions: readonly Admission[],
  bedReleases: BedRelease[],
  leaveBeds: readonly LeaveBed[],
  movements: readonly Movement[],
  referrals: readonly Referral[],
): Set<number> {
  const states = bedStates(unit, admissions, bedReleases, leaveBeds, networkNamedHolds(movements, referrals));
  const lockedBeds = unit.lockedBeds ?? WARD_LOCKED_BED_SPLITS[unit.id] ?? 0;
  const isMixed = lockedBeds > 0 && unit.beds - lockedBeds > 0;
  const onLeave = leaveBeds.filter((bed) => bed.unitId === unit.id);
  const onLeaveIds = new Set(onLeave.map((bed) => bed.admissionId));
  const here = admissions.filter((admission) => admission.unitId === unit.id);
  const occupants = here.filter((admission) => admission.state === "occupied" && !onLeaveIds.has(admission.id));
  const pulled = here.filter((admission) => admission.state === "pulled");

  const freeSlots = states.ready + states.beingMadeReady;
  const lockedReady = isMixed ? Math.min(lockedBedsFree(unit), freeSlots) : 0;
  let occupant = 0;
  const items: BedLayoutItem[] = Array.from({ length: unit.beds }, (_, i) => {
    if (i < freeSlots) {
      return { free: true, ...(isMixed ? { kind: i < lockedReady ? ("locked" as const) : ("open" as const) } : {}) };
    }
    const leaveAt = i - freeSlots;
    const pulledAt = leaveAt - onLeave.length;
    if (leaveAt < onLeave.length) return { free: false, stayAdmissionId: onLeave[leaveAt]!.admissionId };
    if (pulledAt < states.pulled) return { free: false, stayAdmissionId: pulled[pulledAt]?.id };
    if (i >= unit.beds - states.closed) return { free: false, closed: true };
    return { free: false, stayAdmissionId: occupants[occupant++]?.id };
  });

  const held = [
    ...movements
      .filter((movement) => movement.closure === undefined && movement.acceptedUnitId === unit.id)
      .map((movement) => movement.heldBedNumber),
    ...referrals.flatMap((referral) =>
      referral.destinations.map((arm) =>
        arm.state === "accepted" &&
        arm.destination.kind === "psychiatric_ward" &&
        (arm.acceptedUnitId ?? arm.destination.unitId) === unit.id
          ? arm.heldBedNumber
          : undefined,
      ),
    ),
  ].filter((bed) => bed !== undefined);
  const recorded = new Map(here.map((admission) => [admission.id, admission.bedNumber]));
  const seats = wardStaySeats(unit, admissions);
  const numbers = layoutBedNumbers(
    items,
    (id) => recorded.get(id),
    held,
    (id) => seats.get(id),
    activeClosedBeds(unit).map((mark) => mark.bedNumber),
    isMixed ? lockedBeds : 0,
  );
  // A bed held for somebody reads as held, not Ready, whichever tile the layout gave it.
  return new Set(numbers.filter((bed, index) => items[index]!.free && !held.includes(bed)));
}
