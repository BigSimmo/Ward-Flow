import { describe, expect, it } from "vitest";
import { seedWardFlowState, wardFlowReducer } from "@/components/ward-management/ward-flow-reducer";
import { WARD_SCENARIOS } from "@/components/ward-management/ward-scenarios";
import type { WardFlowState } from "@/components/ward-management/ward-flow-reducer";

/** MECH-5 (30 Nov 2026 audit): no return home is recorded for a stay whose patient has not arrived. */
describe("MECH-5: repatriation needs an occupied stay", () => {
  const seed: WardFlowState = seedWardFlowState(WARD_SCENARIOS[0]);
  const occupied = seed.admissions.find((admission) => admission.state === "occupied" && admission.leftAt === null);
  const pulled = seed.admissions.find((admission) => admission.state === "pulled");
  const request = (admissionId: string) =>
    ({
      type: "RECORD_REPATRIATION",
      role: "coordinator",
      now: 700,
      admissionId,
      homeHospital: "x",
      receivingWardAgreed: false,
      mode: "x",
      cadNumber: "",
    }) as never;

  it("refuses a stay still waiting for its patient with the arrival reason, before any other check", () => {
    expect(pulled).toBeDefined();
    const next = wardFlowReducer(seed, request(pulled!.id));
    expect(next.rejections.at(-1)?.reason).toContain("until the patient has arrived");
    expect(next.repatriations ?? []).toEqual(seed.repatriations ?? []);
  });

  it("does not use the arrival reason for an occupied stay", () => {
    expect(occupied).toBeDefined();
    const next = wardFlowReducer(seed, request(occupied!.id));
    expect(String(next.rejections.at(-1)?.reason ?? "")).not.toContain("until the patient has arrived");
  });
});
