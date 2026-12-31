import { byNetworkOrder } from "../ward-sites";
import type { ReferralAgeBand } from "../ward-model-vocabulary";
import { wardListedFor } from "./referral-ward-arms";

/** The capacity facts the Wards step matches and counts. */
type WardRecord = Parameters<typeof wardListedFor>[0] & {
  unitId: string;
  readyBeds: number;
  pulledBeds: number;
  pendingPreparation?: number;
};

/** The wards the referral form lists for a cohort and a chosen bed security, with its figures. */
export function referralWardMatch<T extends WardRecord>(
  records: readonly T[],
  { ageBand, security, sendingUnitId }: { ageBand: ReferralAgeBand | ""; security: string; sendingUnitId?: string },
) {
  // A ward never refers to itself (Qodo's review), so the sending ward is not offered.
  const listed = (bed: string) => records.filter((r) => wardListedFor(r, ageBand, bed, sendingUnitId));
  const matching = listed(security);
  // FE-05 (Josh: "list locked wards marked Locked"): with "Open" chosen, locked wards follow the open
  // ones and say so, as on the patient page (D-228). They stay out of the figures above the list.
  const locked = security === "Open" ? listed("Secure").filter((r) => !matching.includes(r)) : [];
  // REG-131 (Josh, 26 Dec 2026): the network's fixed order, as the Decide sheet, never catchment
  // first or most ready beds (Audit 1 decision 6). Every matching ward stays listed.
  const inOrder = (wards: readonly T[]) =>
    [...wards].sort((a, b) => byNetworkOrder({ id: a.unitId }, { id: b.unitId }));
  return {
    readyBedsCount: matching.reduce((sum, r) => sum + r.readyBeds, 0),
    pulledBedsCount: matching.reduce((sum, r) => sum + r.pulledBeds, 0),
    // D-179 item 8 (13 Nov 2026): `readyBedsCount` leaves these out; they are counted on their own.
    pendingPreparationCount: matching.reduce((sum, r) => sum + (r.pendingPreparation ?? 0), 0),
    sortedUnits: [...inOrder(matching), ...inOrder(locked)],
    lockedUnitIds: new Set(locked.map((r) => r.unitId)),
  };
}
