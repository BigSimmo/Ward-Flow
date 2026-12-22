import { describe, expect, it } from "vitest";

import { seedWardFlowState } from "../src/components/ward-management/ward-flow-reducer";
import { wardPlaceLookup } from "../src/components/ward-management/ward-access-places";
import { scopeWorkspace } from "../src/components/ward-management/ward-access-scope";
import { allEmergencyDepartments, NOW_ANCHOR } from "../src/components/ward-management/ward-sites";
import type { Movement, Referral } from "../src/components/ward-management/ward-model";
import type { WardAccess } from "../src/components/ward-management/ward-role-access";

/**
 * Review 20 Dec 2026: a site bed manager is handed only people whose place, or a referral line, is
 * at its own site. Another site's people stay bed counts only (`capacity-other-sites.tsx`). An
 * incoming referral to one of its own wards keeps the person (D-80: read-only Referrals for its
 * site) but only its own line (FD-23). Synthetic records only.
 */
const seed = seedWardFlowState();
const places = wardPlaceLookup(seed.units);
const RPH_DESK: WardAccess = { role: "bed_manager", scope: { kind: "site", siteCode: "RPH" } };
const JHC_ED = allEmergencyDepartments().find((ed) => ed.siteCode === "JHC")!;
const RPH_ED = allEmergencyDepartments().find((ed) => ed.siteCode === "RPH")!;

function cloneMovement(id: `WF-${string}`, patientId: `PT-${string}`, changes: Partial<Movement>): Movement {
  const base = seed.movements.find((movement) => movement.id === "WF-010")!;
  return { ...structuredClone(base), id, patientId, ...changes };
}

function cloneReferral(id: string, patientId: `PT-${string}`, unitIds: readonly string[]): Referral {
  const base = seed.referrals.find((referral) => referral.id === "RF-EX-001")!;
  const line = base.destinations[0];
  return {
    ...structuredClone(base),
    id,
    patientId,
    originSiteCode: "FSH",
    destinations: unitIds.map((unitId) => ({
      ...structuredClone(line),
      destination: { ...structuredClone(line.destination), unitId } as typeof line.destination,
      state: "queued" as const,
      decidedAt: undefined,
      declineReason: undefined,
      decidedBy: undefined,
    })),
  };
}

function patient(id: `PT-${string}`) {
  return { ...structuredClone(seed.patients[0]), id, umrn: `${id}-UMRN` };
}

function scopeFor(movements: Movement[], referrals: Referral[], patientIds: `PT-${string}`[]) {
  return scopeWorkspace(
    {
      ...seed,
      edDepartments: allEmergencyDepartments(),
      movements: [...seed.movements, ...movements],
      referrals: [...seed.referrals, ...referrals],
      patients: [...seed.patients, ...patientIds.map(patient)],
    },
    RPH_DESK,
    { now: NOW_ANCHOR, places },
  );
}

describe("site bed manager hands over only its own site's people", () => {
  it("withholds another site's patient whose journey and referral never touch its site", () => {
    const elsewhere = cloneMovement("WF-T-OTHER", "PT-T-OTHER", {
      originEdId: JHC_ED.id,
      referredUnitIds: ["scgh-adult-open", "fsh-adult-secure"],
    });
    const referral = cloneReferral("RF-T-OTHER", "PT-T-REF", ["scgh-adult-open", "fsh-adult-secure"]);
    const scoped = scopeFor([elsewhere], [referral], ["PT-T-OTHER", "PT-T-REF"]);

    expect(scoped.movements.map((movement) => movement.id)).not.toContain("WF-T-OTHER");
    expect(scoped.referrals.map((row) => row.id)).not.toContain("RF-T-OTHER");
    expect(scoped.patients.map((row) => row.id)).not.toContain("PT-T-OTHER");
    expect(scoped.patients.map((row) => row.id)).not.toContain("PT-T-REF");
    // Every journey it holds starts in its own ED or names one of its own wards.
    for (const movement of scoped.movements)
      expect(
        places.edSiteCode(movement.originEdId ?? "") === "RPH" ||
          [movement.acceptedUnitId, ...movement.referredUnitIds].some(
            (unitId) => unitId !== undefined && places.unitSiteCode(unitId) === "RPH",
          ),
      ).toBe(true);
  });

  it("keeps its own ED's patient and an incoming referral, trimmed to its own ward's line", () => {
    const own = cloneMovement("WF-T-OWN", "PT-T-OWN", { originEdId: RPH_ED.id, referredUnitIds: ["scgh-adult-open"] });
    const incoming = cloneMovement("WF-T-IN", "PT-T-IN", {
      originEdId: JHC_ED.id,
      referredUnitIds: ["rph-adult-secure", "fsh-adult-secure"],
    });
    const referral = cloneReferral("RF-T-IN", "PT-T-RIN", ["rph-adult-secure", "scgh-adult-open"]);
    const scoped = scopeFor([own, incoming], [referral], ["PT-T-OWN", "PT-T-IN", "PT-T-RIN"]);

    expect(scoped.patients.map((row) => row.id)).toEqual(expect.arrayContaining(["PT-T-OWN", "PT-T-IN", "PT-T-RIN"]));
    // Its own ED's journey keeps the person but not the other site's ward asked (FD-23).
    expect(scoped.movements.find((movement) => movement.id === "WF-T-OWN")?.referredUnitIds).toEqual([]);
    expect(scoped.movements.find((movement) => movement.id === "WF-T-IN")?.referredUnitIds).toEqual([
      "rph-adult-secure",
    ]);
    const kept = scoped.referrals.find((row) => row.id === "RF-T-IN");
    expect(
      kept?.destinations.map((line) => (line.destination.kind === "psychiatric_ward" ? line.destination.unitId : "")),
    ).toEqual(["rph-adult-secure"]);
  });
});
