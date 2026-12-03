import { describe, expect, it, vi } from "vitest";

// The test project preloads reducer slices and registers the real networks. Reload them under the build substitutions.
vi.resetModules();

// What a live shared build bundles in place of the demo/seed data (`next.config.ts`).
for (const name of [
  "ward-movements",
  "ward-patients-seed",
  "ward-admissions-seed",
  "ward-rulings-demo",
  "ward-demo-planned-moves",
  "ward-demo-example-lists",
  "ward-governance-seed",
  "ward-demo-network",
  "community/community-demo-cohort",
  "ward-referral-dossier-seed",
  "patients/patient-record-extras",
  "ward-referral-intake-seed",
  "ward-loop-checks-demo",
  "ward-staff-names-seed",
  "ward-demo-waitlist",
  "community/team-2026/midland-demo",
  "coordinator/since-last-look-seed",
  "ward-demo-stage-times",
  "ward-seed-clock",
])
  vi.doMock(
    `@/components/ward-management/${name}`,
    () => import("@/components/ward-management/live-build/ward-no-demo-data"),
  );

describe("the local world of a live shared build", () => {
  it("starts empty of records, demo overlays and synthetic governance entries, with safe module-load callers", async () => {
    const { seedWardFlowStateAt } = await import("@/components/ward-management/ward-flow-reducer");
    const { governanceAuditEvents } = await import("@/components/ward-management/ward-audit");
    const { DESK_PERSONAS } = await import("@/components/ward-management/shell/ward-desk-personas");
    const { SETTINGS_DEMO_PROFILE } = await import("@/components/ward-management/settings/settings-profile");
    const { resolveCommunityTeamConfig } = await import("@/components/ward-management/community/community-demo-cohort");

    const world = seedWardFlowStateAt(0);
    for (const field of ["movements", "patients", "admissions", "referrals", "bedReleases", "leaveBeds"] as const)
      expect(world[field], field).toEqual([]);
    expect(world.plannedAdmissions).toEqual([]);
    // S6 + H5: no invented seclusion, restraint, incident, closure, intake constraint or closed bed.
    expect(world.units.filter((unit) => unit.restrictivePractice)).toEqual([]);
    expect(world.units.filter((unit) => unit.isClosed)).toEqual([]);
    expect(world.units.filter((unit) => (unit.intakeConstraints ?? []).length > 0)).toEqual([]);
    expect(world.units.filter((unit) => (unit.closedBeds ?? []).length > 0)).toEqual([]);
    expect(world.units.length).toBeGreaterThan(0);
    expect(world.scenario).toBe("standard");
    // H4: no synthetic governance seed entries in live builds.
    expect(governanceAuditEvents(world)).toEqual([]);
    // H5: module-load callers tolerate empty staff/community stubs without throwing.
    expect(DESK_PERSONAS.coordinator.name).toBe("Bed coordinator");
    expect(SETTINGS_DEMO_PROFILE.name).toBe("Bed coordinator");
    expect(SETTINGS_DEMO_PROFILE.email).toBe("");
    expect(resolveCommunityTeamConfig({ id: "midland", name: "Midland CMHT" }).caseload).toBe(0);
  });

  it.each(["emhs-demo", "emhs-surge", "quiet-day", "winter-surge", "ed-crisis"] as const)(
    "loads %s's locations through shared validation without running the demo generator",
    async (scenario) => {
      await import("@/components/ward-management/ward-scenario-networks");
      const { seedWardFlowStateAt } = await import("@/components/ward-management/ward-flow-reducer");
      const { scenarioEmergencyDepartments } = await import("@/components/ward-management/ward-scenarios");
      const { isValidSharedWardFlowState } = await import("@/components/ward-management/ward-shared-state-validation");

      const world = seedWardFlowStateAt(0, scenario);
      expect(world.units.some((unit) => unit.id === "dn-rph-acute")).toBe(true);
      expect(scenarioEmergencyDepartments(scenario).some((ed) => ed.id === "rph-ed")).toBe(true);
      for (const field of ["patients", "admissions", "movements", "referrals", "bedReleases", "leaveBeds"] as const)
        expect(world[field].length, field).toBe(0);
      expect(isValidSharedWardFlowState(world)).toBe(true);
    },
  );
  it.each([
    ["ward", "rph-adult-secure", "syn-quartz-ward-1"],
    ["ED", "rph-ed", "syn-quartz-ed"],
  ] as const)(
    "resolves a cold %s route against the stripped shared networks",
    async (kind, standardId, fictionalId) => {
      vi.resetModules();
      const { knownWardUnit, knownEmergencyDepartment } =
        await import("@/components/ward-management/ward-known-places");
      const knownPlace = kind === "ward" ? knownWardUnit : knownEmergencyDepartment;

      expect(knownPlace(standardId)?.id).toBe(standardId);
      expect(knownPlace(fictionalId)?.id).toBe(fictionalId);
      expect(knownPlace("unknown-synthetic-place")).toBeUndefined();

      const { scenarioNetwork } = await import("@/components/ward-management/ward-scenarios");
      const network = scenarioNetwork("wa-synthetic");
      if (!network) throw new Error("Fictional network is missing");
      expect(network.sites.some((site) => site.code === "SYN-QUARTZ")).toBe(true);
      expect(network.sites.flatMap((site) => site.units).every((unit) => unit.allocatable.value === 0)).toBe(true);
      for (const field of ["patients", "admissions", "movements", "referrals", "bedReleases", "leaveBeds"] as const) {
        expect(network[field], field).toEqual([]);
      }
    },
  );
});
