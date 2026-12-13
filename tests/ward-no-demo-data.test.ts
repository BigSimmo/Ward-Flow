import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, expectTypeOf, it, vi } from "vitest";
import loadNextConfig, { LIVE_BUILD_DEMO_DATA, LIVE_BUILD_MOCKUP_VIEWER } from "../next.config";
import * as standIn from "@/components/ward-management/live-build/ward-no-demo-data";
import * as AdmissionsSeed from "@/components/ward-management/ward-admissions-seed";
import * as CommunityDemoCohort from "@/components/ward-management/community/community-demo-cohort";
import * as DemoExampleLists from "@/components/ward-management/ward-demo-example-lists";
import * as DemoNetwork from "@/components/ward-management/ward-demo-network";
import * as DemoPlannedMoves from "@/components/ward-management/ward-demo-planned-moves";
import * as DemoStageTimes from "@/components/ward-management/ward-demo-stage-times";
import * as DemoWaitlist from "@/components/ward-management/ward-demo-waitlist";
import * as GovernanceSeed from "@/components/ward-management/ward-governance-seed";
import * as LoopChecksDemo from "@/components/ward-management/ward-loop-checks-demo";
import * as MidlandDemo from "@/components/ward-management/community/team-2026/midland-demo";
import * as Movements from "@/components/ward-management/ward-movements";
import * as PatientRecordExtras from "@/components/ward-management/patients/patient-record-extras";
import * as PatientsSeed from "@/components/ward-management/ward-patients-seed";
import * as ReferralDossierSeed from "@/components/ward-management/ward-referral-dossier-seed";
import * as ReferralIntakeSeed from "@/components/ward-management/ward-referral-intake-seed";
import * as RulingsDemo from "@/components/ward-management/ward-rulings-demo";
import * as SeedClock from "@/components/ward-management/ward-seed-clock";
import * as SinceLastLookSeed from "@/components/ward-management/coordinator/since-last-look-seed";
import * as StaffNamesSeed from "@/components/ward-management/ward-staff-names-seed";
import { governanceAuditEntry, governanceAuditEvents } from "@/components/ward-management/ward-audit";
import { seedWardFlowState, wardFlowReducer } from "@/components/ward-management/ward-flow-reducer";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

const DEMO_MODULES = [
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
] as const;

const root = path.resolve(__dirname, "../src");
const wardRoot = path.join(root, "components/ward-management");
const standInFile = path.join(wardRoot, "live-build/ward-no-demo-data.ts");

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) return sourceFiles(full);
    return /\.(ts|tsx)$/.test(name) ? [full] : [];
  });
}

function resolveSpecifier(fromFile: string, specifier: string): string | null {
  if (specifier.startsWith("@/")) return path.join(root, `${specifier.slice(2)}.ts`);
  if (specifier.startsWith(".")) return path.resolve(path.dirname(fromFile), `${specifier}.ts`);
  return null;
}

/** Every value import the app (outside the demo modules themselves and the stand-in) makes from a demo module. */
function importedNames() {
  const found: {
    file: string;
    specifier: string;
    resolvedPosix: string;
    resolvedWindows: string;
    names: string[];
    namespaceAlias?: string;
  }[] = [];
  const demoFiles = new Set(DEMO_MODULES.map((name) => path.normalize(path.join(wardRoot, `${name}.ts`))));
  for (const file of sourceFiles(root)) {
    const normalized = path.normalize(file);
    if (demoFiles.has(normalized) || normalized === path.normalize(standInFile)) continue;
    const text = readFileSync(file, "utf8");
    for (const match of text.matchAll(/import\s+(type\s+)?(\*\s+as\s+(\w+)|\{([^}]*)\})\s+from\s+"([^"]+)"/g)) {
      if (match[1]) continue;
      const specifier = match[5];
      const resolved = resolveSpecifier(file, specifier);
      if (!resolved || !demoFiles.has(path.normalize(resolved))) continue;
      const resolvedPosix = resolved.split(path.sep).join("/");
      const resolvedWindows = resolved.split(path.sep).join("\\");
      if (match[3]) {
        const alias = match[3];
        const accessed = [...new Set([...text.matchAll(new RegExp(`\\b${alias}\\.(\\w+)`, "g"))].map((m) => m[1]))];
        found.push({
          file: path.relative(root, file),
          specifier,
          resolvedPosix,
          resolvedWindows,
          names: accessed,
          namespaceAlias: alias,
        });
        continue;
      }
      const names = match[4]
        .split(",")
        .map((part) => part.trim())
        .filter((part) => part && !part.startsWith("type "))
        .map((part) => part.split(/\s+as\s+/)[0]);
      if (names.length === 0) continue;
      found.push({ file: path.relative(root, file), specifier, resolvedPosix, resolvedWindows, names });
    }
  }
  return found;
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("a live shared build carries no demo records", () => {
  it("replaces every demo module the app imports (via @/ or relative path), and the stand-in has every imported name", () => {
    const imports = importedNames();
    expect(imports.length).toBeGreaterThan(0);
    for (const { file, specifier, resolvedPosix, resolvedWindows, names } of imports) {
      if (specifier.startsWith("@/")) {
        expect(LIVE_BUILD_DEMO_DATA.test(specifier), `${file} alias ${specifier}`).toBe(true);
      }
      expect(LIVE_BUILD_DEMO_DATA.test(resolvedPosix), `${file} posix ${resolvedPosix}`).toBe(true);
      expect(LIVE_BUILD_DEMO_DATA.test(resolvedWindows), `${file} win ${resolvedWindows}`).toBe(true);
      for (const name of names) expect(standIn, `${file} imports ${name} from ${specifier}`).toHaveProperty(name);
    }
    expect(standIn.WARD_ADMISSIONS_ANCHOR).toBe(AdmissionsSeed.WARD_ADMISSIONS_ANCHOR);
    expect(standIn.NEWEST_SEED_MINUTES_BEFORE).toBe(GovernanceSeed.NEWEST_SEED_MINUTES_BEFORE);
  });

  it("gives every stand-in the same or compatible type as the demo export it replaces", () => {
    expectTypeOf(standIn.wardMovements).toEqualTypeOf(Movements.wardMovements);
    expectTypeOf(standIn.generatedMovementPatients).toEqualTypeOf(Movements.generatedMovementPatients);
    expectTypeOf(standIn.bedReleases).toEqualTypeOf(Movements.bedReleases);
    expectTypeOf(standIn.leaveBeds).toEqualTypeOf(Movements.leaveBeds);
    expectTypeOf(standIn.referrals).toEqualTypeOf(Movements.referrals);
    expectTypeOf(standIn.WARD_ADMISSIONS_ANCHOR).toEqualTypeOf(AdmissionsSeed.WARD_ADMISSIONS_ANCHOR);
    expectTypeOf(standIn.wardAdmissions).toEqualTypeOf(AdmissionsSeed.wardAdmissions);
    expectTypeOf(standIn.wardPlannedAdmissions).toEqualTypeOf(AdmissionsSeed.wardPlannedAdmissions);
    expectTypeOf(standIn.generatedOccupantPatients).toEqualTypeOf(AdmissionsSeed.generatedOccupantPatients);
    expectTypeOf(standIn.combineWardPatients).toEqualTypeOf(PatientsSeed.combineWardPatients);
    expectTypeOf(standIn.applyRulingsDemoOverlay).toEqualTypeOf(RulingsDemo.applyRulingsDemoOverlay);
    expectTypeOf(standIn.rulingsDemoOverlay).toEqualTypeOf(RulingsDemo.rulingsDemoOverlay);
    expectTypeOf(standIn.withDemoPlannedMoveTimes).toEqualTypeOf(DemoPlannedMoves.withDemoPlannedMoveTimes);
    expectTypeOf(standIn.applyExampleListsOverlay).toEqualTypeOf(DemoExampleLists.applyExampleListsOverlay);
    expectTypeOf(standIn.withSeededStaffRequest).toEqualTypeOf(DemoExampleLists.withSeededStaffRequest);
    // [H4] Governance seed
    expectTypeOf(standIn.NEWEST_SEED_MINUTES_BEFORE).toEqualTypeOf(GovernanceSeed.NEWEST_SEED_MINUTES_BEFORE);
    expectTypeOf(standIn.governanceSeedEnabled).toEqualTypeOf(GovernanceSeed.governanceSeedEnabled);
    expectTypeOf(standIn.syntheticGovernanceAuditEvents).toEqualTypeOf(GovernanceSeed.syntheticGovernanceAuditEvents);
    expectTypeOf(standIn.seededGovernanceAuditEntry).toEqualTypeOf(GovernanceSeed.seededGovernanceAuditEntry);
    expectTypeOf(standIn.withSeededReviewIds).toEqualTypeOf(GovernanceSeed.withSeededReviewIds);
    // [H5] Newly stripped demo/seed modules
    expectTypeOf(standIn.demoNetwork).toEqualTypeOf(DemoNetwork.demoNetwork);
    expectTypeOf(standIn.DEMO_COMMUNITY_REFERRALS).toEqualTypeOf(CommunityDemoCohort.DEMO_COMMUNITY_REFERRALS);
    expectTypeOf(standIn.DEMO_COMMUNITY_INPATIENTS).toEqualTypeOf(CommunityDemoCohort.DEMO_COMMUNITY_INPATIENTS);
    expectTypeOf(standIn.DEMO_COMMUNITY_EGRESS).toEqualTypeOf(CommunityDemoCohort.DEMO_COMMUNITY_EGRESS);
    expectTypeOf(standIn.DEMO_COMMUNITY_UMRNS).toEqualTypeOf(CommunityDemoCohort.DEMO_COMMUNITY_UMRNS);
    expectTypeOf(standIn.DEMO_COMMUNITY_CASELOAD).toEqualTypeOf(CommunityDemoCohort.DEMO_COMMUNITY_CASELOAD);
    expectTypeOf(standIn.DEMO_COMMUNITY_STAFF).toEqualTypeOf(CommunityDemoCohort.DEMO_COMMUNITY_STAFF);
    expectTypeOf(standIn.demoEgressAt).toEqualTypeOf(CommunityDemoCohort.demoEgressAt);
    expectTypeOf(standIn.demoCaseloadAt).toEqualTypeOf(CommunityDemoCohort.demoCaseloadAt);
    expectTypeOf(standIn.resolveCommunityTeamConfig).toEqualTypeOf(CommunityDemoCohort.resolveCommunityTeamConfig);
    expectTypeOf(standIn.seededReferralDossier).toEqualTypeOf(ReferralDossierSeed.seededReferralDossier);
    expectTypeOf(standIn.recordExtrasFor).toEqualTypeOf(PatientRecordExtras.recordExtrasFor);
    expectTypeOf(standIn.hasCommunityEngagement).toEqualTypeOf(PatientRecordExtras.hasCommunityEngagement);
    expectTypeOf(standIn.seededReferralMedicalTarget).toEqualTypeOf(ReferralIntakeSeed.seededReferralMedicalTarget);
    expectTypeOf(standIn.completeSyntheticReferralIntake).toEqualTypeOf(
      ReferralIntakeSeed.completeSyntheticReferralIntake,
    );
    expectTypeOf(standIn.completeSyntheticReferralIntakes).toEqualTypeOf(
      ReferralIntakeSeed.completeSyntheticReferralIntakes,
    );
    expectTypeOf(standIn.syntheticMovementReferralDossier).toEqualTypeOf(
      ReferralIntakeSeed.syntheticMovementReferralDossier,
    );
    expectTypeOf(standIn.applyLoopChecksDemoOverlay).toEqualTypeOf(LoopChecksDemo.applyLoopChecksDemoOverlay);
    expectTypeOf(standIn.applyWaitlistDemoOverlay).toEqualTypeOf(DemoWaitlist.applyWaitlistDemoOverlay);
    expectTypeOf(standIn.withDischargeMoveDemo).toEqualTypeOf(SinceLastLookSeed.withDischargeMoveDemo);
    expectTypeOf(standIn.withDemoStageTimes).toEqualTypeOf(DemoStageTimes.withDemoStageTimes);
    expectTypeOf(standIn.withSeedCalendarDays).toEqualTypeOf(SeedClock.withSeedCalendarDays);
    expectTypeOf(standIn.withSeedClockFaceRecords).toEqualTypeOf(SeedClock.withSeedClockFaceRecords);
    expectTypeOf(standIn.SIGNED_IN_COORDINATOR_NAME).toEqualTypeOf(StaffNamesSeed.SIGNED_IN_COORDINATOR_NAME);
    expectTypeOf(standIn.staffEmail).toEqualTypeOf(StaffNamesSeed.staffEmail);
    expectTypeOf(standIn.staffName).toEqualTypeOf(MidlandDemo.staffName);
    expectTypeOf(standIn.MIDLAND_DEMO_TEAM).toEqualTypeOf(MidlandDemo.MIDLAND_DEMO_TEAM);
    expectTypeOf(standIn.MIDLAND_SAMPLE_PEOPLE).toEqualTypeOf(MidlandDemo.MIDLAND_SAMPLE_PEOPLE);
    expect(Object.keys(standIn.MIDLAND_SAMPLE_PEOPLE).sort()).toEqual(
      Object.keys(MidlandDemo.MIDLAND_SAMPLE_PEOPLE).sort(),
    );
    expect(Object.keys(standIn.DEMO_FIGURES).sort()).toEqual(Object.keys(MidlandDemo.DEMO_FIGURES).sort());
  });

  it.each(["demo", "surge", "quiet", "winter", "ed-crisis"] as const)(
    "keeps the %s network's places without including its fixture records",
    (variant) => {
      const live = standIn.demoNetwork(variant);
      const demo = DemoNetwork.demoNetwork(variant);
      const places = ({ sites }: typeof demo) =>
        sites.map((site) => ({
          code: site.code,
          ed: site.emergencyDepartment?.id,
          units: site.units.map(({ id, name, cohort, beds, lockedBeds }) => ({ id, name, cohort, beds, lockedBeds })),
        }));
      expect(live.sites.some((site) => site.units.length > 0)).toBe(true);
      expect(live.sites.some((site) => site.emergencyDepartment)).toBe(true);
      expect(places(live)).toEqual(places(demo));
      for (const field of ["patients", "admissions", "movements", "referrals", "bedReleases", "leaveBeds"] as const)
        expect(live[field].length, field).toBe(0);
    },
  );

  it("swaps the modules in only when the build is a live shared one", async () => {
    const config = await loadNextConfig();
    class NormalModuleReplacementPlugin {
      constructor(
        public pattern: RegExp,
        public replacement: string,
      ) {}
    }
    const plugins = (live: boolean) => {
      vi.stubEnv("NEXT_PUBLIC_WARD_SHARED_ENABLED", live ? "true" : "false");
      try {
        const result = config.webpack!({ output: {}, plugins: [] }, {
          dev: true,
          webpack: { NormalModuleReplacementPlugin },
        } as never) as { plugins: NormalModuleReplacementPlugin[] };
        return result.plugins;
      } finally {
        vi.unstubAllEnvs();
      }
    };
    expect(plugins(false)).toEqual([]);
    const [replacement, viewer] = plugins(true);
    // D-440 (SEC-1): the mock-up viewer, whose notes name sample people, is swapped too.
    expect(viewer.pattern).toBe(LIVE_BUILD_MOCKUP_VIEWER);
    expect(viewer.replacement).toBe(path.join(root, "app/mockups/ward-flow-redesign/_preview/mockup-viewer-live.tsx"));
    expect(replacement.pattern).toBe(LIVE_BUILD_DEMO_DATA);
    expect(replacement.replacement).toBe(path.join(root, "components/ward-management/live-build/ward-no-demo-data.ts"));
    expect(replacement.pattern.test("@/components/ward-management/ward-demo-network")).toBe(true);
    expect(replacement.pattern.test("@/components/ward-management/ward-demo-topology")).toBe(false);
  });

  it("gates synthetic governance seed synchronously in live/shared mode while preserving prototype mode ([H4])", () => {
    const world = seedWardFlowState();
    const seeded = GovernanceSeed.syntheticGovernanceAuditEvents(world);
    expect(seeded.length).toBeGreaterThan(0);
    const seedId = seeded[0]!.id;

    for (const [key, value] of [
      ["NEXT_PUBLIC_WARD_SHARED_ENABLED", "true"],
      ["WARD_SHARED_ENABLED", "true"],
      ["WARD_DATA_MODE", "live"],
    ] as const) {
      vi.stubEnv(key, value);
      expect(GovernanceSeed.governanceSeedEnabled(), `${key}=${value}`).toBe(false);
      expect(GovernanceSeed.syntheticGovernanceAuditEvents(world), `${key}=${value}`).toEqual([]);
      expect(GovernanceSeed.seededGovernanceAuditEntry(world, seedId), `${key}=${value}`).toBeUndefined();
      expect(GovernanceSeed.withSeededReviewIds(world), `${key}=${value}`).toBe(world);
      expect(governanceAuditEvents(world), `${key}=${value}`).toEqual([]);
      expect(governanceAuditEntry(world, seedId), `${key}=${value}`).toBeUndefined();
      const reviewed = wardFlowReducer(world, {
        type: "REVIEW_AUDIT_EVENT",
        role: "coordinator",
        now: NOW_ANCHOR,
        eventId: seedId,
        expectedGeneration: world.worldGeneration,
        expectedReviewCount: 0,
        decision: "reviewed",
      });
      expect(reviewed.auditReviews, `${key}=${value}`).toEqual([]);
      expect(reviewed.rejections.length, `${key}=${value}`).toBeGreaterThan(0);
      vi.unstubAllEnvs();
    }
  });

  it("returns no patient record extras or loop-check demo closures in live shared mode ([H5])", () => {
    expect(PatientRecordExtras.recordExtrasFor("PT-002")).toBeDefined();
    vi.stubEnv("NEXT_PUBLIC_WARD_SHARED_ENABLED", "true");
    expect(PatientRecordExtras.recordExtrasFor("PT-002")).toBeUndefined();
    const sharedWorld = seedWardFlowState();
    expect(sharedWorld.units.filter((unit) => unit.isClosed)).toEqual([]);
    expect(sharedWorld.units.filter((unit) => (unit.intakeConstraints ?? []).length > 0)).toEqual([]);
    expect(sharedWorld.units.filter((unit) => (unit.closedBeds ?? []).length > 0)).toEqual([]);
  });
});
