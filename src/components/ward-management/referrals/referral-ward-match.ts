/** The capacity facts the Wards step matches and counts. */
type WardRecord = {
  unitId: string;
  name: string;
  cohort: string;
  security: string;
  healthService?: string;
  readyBeds: number;
  pulledBeds: number;
  pendingPreparation?: number;
};

/** The wards the referral form lists for a cohort and a chosen bed security, with its figures. */
export function referralWardMatch<T extends WardRecord>(
  records: readonly T[],
  { cohort, security, sendingUnitId }: { cohort: string; security: string; sendingUnitId?: string },
) {
  // A ward never refers to itself (Qodo's review), so the sending ward is not offered.
  const cohortRecords = records.filter((r) => r.cohort === cohort && r.unitId !== sendingUnitId);
  const matching = cohortRecords.filter((r) => r.security === security);
  // FE-05 (Josh: "list locked wards marked Locked"): with "Open" chosen, locked wards follow the open
  // ones and say so, as on the patient page (D-228). They stay out of the figures above the list.
  const locked = security === "Open" ? cohortRecords.filter((r) => r.security === "Secure") : [];
  // Audit 1 (decision 6), Josh 20 Oct: a fixed, neutral order (health service, then ward name),
  // never catchment first or most ready beds. Every matching ward stays listed.
  const inOrder = (wards: readonly T[]) =>
    [...wards].sort(
      (a, b) => (a.healthService ?? "~").localeCompare(b.healthService ?? "~") || a.name.localeCompare(b.name),
    );
  return {
    readyBedsCount: matching.reduce((sum, r) => sum + r.readyBeds, 0),
    pulledBedsCount: matching.reduce((sum, r) => sum + r.pulledBeds, 0),
    // D-179 item 8 (13 Nov 2026): `readyBedsCount` leaves these out; they are counted on their own.
    pendingPreparationCount: matching.reduce((sum, r) => sum + (r.pendingPreparation ?? 0), 0),
    sortedUnits: [...inOrder(matching), ...inOrder(locked)],
    lockedUnitIds: new Set(locked.map((r) => r.unitId)),
  };
}
