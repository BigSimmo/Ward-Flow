// Clinical sitting 26 Dec 2026, Q7: "Needs watching" names the same bed as the ward's own bed board,
// from the whole network's records or one ward's. Synthetic data only.
import { describe, expect, it } from "vitest";

import { needsWatching } from "@/components/ward-management/handover/needs-watching";
import { DEFAULT_DUE_SOON_THRESHOLDS } from "@/components/ward-management/ward-clock";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import { wardStaySeats } from "@/components/ward-management/ward/ward-bed-layout";

describe("the bed beside a person who needs watching", () => {
  it("is the bed board's own", () => {
    const seed = seedWardFlowState();
    const rowsFor = (stays: typeof seed.admissions) =>
      needsWatching({ ...seed, stays, rows: [], now: NOW_ANCHOR, thresholds: DEFAULT_DUE_SOON_THRESHOLDS });
    const away = seed.admissions.filter(
      (stay) => stay.state === "occupied" && typeof stay.awayAtEmergencyDepartmentSince === "number",
    );
    expect(away.length).toBeGreaterThan(0);
    for (const stay of away) {
      const unit = seed.units.find((candidate) => candidate.id === stay.unitId)!;
      const bed = stay.bedNumber ?? wardStaySeats(unit, seed.admissions).get(stay.id);
      const words = `Bed ${String(bed).padStart(2, "0")}`;
      const ownWard = seed.admissions.filter((candidate) => candidate.unitId === stay.unitId);
      for (const rows of [rowsFor(seed.admissions), rowsFor(ownWard)])
        expect(rows.find((row) => row.key.includes(stay.id) || row.personId === stay.patientId)?.place).toContain(
          words,
        );
    }
  });
});
