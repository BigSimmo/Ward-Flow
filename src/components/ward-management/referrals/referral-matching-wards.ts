import type { Cohort } from "../ward-model";
import { byNetworkOrder } from "../ward-sites";
import type { WardCapacityRecord } from "./ward-referral-drawer-model";

/** The wards New referral offers: the person's cohort and bed security, less the sending ward. */
export function matchingWards(
  records: readonly WardCapacityRecord[],
  cohort: Cohort | "",
  security: string,
  sendingUnitId: string | undefined,
) {
  const wards = records.filter(
    (record) => record.cohort === cohort && record.security === security && record.unitId !== sendingUnitId,
  );
  const sum = (count: (record: WardCapacityRecord) => number) =>
    wards.reduce((total, record) => total + count(record), 0);
  return {
    readyBedsCount: sum((record) => record.readyBeds),
    pulledBedsCount: sum((record) => record.pulledBeds),
    // D-179 item 8 (13 Nov 2026): `readyBedsCount` leaves these out; they are counted on their own.
    pendingPreparationCount: sum((record) => record.pendingPreparation ?? 0),
    // REG-131 (Josh, 26 Dec 2026): the network's fixed order, as the Decide sheet, never catchment
    // first or most ready beds (Audit 1 decision 6). Every matching ward stays listed.
    sortedUnits: wards.sort((a, b) => byNetworkOrder({ id: a.unitId }, { id: b.unitId })),
  };
}
