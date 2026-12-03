import { bedStates, networkNamedHolds } from "@/components/ward-management/ward-bed-states";
import { isOpen } from "@/components/ward-management/ward-derivations";
import type { LeaveBed, Unit } from "@/components/ward-management/ward-model";

import { bedListRow, type BedListRow } from "./ward-bed-list-rows";
import { wardBedRoster } from "./ward/ward-screen-derivations";

// Its own file so only the downtime pack loads it: the ward's printed bed list needs `bedListRow` alone.
type WardBedListInputs = Omit<Parameters<typeof wardBedRoster>[0], "unit" | "unitLeaveBeds" | "states" | "accepted"> & {
  unit: Unit;
  leaveBeds: readonly LeaveBed[];
};

/**
 * D-339 item 7: the bed-by-bed rows for one ward, from the same roster the ward's Every bed card
 * and printed bed list read (`wardBedRoster`), with the ward's own lists picked as its screen picks
 * them (`useWardUnitQueues`, `useWardScreenFigures`). For the downtime pack, kept in tab memory only.
 */
export function wardBedListRows(inputs: WardBedListInputs): BedListRow[] {
  const { unit, admissions, bedReleases, leaveBeds, movements, wardReferralInbox, now, dayZero } = inputs;
  const unitLeaveBeds = leaveBeds.filter((bed) => bed.unitId === unit.id);
  const accepted = movements.filter((movement) => isOpen(movement) && movement.acceptedUnitId === unit.id);
  const states = bedStates(
    unit,
    admissions,
    bedReleases,
    leaveBeds,
    networkNamedHolds(movements, wardReferralInbox?.(unit.id) ?? []),
  );
  const { bedsList } = wardBedRoster({ ...inputs, unitLeaveBeds, states, accepted });
  return bedsList.map((bed) => bedListRow(bed, now, dayZero));
}
