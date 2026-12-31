/**
 * Additive Wave 3 rulings examples for the Ward Flow demo: worked examples of each legal form, all
 * at Armadale ED.
 *
 * OPT-IN (A16-14, root cause R8; Josh approved 13 Nov 2026). These were merged into every Standard
 * day, so Armadale's headline count, the longest wait and the detained count were mostly planted
 * rows. They are now off by default, as the hard cases in `ward-hard-cases-demo.ts` are: the
 * presenter switches them on in Tools, Demo ("Show worked examples"), which loads the day through
 * `SET_SCENARIO` with `workedExamples: true`, and `seedWardFlowState(scenario, { workedExamples:
 * true })` merges them via `applyRulingsDemoOverlay`. A test opts in the same way. Existing fixture
 * rows are kept; overlay rows whose ids already exist in that night are skipped. With the examples
 * off, the seeded people they reuse (PT-001, PT-004, PT-043, PT-065 to PT-078) stay on the patient
 * list with no journey, as any person with nothing open does.
 *
 * Ids are `RD-01` onward in `exampleIds`. Record ids follow each type's prefix (`WF-`, `RF-`,
 * `AD-`, `PT-`, `WL-`) so they type-check. `writtenAt` does not exist on Movement or LegalForm —
 * written times use `formedAt`; no expiry is inferred. The ward-to-ward example
 * is a Referral still being answered, so it has no journey and no `Movement.originUnitId`.
 */
import type { Instant } from "@/components/ward-management/ward-clock";
import { completeSyntheticReferralIntakes } from "./ward-referral-intake-seed";
import type { Admission } from "@/components/ward-management/ward-admissions";
import {
  ARRIVAL_LATE_AFTER_MINUTES,
  EXPECT_FLAG_INVOLUNTARY_MINUTES,
  EXPECT_FLAG_VOLUNTARY_MINUTES,
  LEAVE_BED_OPEN_WARNING_MINUTES,
  type LegalClockFormCode,
} from "@/components/ward-management/ward-legal-clock";
import type { LeaveBed, Movement, Referral } from "@/components/ward-management/ward-model";
import type { Patient } from "@/components/ward-management/ward-patients";
import { GENERAL_OBSERVATION } from "@/components/ward-management/ward-observation";

/** Real unit ids from `ward-sites.ts` — read as literals, not by walking the network. */
const UNIT_ARM_ADULT_OPEN = "arm-adult-open";
const UNIT_GRY_ADULT_SECURE = "gry-adult-secure";
const UNIT_FSH_ADULT_SECURE = "fsh-adult-secure";
const UNIT_SJGS_ADULT_SECURE = "sjgs-adult-secure";
const ED_ARM = "arm-ed";

type RulingsDemoSkipped = {
  example: string;
  field: string;
  reason: string;
};

export type RulingsDemoOverlay = {
  exampleIds: readonly string[];
  movements: Movement[];
  admissions: Admission[];
  referrals: Referral[];
  patients: Patient[];
  leaveBeds: LeaveBed[];
  skipped: readonly RulingsDemoSkipped[];
};

const SKIPPED: readonly RulingsDemoSkipped[] = [
  {
    example: "writtenAt clock field",
    field: "writtenAt",
    reason: "Movement and LegalForm have no writtenAt; written times use formedAt; end time remains unknown.",
  },
  {
    example: "ward-to-ward Movement.originUnitId",
    field: "Movement.originUnitId",
    reason: "Set only once a bed is pulled; RD-06 is RF-RD06, still a referral, with source psychiatric_ward.",
  },
];

function movement(
  partial: Omit<
    Movement,
    | "statusChanges"
    | "urgencyChanges"
    | "overrides"
    | "withdrawnReferrals"
    | "unwinds"
    | "stageChanges"
    | "declines"
    | "referredUnitIds"
    | "flaggedUrgent"
    | "observation"
    | "highAcuity"
  > & {
    statusChanges?: Movement["statusChanges"];
    urgencyChanges?: Movement["urgencyChanges"];
    overrides?: Movement["overrides"];
    withdrawnReferrals?: Movement["withdrawnReferrals"];
    unwinds?: Movement["unwinds"];
    stageChanges?: Movement["stageChanges"];
    declines?: Movement["declines"];
    referredUnitIds?: Movement["referredUnitIds"];
    flaggedUrgent?: boolean;
    observation?: Movement["observation"];
    highAcuity?: boolean;
  },
): Movement {
  return {
    flaggedUrgent: false,
    observation: GENERAL_OBSERVATION,
    highAcuity: false,
    statusChanges: [],
    urgencyChanges: [],
    overrides: [],
    withdrawnReferrals: [],
    unwinds: [],
    stageChanges: [],
    declines: [],
    referredUnitIds: [],
    ...partial,
  };
}

function emptyAdmission(
  partial: Pick<Admission, "id" | "unitId" | "state" | "sex" | "pulledAt" | "arrivedAt"> & Partial<Admission>,
): Admission {
  return {
    observation: GENERAL_OBSERVATION,
    highAcuity: false,
    referralId: null,
    movementId: null,
    patientId: null,
    homeRegion: "Perth Metropolitan",
    tentativeDiagnosis: null,
    awayAtEmergencyDepartmentSince: null,
    expectedDischargeAt: null,
    dischargeDateMoves: 0,
    dischargeDateSetAt: null,
    dischargeDateSetBy: null,
    dischargeConfirmedAt: null,
    dischargeConfirmedBy: null,
    blockReason: null,
    leavingDestination: null,
    leftAt: null,
    followUp: null,
    ...partial,
  };
}

function patient(id: Patient["id"], givenName: string, familyName: string, sex: "Female" | "Male"): Patient {
  return {
    id,
    umrn: `UM60${id.replace(/\D/g, "").padStart(4, "0")}`,
    givenName,
    familyName,
    dateOfBirth: "1980-01-15",
    sex,
    gender: sex,
  };
}

/**
 * REG-288 (26 Dec 2026): the status each worked example's form goes with. A community treatment order
 * (5A, 5B) has no status in the list, so none is recorded and screens show the form. No new value is
 * added; the cast is confined to this demo data, as screens already read a missing status.
 */
function statusForForm(code: LegalClockFormCode): Movement["legalStatus"] {
  if (code.startsWith("5")) return undefined as unknown as Movement["legalStatus"];
  if (code === "1A") return "Referred for psychiatric examination";
  return code.startsWith("3") ? "Detained awaiting examination" : "Involuntary inpatient";
}

function clockMovement(
  id: Movement["id"],
  now: Instant,
  code: LegalClockFormCode,
  patientId: Movement["patientId"],
  kind?: "examination" | "detention" | "transport" | "transfer",
): Movement {
  return movement({
    id,
    patientId,
    originEdId: ED_ARM,
    openedAt: now - 90,
    urgency: 2,
    cohort: "Adult",
    security: "Open",
    sex: "Female",
    gender: "Female", // R7 (25 Sept 2026): authored demo data, not derived at runtime
    legalStatus: statusForForm(code),
    legalForm: { code, kind },
    stage: "destination_review",
    owner: "Bed coordinator",
    blocker: "No blocker",
  });
}

export function rulingsDemoOverlay(now: Instant): RulingsDemoOverlay {
  const rd01 = movement({
    id: "WF-RD01",
    patientId: "PT-065",
    originEdId: ED_ARM,
    openedAt: now - 80,
    urgency: 2,
    cohort: "Adult",
    security: "Open",
    sex: "Female",
    gender: "Female", // R7 (25 Sept 2026): authored demo data, not derived at runtime
    legalStatus: "Voluntary",
    stage: "placement_requested",
    owner: "ED mental health team",
    blocker: "Confirming destination options",
  });

  const rd02 = movement({
    id: "WF-RD02",
    patientId: "PT-066",
    originEdId: ED_ARM,
    openedAt: now - 70,
    urgency: 2,
    cohort: "Adult",
    security: "Open",
    sex: "Male",
    gender: "Male", // R7 (25 Sept 2026): authored demo data, not derived at runtime
    legalStatus: "Voluntary",
    stage: "destination_review",
    owner: "Bed coordinator",
    referredUnitIds: [UNIT_ARM_ADULT_OPEN],
    blocker: "Arrival booked",
    arrivalDetails: {
      mode: "ambulance",
      estimatedArrivalAt: now + 45,
      recordedAt: now - 20,
      recordedBy: "coordinator",
    },
  });

  const rd03 = movement({
    id: "WF-RD03",
    patientId: "PT-001",
    originEdId: ED_ARM,
    openedAt: now - 200,
    urgency: 1,
    cohort: "Adult",
    security: "Open",
    sex: "Female",
    gender: "Female", // R7 (25 Sept 2026): authored demo data, not derived at runtime
    legalStatus: "Voluntary",
    stage: "accepted_awaiting_bed",
    owner: "Bed coordinator",
    acceptedUnitId: UNIT_ARM_ADULT_OPEN,
    blocker: "Waiting for arrival",
    arrivalDetails: {
      mode: "ambulance",
      estimatedArrivalAt: now - (ARRIVAL_LATE_AFTER_MINUTES + 30),
      recordedAt: now - 150,
      recordedBy: "coordinator",
    },
    arrivalLateNotifiedAt: now - 20,
  });

  const rd05 = movement({
    id: "WF-RD05",
    patientId: "PT-067",
    originEdId: ED_ARM,
    openedAt: now - 110,
    urgency: 2,
    cohort: "Adult",
    security: "Secure",
    sex: "Female",
    gender: "Female",
    legalStatus: "Involuntary inpatient",
    stage: "destination_review",
    owner: "Bed coordinator",
    // D-229 (stress test D1a-E-1): written as the reducer's own waitlist answer writes it, so every
    // screen that reads the live referral, its answer or its decline shows the wait list. Before,
    // the seed set the waitlist mark alone, and no screen showed it.
    referredUnitIds: [UNIT_FSH_ADULT_SECURE],
    waitlistedUnitIds: [UNIT_FSH_ADULT_SECURE],
    declines: [{ unitId: UNIT_FSH_ADULT_SECURE, at: now - 60, reason: "no_suitable_bed" }],
    referralAnswerHistory: [{ unitId: UNIT_FSH_ADULT_SECURE, at: now - 60, answer: "waitlisted" }],
    blocker: "Waitlisted — no matching gendered bed yet",
  });

  const rd10 = movement({
    id: "WF-RD10",
    patientId: "PT-068",
    originEdId: ED_ARM,
    openedAt: now - 120,
    urgency: 2,
    cohort: "Adult",
    security: "Secure",
    sex: "Male",
    gender: "Male", // R7 (25 Sept 2026): authored demo data, not derived at runtime
    legalStatus: "Voluntary",
    stage: "accepted_awaiting_bed",
    owner: "Bed coordinator",
    acceptedUnitId: UNIT_SJGS_ADULT_SECURE,
    // D-16 (Josh, 25 Sept 2026): a legal mismatch is recorded, never overridden, so this row shows
    // the flag alone. It used to carry `overridden: true` and "override continues".
    blocker: "Legal mismatch flagged — voluntary patient on a locked ward",
    legalMismatch: {
      at: now - 30,
      unitId: UNIT_SJGS_ADULT_SECURE,
      kind: "voluntary_on_locked_ward",
    },
  });

  const rd11 = movement({
    id: "WF-RD11",
    patientId: "PT-004",
    originEdId: ED_ARM,
    openedAt: now - (EXPECT_FLAG_VOLUNTARY_MINUTES + 30),
    urgency: 3,
    cohort: "Adult",
    security: "Open",
    sex: "Male",
    gender: "Male", // R7 (25 Sept 2026): authored demo data, not derived at runtime
    legalStatus: "Voluntary",
    stage: "placement_requested",
    owner: "ED mental health team",
    blocker: "No bed past expected wait",
    expectFlag: { raisedAt: now - 20, kind: "voluntary_48h" },
  });

  const rd12 = movement({
    id: "WF-RD12",
    patientId: "PT-069",
    originEdId: ED_ARM,
    openedAt: now - (EXPECT_FLAG_INVOLUNTARY_MINUTES + 60),
    urgency: 2,
    cohort: "Adult",
    security: "Secure",
    sex: "Female",
    gender: "Female", // R7 (25 Sept 2026): authored demo data, not derived at runtime
    legalStatus: "Involuntary inpatient",
    stage: "placement_requested",
    owner: "ED mental health team",
    blocker: "No bed past expected wait",
    expectFlag: { raisedAt: now - 20, kind: "involuntary_7d" },
  });

  const clockMovements = [
    clockMovement("WF-RD09-1AW", now, "1A", "PT-070", "examination"),
    clockMovement("WF-RD09-1AR", now, "1A", "PT-071", "examination"),
    clockMovement("WF-RD09-3A", now, "3A", "PT-043", "detention"),
    clockMovement("WF-RD09-3C", now, "3C", "PT-072", "detention"),
    clockMovement("WF-RD09-3D", now, "3D", "PT-073"),
    clockMovement("WF-RD09-6A", now, "6A", "PT-074"),
    clockMovement("WF-RD09-6B", now, "6B", "PT-075"),
    clockMovement("WF-RD09-6C", now, "6C", "PT-076"),
    clockMovement("WF-RD09-5A", now, "5A", "PT-077"),
    clockMovement("WF-RD09-5B", now, "5B", "PT-078"),
  ];
  clockMovements[1] = {
    ...clockMovements[1],
    legalFormReceivedAt: now - 40,
  };

  const rd04 = emptyAdmission({
    id: "AD-RD04",
    unitId: UNIT_ARM_ADULT_OPEN,
    state: "waitlisted",
    sex: "Female",
    gender: "Female", // R7 (25 Sept 2026): authored demo data, not derived at runtime
    pulledAt: null,
    arrivedAt: null,
    patientId: "PT-RD04",
  });

  const rd06 = {
    id: "RF-RD06",
    ageBand: "Adult" as const,
    destinations: [
      {
        destination: {
          kind: "psychiatric_ward" as const,
          // D-141 (Josh, 11 Nov 2026): sent to one named ward, the SCGH Mental Health Unit, which has not
          // opened it 55 minutes on, so the Referrals board shows item 16's "Not opened yet" unprompted.
          unitId: "scgh-adult-open",
          sex: "Female" as const,
          gender: "Female" as const, // R7 (25 Sept 2026): authored demo data, not derived at runtime
          secureBedNeeded: false,
          involuntaryBedNeeded: false,
          highAcuityNursingNeeded: false,
        },
        state: "queued" as const,
      },
    ],
    homeRegion: "Perth Metropolitan" as const,
    suburb: { kind: "named" as const, name: "Armadale" },
    source: "psychiatric_ward" as const,
    originUnitId: UNIT_GRY_ADULT_SECURE,
    raisedAt: now - 55,
    urgency: 2 as const,
    originSiteCode: "ARM",
    transportNeeded: false,
    history: "Clinical history documented on intake.",
    patientId: "PT-RD06" as const,
  } satisfies Referral;

  const leaveOffWard: LeaveBed = {
    id: "WL-RD07",
    unitId: UNIT_ARM_ADULT_OPEN,
    admissionId: "AD-ARMA-01",
    expectedReturn: now + 180,
    confirmedAt: now - (LEAVE_BED_OPEN_WARNING_MINUTES + 45),
    confirmedBy: "NUM Armadale Adult Open",
    kind: "off_ward",
    openWarningAt: now - 40,
    // Polish pass (9 Nov 2026): the ward recorded her absent without leave this morning, so the Leave
    // page shows one "Absent without leave" row. Steps are fixed choices with times, never typed text.
    absentWithoutLeave: { since: now - 35, steps: [{ step: "searched", at: now - 20 }] },
  };

  const leaveMedical: LeaveBed = {
    id: "WL-RD08",
    unitId: UNIT_ARM_ADULT_OPEN,
    admissionId: "AD-ARMA-08",
    // Polish pass (9 Nov 2026): due back 40 minutes ago, so the Leave page shows one Overdue row.
    expectedReturn: now - 40,
    confirmedAt: now - (LEAVE_BED_OPEN_WARNING_MINUTES + 90),
    confirmedBy: "NUM Armadale Adult Open",
    kind: "medical_trip",
    openWarningAt: now - 50,
  };

  return {
    exampleIds: [
      "RD-01",
      "RD-02",
      "RD-03",
      "RD-04",
      "RD-05",
      "RD-06",
      "RD-07",
      "RD-08",
      "RD-09",
      "RD-10",
      "RD-11",
      "RD-12",
    ],
    movements: [rd01, rd02, rd03, rd05, rd10, rd11, rd12, ...clockMovements],
    admissions: [rd04],
    referrals: completeSyntheticReferralIntakes([rd06], { anchor: now }),
    patients: [patient("PT-RD04", "Neris", "Quellane", "Female"), patient("PT-RD06", "Orla", "Vallowen", "Female")],
    leaveBeds: [leaveOffWard, leaveMedical],
    skipped: SKIPPED,
  };
}

function appendNewById<T extends { id: string }>(existing: T[], extra: T[]): T[] {
  const seen = new Set(existing.map((row) => row.id));
  return extra.some((row) => seen.has(row.id))
    ? [...existing, ...extra.filter((row) => !seen.has(row.id))]
    : extra.length === 0
      ? existing
      : [...existing, ...extra];
}

/**
 * Spreads overlay rows onto a seeded night. Does not replace the existing people.
 * Duplicate ids in the overlay are dropped so a later seed edit cannot collide silently.
 */
export function applyRulingsDemoOverlay<
  T extends {
    movements: Movement[];
    referrals: Referral[];
    admissions: Admission[];
    patients: Patient[];
    leaveBeds: LeaveBed[];
  },
>(state: T, now: Instant): T {
  const overlay = rulingsDemoOverlay(now);
  return {
    ...state,
    movements: appendNewById(state.movements, overlay.movements),
    referrals: appendNewById(state.referrals, overlay.referrals),
    admissions: appendNewById(state.admissions, overlay.admissions),
    patients: appendNewById(state.patients, overlay.patients),
    leaveBeds: appendNewById(state.leaveBeds, overlay.leaveBeds),
  };
}

/** Every record id the worked examples add, read off the overlay rather than listed by hand. */
function workedExampleRecordIds(now: Instant): Set<string> {
  const overlay = rulingsDemoOverlay(now);
  return new Set(
    [...overlay.movements, ...overlay.referrals, ...overlay.admissions, ...overlay.leaveBeds].map((row) => row.id),
  );
}

/**
 * True when the worked examples are on in this state, so Reset demo keeps them. Ids are fixed, so
 * the overlay's own clock does not matter here.
 */
export function workedExamplesShown(state: {
  movements: readonly Movement[];
  referrals: readonly Referral[];
}): boolean {
  const ids = workedExampleRecordIds(0);
  return state.movements.some((row) => ids.has(row.id)) || state.referrals.some((row) => ids.has(row.id));
}
