/**
 * Stands in for the demo/seed data modules in a live shared build (`NEXT_PUBLIC_WARD_SHARED_ENABLED=true`).
 * There the server owns every record, so phones never download the synthetic night's movements,
 * patients, admissions, governance seed, dossiers, community cohorts or overlays (review item 3.5;
 * audit H4 & H5). `next.config.ts` swaps this stand-in for every module matched by
 * `LIVE_BUILD_DEMO_DATA`; demo builds, tests and the backend keep the real ones.
 *
 * The local world a live page holds before the server's board arrives is then empty, and the
 * sign-in gate hides it. `tests/ward-no-demo-data.test.ts` checks every name the app imports from
 * those modules is here, with compatible types.
 */
import type { AuditEvent } from "@/components/ward-management/ward-audit";
import type { Admission, PlannedAdmission } from "@/components/ward-management/ward-admissions";
import type { Instant } from "@/components/ward-management/ward-clock";
import type { BedRelease, LeaveBed, Movement, Referral, Unit } from "@/components/ward-management/ward-model";
import type { Patient } from "@/components/ward-management/ward-patients";
import type { WardFlowState } from "@/components/ward-management/ward-flow-reducer";
import type { DemoNetwork, DemoNetworkVariant } from "@/components/ward-management/ward-demo-network";
import { demoSites, demoWard } from "@/components/ward-management/ward-demo-topology";
import type {
  CommunityTeamConfig,
  DemoCaseloadRow,
  DemoCaseloadView,
  DemoEgress,
  DemoEgressSeed,
  DemoInpatient,
  DemoReferral as CohortDemoReferral,
  DemoStaff as CohortDemoStaff,
} from "@/components/ward-management/community/community-demo-cohort";
import type { ReferralDossier } from "@/components/ward-management/ward-referral-dossier-seed";
import type { RecordExtras } from "@/components/ward-management/patients/patient-record-extras";
import type { GeneralPractitioner, StaffMember } from "@/components/ward-management/ward-staff-names-seed";
import type {
  DemoClient as MidlandDemoClient,
  DemoReferral as MidlandDemoReferral,
  DemoStaff as MidlandDemoStaff,
  FollowUpResult as MidlandFollowUpResult,
  MidlandSamplePerson,
  ReferralExtra as MidlandReferralExtra,
} from "@/components/ward-management/community/team-2026/midland-demo";

// Typed from record types and erased `import type` declarations (never `ward-movements` or
// `ward-admissions-seed`, per `tests/ward-flow-single-source.test.ts`).
export const wardMovements: Movement[] = [];
export const generatedMovementPatients: Patient[] = [];
export const bedReleases: BedRelease[] = [];
export const leaveBeds: LeaveBed[] = [];
export const referrals: Referral[] = [];

export const WARD_ADMISSIONS_ANCHOR: Instant = 10 * 60 + 42;
export const wardAdmissions: Admission[] = [];
export const wardPlannedAdmissions: PlannedAdmission[] = [];
export const generatedOccupantPatients: Patient[] = [];

export function combineWardPatients(...generatedGroups: readonly (readonly Patient[])[]): Patient[] {
  return generatedGroups.flat();
}

export function applyRulingsDemoOverlay<
  T extends {
    movements: Movement[];
    referrals: Referral[];
    admissions: Admission[];
    patients: Patient[];
    leaveBeds: LeaveBed[];
  },
>(state: T, now: Instant): T {
  void now;
  return state;
}

export function workedExamplesShown(state: {
  movements: readonly Movement[];
  referrals: readonly Referral[];
}): boolean {
  void state;
  return false;
}

export function rulingsDemoOverlay(now: Instant): {
  exampleIds: readonly string[];
  movements: Movement[];
  admissions: Admission[];
  referrals: Referral[];
  patients: Patient[];
  leaveBeds: LeaveBed[];
  skipped: readonly { example: string; field: string; reason: string }[];
} {
  void now;
  return { exampleIds: [], movements: [], admissions: [], referrals: [], patients: [], leaveBeds: [], skipped: [] };
}

export function withDemoPlannedMoveTimes(movements: readonly Movement[], anchor: Instant): Movement[] {
  void anchor;
  return [...movements];
}

/** S6 example data: a live shared build adds no invented example rows. */
export function applyExampleListsOverlay(state: WardFlowState, anchor: Instant): WardFlowState {
  void anchor;
  return state;
}

/** Time audit G1: a live shared build adds no invented staff request. */
export function withSeededStaffRequest(state: WardFlowState, now: Instant): WardFlowState {
  void now;
  return state;
}

/** [H4] Synthetic governance seed: disabled in live shared builds; `NEWEST_SEED_MINUTES_BEFORE` keeps `seedAnchor` parity with `ward-governance-seed.ts`. */
const GOVERNANCE_SEED_STUB = { NEWEST_SEED_MINUTES_BEFORE: 40 };
export const { NEWEST_SEED_MINUTES_BEFORE } = GOVERNANCE_SEED_STUB;

export function governanceSeedEnabled(env?: Record<string, string | undefined>): boolean {
  void env;
  return false;
}

export function syntheticGovernanceAuditEvents(state: WardFlowState): AuditEvent[] {
  void state;
  return [];
}

export function seededGovernanceAuditEntry(state: WardFlowState, id: unknown): AuditEvent | undefined {
  void state;
  void id;
  return undefined;
}

export function withSeededReviewIds<T extends WardFlowState>(state: T): T {
  return state;
}

/** Shared snapshots need the scenario's places for validation before the board can load. */
export function demoNetwork(variant: DemoNetworkVariant): DemoNetwork {
  void variant;
  return {
    topologyOnly: true,
    sites: demoSites((spec) =>
      demoWard(spec, {
        empty: { value: 0, source: "feed", confirmedAt: 0, staleAfterMinutes: 15 },
        allocatable: { value: 0, source: "ward", confirmedAt: 0, staleAfterMinutes: 90 },
        allocatableLocked: 0,
        held: 0,
        blocked: 0,
        sexMix: { Female: 0, Male: 0 },
      }),
    ),
    patients: [],
    admissions: [],
    movements: [],
    referrals: [],
    bedReleases: [],
    leaveBeds: [],
  };
}

/** [H5] Community demo cohort: empty arrays and neutral team config with zero synthetic figures. */
export const DEMO_COMMUNITY_REFERRALS: CohortDemoReferral[] = [];
export const DEMO_COMMUNITY_INPATIENTS: DemoInpatient[] = [];
export const DEMO_COMMUNITY_EGRESS: DemoEgressSeed[] = [];
export const DEMO_COMMUNITY_UMRNS: Readonly<Record<string, string>> = {};
export const DEMO_COMMUNITY_CASELOAD: DemoCaseloadRow[] = [];
export const DEMO_COMMUNITY_STAFF: CohortDemoStaff[] = [];

export function demoEgressAt(row: DemoEgressSeed, now: Instant, dayZero: Date): DemoEgress {
  void now;
  void dayZero;
  return {
    ...row,
    dischargeDatePlan: "",
    status: "upcoming",
    kpiStatusLabel: "",
    kpiTone: "neutral",
  };
}

export function demoCaseloadAt(row: DemoCaseloadRow, now: Instant, dayZero: Date): DemoCaseloadView {
  void now;
  void dayZero;
  return {
    ...row,
    lastContact: "",
    nextReview: "",
  };
}

export function resolveCommunityTeamConfig(team: { id: string; name: string }): CommunityTeamConfig {
  void team.id;
  return {
    name: team.name,
    campus: "",
    service: "",
    svcDot: "country",
    scope: "",
    caseload: 0,
    triage: 0,
    urgentTriage: 0,
    inpatients: 0,
    inpatientsTotal: 0,
    egress: 0,
    staff: 0,
    cto: 0,
    crisis: 0,
    consultant: "",
    inpatientSites: "",
    outreach: "",
    fleet1: "",
    fleet2: "",
    sector: "",
  };
}

/** [H5] Referral dossier & intake seeds: no synthetic dossiers or intake completions in live builds. */
export function seededReferralDossier(movementId: string, movement?: Movement): ReferralDossier | undefined {
  void movementId;
  void movement;
  return undefined;
}

export function seededReferralMedicalTarget(raisedAt: number, notBefore = Number.NEGATIVE_INFINITY): string {
  void raisedAt;
  void notBefore;
  return "";
}

export function completeSyntheticReferralIntake(
  referral: Referral,
  context?: { anchor?: number; movement?: Movement; dossier?: ReferralDossier },
): Referral {
  void context;
  return referral;
}

export function completeSyntheticReferralIntakes(
  referralsList: readonly Referral[],
  context?: {
    anchor?: number;
    movements?: readonly Movement[];
    dossiers?: Readonly<Record<string, ReferralDossier | undefined>>;
  },
): Referral[] {
  void context;
  return [...referralsList];
}

export function syntheticMovementReferralDossier(movement: Movement): ReferralDossier | undefined {
  void movement;
  return undefined;
}

/** [H5] Patient record extras mock-up: live builds never attach mock-up extras to patient IDs. */
export function recordExtrasFor(patientId: string | undefined, boardDay?: Date): RecordExtras | undefined {
  void patientId;
  void boardDay;
  return undefined;
}

export function hasCommunityEngagement(
  patientId: string | undefined,
  communityTreatmentOrder: { earlier?: unknown[] } | undefined,
): boolean {
  void patientId;
  return Boolean(communityTreatmentOrder);
}

/** [H5] Loop-checks, waitlist, since-last-look, stage-times and seed-clock overlays: identity in live builds. */
export function applyLoopChecksDemoOverlay<
  T extends {
    movements: Movement[];
    units: Unit[];
    admissions?: readonly Admission[];
    referrals?: readonly Referral[];
    plannedAdmissions?: readonly PlannedAdmission[];
  },
>(state: T, now: Instant): T {
  void now;
  return state;
}

export function applyWaitlistDemoOverlay<T extends { movements: Movement[] }>(state: T, now: Instant): T {
  void now;
  return state;
}

export function withDischargeMoveDemo(admissions: Admission[]): Admission[] {
  return [...admissions];
}

export function withDemoStageTimes(movements: readonly Movement[], anchor: Instant): Movement[] {
  void anchor;
  return [...movements];
}

export function withSeedCalendarDays(state: WardFlowState, anchor: Instant, now: Instant): WardFlowState {
  void anchor;
  void now;
  return state;
}

export function withSeedClockFaceRecords(state: WardFlowState, now: Instant, dayZero?: Date): WardFlowState {
  void now;
  void dayZero;
  return state;
}

/** [H5] Synthetic staff name lists: empty stand-ins for live shared builds. */
export function staffFullName(member: StaffMember): string {
  void member;
  return "";
}

export function staffInitialName(member: StaffMember): string {
  void member;
  return "";
}

export function staffListName(member: StaffMember): string {
  void member;
  return "";
}

export function staffEmail(member: StaffMember): string {
  void member;
  return "";
}

export const HOSPITAL_DOCTORS: readonly StaffMember[] = [];
export const REFERRING_CLINICIANS: readonly StaffMember[] = [];
export const GENERAL_PRACTITIONERS: readonly GeneralPractitioner[] = [];

export function generalPractitionerLine(gp: GeneralPractitioner): string {
  void gp;
  return "";
}

export const COMMUNITY_CLINICIANS: Readonly<Record<string, StaffMember>> = {};
export const DESK_PERSONA_STAFF: Partial<Record<"coordinator" | "ed" | "ward" | "officer" | "community", StaffMember>> =
  {};
export const SIGNED_IN_COORDINATOR_NAME: string = "";
export const ALL_STAFF: readonly StaffMember[] = [];

/** [H5] Midland community team demo: empty lists and zeroed figures for live shared builds. */
export const STAFF: readonly MidlandDemoStaff[] = [];
export const STAFF_BY_ID: Record<string, MidlandDemoStaff> = {};
export const staffName = (id: string | null | undefined): string => {
  void id;
  return "";
};
export const TODAY: Record<string, readonly ["success" | "info" | "neutral", string]> = {};
export const CLIENTS: readonly MidlandDemoClient[] = [];
export const INPATIENTS: MidlandDemoClient[] = [];
export const IN_BED: Record<string, { beds: number; contact: string; none?: boolean; d?: string; passed?: boolean }> =
  {};
export const DISCHARGED: readonly {
  n: string;
  u: string;
  from: string;
  left: string;
  cm: string;
  label: string;
  tone: string;
}[] = [];
export const REFERRALS: readonly MidlandDemoReferral[] = [];
export const SENT: readonly { n: string; u: string; to: string; state: string; when: string }[] = [];
export const ANSWERED: readonly { n: string; u: string; ask: string; by: string; ans: string; when: string }[] = [];
export const EXTRA: Record<string, MidlandReferralExtra> = {};
/** Item 120: no seeded follow-up results in a live build; only recorded contacts show. */
export const FOLLOW_UP_SEED: Readonly<Record<string, { result: MidlandFollowUpResult; visit: string }>> = {};
export const DEMO_FIGURES = {
  caseload: 0,
  managed: 0,
  psychiatristOnly: 0,
  unallocated: 0,
  inHospital: 0,
  longestInBed: "",
  referrals: 0,
  oldestReferral: "",
  pastTime: 0,
  dueThisWeek: 0,
  followUps: 0,
  onCto: 0,
  ctoReviewsDue: 0,
  notSeen4Weeks: 0,
  answeredThisMonth: 0,
  working: 0,
  clinicians: 0,
  actNow: 0,
} as const;
/** D-440 (SEC-1): the Midland screens' sample people, blank in a live build. */
export const MIDLAND_SAMPLE_PEOPLE: Readonly<Record<MidlandSamplePerson, string>> = {
  calderbrook: "",
  rendlesham: "",
  yarrowdale: "",
  brackwater: "",
  pembury: "",
  marrowby: "",
  castleburn: "",
  foxglenn: "",
  driftwood: "",
  thornbury: "",
  sallowfield: "",
  greymantle: "",
  elmsworth: "",
  jessop: "",
  dunmore: "",
  emberfall: "",
};
export const MIDLAND_DEMO_TEAM = /(?!)/;
