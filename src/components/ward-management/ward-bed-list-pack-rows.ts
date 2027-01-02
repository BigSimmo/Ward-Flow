import type { Admission } from "@/components/ward-management/ward-admissions";
import { bedStates, networkNamedHolds } from "@/components/ward-management/ward-bed-states";
import { isOpen } from "@/components/ward-management/ward-derivations";
import type { LeaveBed, Unit } from "@/components/ward-management/ward-model";

import { bedListRow, type BedListRow } from "./ward-bed-list-rows";
import { staysWithoutBed } from "./ward/ward-bed-at-check-in";
import { wardBedRoster } from "./ward/ward-screen-derivations";

// Its own file so only the downtime pack loads it: the ward's printed bed list needs `bedListRow` alone.
// D-569: the pack's risks read the last signed triage first. Only this file, loaded late, carries the triage lists.
export { lastTriageFacts } from "./ward-triage-facts";

type WardBedListInputs = Omit<Parameters<typeof wardBedRoster>[0], "unit" | "unitLeaveBeds" | "states" | "accepted"> & {
  unit: Unit;
  leaveBeds: readonly LeaveBed[];
  /** R2-50-08 (26 Dec 2026): the last triage's or the referral's risks for a stay, in words. */
  risksOf?: (stay: Admission) => string | undefined;
};

/**
 * D-339 item 7: the bed-by-bed rows for one ward, from the same roster the ward's Every bed card
 * and printed bed list read (`wardBedRoster`), with the ward's own lists picked as its screen picks
 * them (`useWardUnitQueues`, `useWardScreenFigures`). For the downtime pack, kept in tab memory only.
 */
export function wardBedListRows(inputs: WardBedListInputs): BedListRow[] {
  const { admissions, now, dayZero } = inputs;
  return wardBedItems(inputs).map((bed) => {
    const stayId = bed.stayAdmissionId ?? bed.admissionId;
    const stay = stayId === undefined ? undefined : admissions.find((admission) => admission.id === stayId);
    const risks = stay && inputs.risksOf?.(stay);
    return { ...bedListRow(bed, now, dayZero), ...(risks ? { risks } : {}) };
  });
}

/** MR-21: the ward's stays that none of those beds shows, for the downtime pack. */
export function wardStaysWithoutBed(inputs: Omit<WardBedListInputs, "risksOf">): Admission[] {
  const beds = wardBedItems(inputs);
  return beds.length === 0 ? [] : staysWithoutBed(inputs.admissions, inputs.unit.id, beds);
}

/** One ward's beds as its own screen lists them, for the rows above and the check-in bed choice (MR-21). */
export function wardBedItems(inputs: Omit<WardBedListInputs, "risksOf">) {
  const { unit, admissions, bedReleases, leaveBeds, movements, wardReferralInbox } = inputs;
  const unitLeaveBeds = leaveBeds.filter((bed) => bed.unitId === unit.id);
  const accepted = movements.filter((movement) => isOpen(movement) && movement.acceptedUnitId === unit.id);
  const states = bedStates(
    unit,
    admissions,
    bedReleases,
    leaveBeds,
    networkNamedHolds(movements, wardReferralInbox?.(unit.id) ?? []),
  );
  return wardBedRoster({ ...inputs, unitLeaveBeds, states, accepted }).bedsList;
}
