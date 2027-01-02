/**
 * **WHAT A WARD'S WALL TV IS SENT (D-772) — an allowlist, field by field.**
 *
 * A ward TV is a signed-in screen that belongs to a ward, not a person (`isTvAccess`). It draws the
 * six ward TV views (`bed-meeting/bed-meeting-tv.tsx`) and nothing else, so it is sent what those
 * views read and nothing else. The input is the ward desk's own scoped workspace
 * (`scopeWardFlowState`), never the whole one.
 *
 * Every record here is BUILT, not trimmed: a field the views do not read is never copied, so a field
 * added to a record later stays off the wall until someone adds it here. A field the stored-state
 * check needs but the views never show is filled with a fixed empty value. Names stay in full, as the
 * wall shows them today (D-83). No record number, date of birth, address, phone, note, contact,
 * typed text, history line, inbox row, notice or other ward's record is carried.
 *
 * `tests/ward-tv-projection.test.ts` holds both halves: the views draw exactly the same rows from
 * this copy as from the ward desk's, and nothing planted in any other field comes through.
 *
 * Pure and browser free: the backend bundles it through `build-engine.mjs`.
 */
import {
  endedInWardTransfer,
  PLANNED_ADMISSION_REASONS,
  type Admission,
  type PlannedAdmission,
} from "@/components/ward-management/ward-admissions";

import { referralsAskingWard } from "@/components/ward-management/bed-meeting/tv-referrals-asking";
import { wardReferralInboxEntries } from "@/components/ward-management/referrals/referral-inbox";
import { acceptedWithoutStay } from "@/components/ward-management/ward-accepted-without-stay";
import { TYPED_TEXT_NOT_KEPT } from "@/components/ward-management/ward-flow-demo-storage-constants";
import { STAGE_TRANSITION_BLOCKERS, type WardFlowState } from "@/components/ward-management/ward-flow-reducer";
import {
  TRANSPORT_PROVIDERS,
  type BedRelease,
  type LeaveBed,
  type Movement,
  type Referral,
  type Unit,
} from "@/components/ward-management/ward-model";
import type { Observation } from "@/components/ward-management/ward-observation";
import { resolveSubjectPatient } from "@/components/ward-management/ward-patient-resolver";
import type { Patient } from "@/components/ward-management/ward-patients";
import { triagesFor, type TriageSignedRecord } from "@/components/ward-management/triage/triage-record";
import { stayLegalStatus } from "@/components/ward-management/ward-stay-legal";

/** The named fields a record has, copied; one it does not have stays absent. */
function pick<T extends object, K extends keyof T>(record: T, keys: readonly K[]): Pick<T, K> {
  const out = {} as Pick<T, K>;
  for (const key of keys) if (record[key] !== undefined) out[key] = record[key];
  return out;
}

/** The level and how often. The review time is not on the wall. */
const observationOf = ({ level, intervalMinutes }: Observation): Observation => ({
  level,
  intervalMinutes,
  reviewAt: null,
});

const figure = (value: Unit["empty"]): Unit["empty"] =>
  pick(value, ["value", "source", "confirmedAt", "staleAfterMinutes", "wardConfirmedAt"]);

function tvUnit(unit: Unit, movementIds: ReadonlySet<string>): Unit {
  const linked = <T extends { movementId: string }>(rows: readonly T[] | undefined) =>
    rows?.filter((row) => movementIds.has(row.movementId));
  const arrivals = linked(unit.arrivalCapacityConflicts);
  const releases = linked(unit.reservationReleaseCapacityConflicts);
  return {
    ...pick(unit, [
      "id",
      "siteCode",
      "name",
      "cohort",
      "authorised",
      "lockedBeds",
      "beds",
      "isClosed",
      "allocatableLocked",
      "held",
      "blocked",
      "speciallingCapacity",
      "highAcuityCapacity",
      "sexDesignation",
      "forensic",
    ]),
    sexMix: { Female: unit.sexMix.Female, Male: unit.sexMix.Male },
    empty: figure(unit.empty),
    allocatable: figure(unit.allocatable),
    // A bed closed by number: which one and when, never who closed it or why.
    ...(unit.closedBeds && {
      closedBeds: unit.closedBeds.map((mark) => ({ ...pick(mark, ["bedNumber", "at", "reopenedAt"]), by: "" })),
    }),
    ...(unit.releasedPullSpans && {
      releasedPullSpans: unit.releasedPullSpans.map((span) =>
        pick(span, ["admissionId", "pulledAt", "leftAt", "bedKind", "bedNumber"]),
      ),
    }),
    ...(unit.seatHistoryStays && {
      seatHistoryStays: unit.seatHistoryStays.map((stay) =>
        pick(stay, ["id", "state", "pulledAt", "arrivedAt", "leftAt", "bedKind", "bedNumber"]),
      ),
    }),
    ...(arrivals?.length && {
      arrivalCapacityConflicts: arrivals.map((row) => pick(row, ["movementId", "admissionId", "at"])),
    }),
    ...(releases?.length && {
      reservationReleaseCapacityConflicts: releases.map((row) =>
        pick(row, [
          "movementId",
          "admissionId",
          "at",
          "allocatableBefore",
          "allocatableLockedBefore",
          "lockedBedReleased",
          "numberedCapacityMismatch",
        ]),
      ),
    }),
  };
}

function tvTransport(job: NonNullable<Movement["transport"]>): NonNullable<Movement["transport"]> {
  return {
    ...pick(job, ["estimatedAt", "collectedAt", "arrivedAt", "cancelledAt", "stoppedAt"]),
    // Whether the trip was turned back, never where to or why.
    ...(job.diversion !== undefined && { diversion: {} as NonNullable<typeof job.diversion> }),
    id: "",
    provider: TRANSPORT_PROVIDERS[0],
    escortRequired: false,
  };
}

function tvMovement(movement: Movement, unitId: string, patientId: Patient["id"] | undefined): Movement {
  const own = <T extends { unitId: string }>(rows: readonly T[] | undefined) =>
    (rows ?? []).filter((row) => row.unitId === unitId);
  const ownIds = (ids: readonly string[] | undefined) => (ids ?? []).filter((id) => id === unitId);
  const { legalForm: form, closure, originCommunity } = movement;
  return {
    ...pick(movement, [
      "id",
      "originEdId",
      // The sending ward of a transfer, so the wall names it as the ward desk does.
      "originUnitId",
      "openedAt",
      "edArrivalNotRecorded",
      "legalStatus",
      "stage",
      "pullExpiresAt",
      "edOutcome",
      "leftDepartmentAt",
      "cohort",
      "security",
      "sex",
      "collectionRiskFlags",
    ]),
    ...(patientId !== undefined && { patientId }),
    ...(movement.acceptedUnitId === unitId &&
      pick(movement, ["acceptedUnitId", "admissionId", "heldBedNumber", "allocatedBed"])),
    ...(originCommunity && { originCommunity: pick(originCommunity, ["teamName", "siteCode"]) }),
    observation: observationOf(movement.observation),
    referredUnitIds: ownIds(movement.referredUnitIds),
    ...(movement.waitlistedUnitIds && { waitlistedUnitIds: ownIds(movement.waitlistedUnitIds) }),
    declines: own(movement.declines).map(({ at }) => ({ unitId, at })),
    withdrawnReferrals: own(movement.withdrawnReferrals).map(({ at }) => ({
      unitId,
      at,
      reason: "" as Movement["withdrawnReferrals"][number]["reason"],
    })),
    ...(movement.referralAnswerHistory && {
      referralAnswerHistory: own(movement.referralAnswerHistory).map(({ at, answer }) => ({ unitId, at, answer })),
    }),
    // The form, its typed end and whether it has ended or carried on: the wall's legal line (D-93).
    ...(form && {
      legalForm: {
        ...pick(form, ["code", "dueAt", "endedBy"]),
        ...(form.continuedBy && {
          continuedBy: { ...pick(form.continuedBy, ["code", "startedAt", "recordedAt"]), by: "ward" as const },
        }),
      },
    }),
    ...(movement.examination && { examination: pick(movement.examination, ["at", "outcome"]) }),
    ...(movement.transport && { transport: tvTransport(movement.transport) }),
    ...(closure && { closure: { at: closure.at, outcome: closure.outcome, reason: "" } }),
    // The one fixed blocker the wall reads ("Transport stopped"); any other wording stays off it.
    blocker: movement.blocker === STAGE_TRANSITION_BLOCKERS.transportStoppedAwaitingRelease ? movement.blocker : "",
    owner: "",
    highAcuity: false,
    flaggedUrgent: false,
    urgency: 3,
    statusChanges: [],
    urgencyChanges: [],
    overrides: [],
    unwinds: [],
    stageChanges: [],
  };
}

function tvAdmission(
  stay: Admission,
  links: Pick<Admission, "patientId" | "movementId" | "referralId"> & {
    plannedLegalStatus: Admission["plannedLegalStatus"];
  },
): Admission {
  const { plannedLegalStatus, ...ids } = links;
  return {
    ...pick(stay, [
      "id",
      "unitId",
      "state",
      "bedNumber",
      "bedKind",
      "pulledAt",
      "arrivedAt",
      "leftAt",
      "awayAtEmergencyDepartmentSince",
      "expectedDischargeAt",
      "blockReason",
      "sex",
      "homeRegion",
    ]),
    ...ids,
    ...(plannedLegalStatus !== undefined && { plannedLegalStatus }),
    observation: observationOf(stay.observation),
    highAcuity: false,
    tentativeDiagnosis: null,
    dischargeDateSetAt: null,
    dischargeDateSetBy: null,
    dischargeDateMoves: 0,
    dischargeConfirmedAt: null,
    dischargeConfirmedBy: null,
    // Only the fixed "moved to another psychiatric ward", so the wall's discharged today leaves that
    // move out as the ward desk's does. Every other destination stays off the wall.
    leavingDestination: endedInWardTransfer(stay) ? stay.leavingDestination : null,
    followUp: null,
  };
}

const tvRelease = (release: BedRelease): BedRelease => ({
  ...pick(release, ["id", "unitId", "admissionId", "state", "expectedAt", "confirmedAt", "waitingOn", "preparing"]),
  confirmedBy: "" as BedRelease["confirmedBy"],
  blocker: release.blocker ?? null,
  blockedBy: null,
  preparationNote: null,
  waitingOn: release.waitingOn ?? null,
});

const tvLeave = (leave: LeaveBed): LeaveBed => ({
  ...pick(leave, ["id", "unitId", "admissionId", "expectedReturn", "kind"]),
  confirmedAt: 0,
  confirmedBy: "",
  ...(leave.absentWithoutLeave && { absentWithoutLeave: { since: leave.absentWithoutLeave.since, steps: [] } }),
});

/** A name for the wall. The record number and date of birth say nothing, as on a device copy. */
const tvPatient = (patient: Patient): Patient => ({
  ...pick(patient, ["id", "givenName", "familyName", "legalStatus"]),
  umrn: TYPED_TEXT_NOT_KEPT,
  dateOfBirth: TYPED_TEXT_NOT_KEPT,
});

/**
 * A bed this ward promised to a referral, a referral waiting on this ward's answer (`asking`) or
 * accepted with no bed yet (`coming`, D-546(2)), and the referrer's risk ticks. No reason, contact or history.
 */
function tvReferral(
  referral: Referral,
  unitId: string,
  patientId: Patient["id"] | undefined,
  { asking, coming, risks }: { asking: boolean; coming: boolean; risks: boolean },
): Referral {
  return {
    id: referral.id,
    ...(patientId !== undefined && { patientId }),
    ageBand: referral.ageBand,
    source: referral.source,
    // Where it came from, drawn only beside a referral waiting on this ward or coming to it.
    ...((asking || coming) && pick(referral, ["originSiteCode"])),
    history: "",
    raisedAt: referral.raisedAt,
    transportNeeded: false,
    urgency: 3,
    suburb: { kind: "unknown", reason: "not_known" },
    destinations: referral.destinations.flatMap((arm) => {
      const { destination } = arm;
      if (destination.kind !== "psychiatric_ward" || (arm.heldBedNumber === undefined && !asking && !coming)) return [];
      if ((arm.acceptedUnitId ?? destination.unitId) !== unitId) return [];
      return [
        {
          ...pick(arm, ["state", "heldBedNumber", "withdrawnAt", "waitlistedAt", "referredAt"]),
          // A coming arm is already named by `destination.unitId` below, so nothing more is sent for it.
          ...(!coming && pick(arm, ["acceptedUnitId"])),
          destination: {
            kind: destination.kind,
            unitId,
            sex: destination.sex,
            secureBedNeeded: false,
            involuntaryBedNeeded: false,
            highAcuityNursingNeeded: false,
          },
        },
      ];
    }) as Referral["destinations"],
    ...(referral.intake &&
      risks && {
        intake: {
          catchment: { teamName: "", confirmed: false },
          reasonForReferral: "",
          legalStatus: "",
          riskFlags: [...referral.intake.riskFlags],
          medicalClearance: { cleared: false },
          triageAndRampCompleted: false,
          charts: [],
          chartsNotNeeded: true,
          additionalDocuments: false,
          referrer: { name: "", role: "", location: "", phone: "", email: "" },
        },
      }),
  } as Referral;
}

/**
 * A signed triage's risk marks and day, for the wall's risk column (D-541, audit fault 13). The stored
 * shape's other answers are filled with fixed values, never the ones chosen.
 */
const tvTriage = (record: TriageSignedRecord): TriageSignedRecord => ({
  patientId: record.patientId,
  at: record.at,
  riskFlags: [...record.riskFlags],
  by: "ward",
  urgency: "G",
  outcome: "No further action",
  legal: "nyr",
  review: "24h",
});

/** A stay booked by initials only has no other name, so the wall reads them from its booking. */
const tvBooking = (booking: PlannedAdmission): PlannedAdmission => ({
  ...pick(booking, ["id", "unitId", "state", "admissionId", "initials", "ageBand", "sex", "legalStatus"]),
  patientId: null,
  reason: PLANNED_ADMISSION_REASONS[0],
  expectedStayDays: booking.expectedStayDays,
  expectedArrivalAt: 0,
  bookedAt: 0,
  bookedBy: "",
  changedAt: null,
  changeCount: 0,
  cancelledAt: null,
  cancelReason: null,
  convertedAt: null,
});

/** The ward desk's scoped workspace, cut down to what that ward's TV views read. */
export function projectWardTvState(ward: WardFlowState, unitId: string): WardFlowState {
  const unit = ward.units.find((candidate) => candidate.id === unitId);
  // Who a row is about comes only from the shared resolver, over this ward's own copy (D-14). Everyone
  // named by a row that is kept is collected here, and no other person's record goes out.
  const people = new Set<Patient["id"]>();
  const personOf = (subject: Admission | Movement | Referral) => {
    const id = resolveSubjectPatient(subject, ward).patient?.id;
    if (id !== undefined) people.add(id);
    return id;
  };

  const stays = ward.admissions.filter((stay) => stay.unitId === unitId);
  const live = stays.filter((stay) => stay.state !== "departed");
  const liveIds = new Set(live.map((stay) => stay.id));
  const liveMovementIds = new Set(live.map((stay) => stay.movementId));
  /** Drawn on the wall: this ward's answer is awaited, it is coming here, or it brought someone here. */
  const drawn = (movement: Movement) =>
    liveMovementIds.has(movement.id) ||
    (movement.admissionId !== undefined && liveIds.has(movement.admissionId)) ||
    (movement.closure === undefined &&
      (movement.acceptedUnitId === unitId || movement.referredUnitIds.includes(unitId)));
  // A count note names the journey it came from. That journey is kept as a bare link, with no person.
  const noted = new Set(
    [...(unit?.arrivalCapacityConflicts ?? []), ...(unit?.reservationReleaseCapacityConflicts ?? [])].map(
      (row) => row.movementId,
    ),
  );
  const stayIds = new Set(stays.map((stay) => stay.id));
  const personByMovement = new Map<string, Patient["id"] | undefined>();
  const movements = ward.movements
    .filter((movement) => drawn(movement) || noted.has(movement.id))
    .map((movement) => {
      const person = drawn(movement) ? personOf(movement) : undefined;
      personByMovement.set(movement.id, person);
      const copy = tvMovement(movement, unitId, person);
      // A stay outside this copy cannot be linked to.
      if (copy.admissionId !== undefined && !stayIds.has(copy.admissionId)) delete copy.admissionId;
      return copy;
    });
  const movementById = new Map(movements.map((movement) => [movement.id, movement]));
  const movementByStay = new Map(movements.map((movement) => [movement.admissionId, movement]));

  const held = (referral: Referral) =>
    referral.destinations.some(
      (arm) =>
        arm.heldBedNumber !== undefined &&
        arm.destination.kind === "psychiatric_ward" &&
        (arm.acceptedUnitId ?? arm.destination.unitId) === unitId,
    );
  const riskReferralIds = new Set(
    [
      ...live.map((stay) => stay.referralId),
      ...ward.movements.filter((movement) => movementById.has(movement.id)).map((movement) => movement.referralId),
    ].filter((id): id is string => typeof id === "string"),
  );
  // The journeys as stored, so a referral already counted by its journey is not sent as a second ask.
  const asking = new Set(
    referralsAskingWard(
      ward.referrals,
      ward.movements.filter((movement) => movement.closure === undefined),
      unitId,
    ).map(({ referral }) => referral.id),
  );
  const coming = new Set(
    acceptedWithoutStay(unitId, ward.admissions, ward.movements, wardReferralInboxEntries(ward.referrals, unitId)).map(
      (row) => row.id,
    ),
  );
  const personByReferral = new Map<string, Patient["id"] | undefined>();
  const referrals = ward.referrals
    .filter(
      (referral) =>
        held(referral) ||
        asking.has(referral.id) ||
        coming.has(referral.id) ||
        (riskReferralIds.has(referral.id) && referral.intake !== undefined),
    )
    .map((referral) => {
      const person = personOf(referral);
      personByReferral.set(referral.id, person);
      return tvReferral(referral, unitId, person, {
        asking: asking.has(referral.id),
        coming: coming.has(referral.id),
        // Only a bed promised or a person on this ward draws the risk ticks.
        risks: held(referral) || riskReferralIds.has(referral.id),
      });
    });
  for (const movement of movements) {
    const referralId = ward.movements.find((whole) => whole.id === movement.id)?.referralId;
    // Kept only when it names the same person, so a link can never change or lose the name shown.
    const person = personByMovement.get(movement.id);
    if (referralId && person !== undefined && personByReferral.get(referralId) === person)
      movement.referralId = referralId;
  }

  const nameless = new Set<string>();
  const admissions = stays.map((stay) => {
    const departed = stay.state === "departed";
    const movement = stay.movementId === null ? movementByStay.get(stay.id) : movementById.get(stay.movementId);
    const patientId = departed ? null : ((movement && personByMovement.get(movement.id)) ?? personOf(stay) ?? null);
    if (patientId === null) nameless.add(stay.id);
    const samePerson = stay.referralId !== null && (personByReferral.get(stay.referralId) ?? null) === patientId;
    return tvAdmission(stay, {
      patientId,
      movementId: departed || !movement || stay.movementId === null ? null : stay.movementId,
      referralId: !departed && samePerson && personByReferral.has(stay.referralId!) ? stay.referralId : null,
      // The movement, then the booking, then the patient record (`stayLegalStatus`), read once here.
      plannedLegalStatus:
        departed || movement?.legalStatus
          ? undefined
          : (stay.plannedLegalStatus ??
            (ward.plannedAdmissions.some((row) => row.state === "arrived" && row.admissionId === stay.id)
              ? (stayLegalStatus(stay, ward) as Admission["plannedLegalStatus"])
              : undefined)),
    });
  });

  // The last signed triage of each person in, or coming to, one of this ward's beds.
  const inBeds = new Set(admissions.flatMap((stay) => (stay.patientId === null ? [] : [stay.patientId])));
  const triages = [...inBeds].flatMap((id) => triagesFor(ward.triages, id).slice(0, 1)).map(tvTriage);

  return {
    // The world's own clock and settings. No person, place or text.
    worldGeneration: ward.worldGeneration,
    clockOffsetMinutes: ward.clockOffsetMinutes,
    scenario: ward.scenario,
    workedExamples: ward.workedExamples,
    configuration: { ...ward.configuration },
    auditCaptureStartedAt: ward.auditCaptureStartedAt,
    // Counters the stored-state check reads against the ids below.
    referralSequence: ward.referralSequence,
    leaveBedSequence: ward.leaveBedSequence,
    frontDoorReferralSequence: ward.frontDoorReferralSequence,
    patientSequence: ward.patientSequence,
    admissionSequence: ward.admissionSequence,
    plannedAdmissionSequence: ward.plannedAdmissionSequence,
    // What the wall draws.
    units: unit ? [tvUnit(unit, new Set(movementById.keys()))] : [],
    movements,
    admissions,
    bedReleases: ward.bedReleases.filter((row) => row.unitId === unitId && stayIds.has(row.admissionId)).map(tvRelease),
    leaveBeds: ward.leaveBeds.filter((row) => row.unitId === unitId && stayIds.has(row.admissionId)).map(tvLeave),
    referrals,
    patients: ward.patients.filter((patient) => people.has(patient.id)).map(tvPatient),
    plannedAdmissions: ward.plannedAdmissions
      .filter(
        (row) =>
          row.unitId === unitId &&
          row.state === "arrived" &&
          row.initials !== null &&
          row.admissionId !== null &&
          nameless.has(row.admissionId) &&
          liveIds.has(row.admissionId),
      )
      .map(tvBooking),
    ...(triages.length > 0 && { triages }),
    // Everything else a desk holds is empty on a wall.
    auditEvents: [],
    auditReviews: [],
    auditSequence: 0,
    auditReviewSequence: 0,
    broadcastSequence: 0,
    dischargeRevisions: {},
    rejections: [],
    refreshRequests: [],
    morningRollupConfirmations: {},
    inboxAcknowledgements: {},
    inboxCompletions: {},
    inboxOwnership: {},
    inboxSnoozes: {},
    notices: [],
    repatriations: [],
    handoverSignOffs: [],
    clinicalContacts: [],
    broadcastAlerts: [],
  };
}
