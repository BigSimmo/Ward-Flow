import { dischargeStillOpen, withTransferArrivals } from "./ward-discharge-still-open";
import { registrationIsInScope } from "./ward-patient-registration";
import { communityDischargeCriteria } from "./ward-discharge-criteria";
import {
  cancelledDestinationUnit,
  officerTransportCancellationAbout,
  retainedCancellationDestination,
} from "./ward-transport-cancellation";
/**
 * **THE SCOPED WORKSPACE — what one role at one place is given to look at (role access plan,
 * sections 4, 5, 7 and 15, Josh's go 15 Oct 2026).**
 *
 * Every screen and every piece of shell chrome reads the workspace through this function once the
 * `role-access` flag is on, so a role's screens are never handed records outside its care. Hiding a
 * screen is courtesy. Not handing over the data is the control.
 *
 * Rules, in order:
 * - A statewide coordinator gets everything, unchanged (same references, no cost).
 * - Every other role starts from nothing and is given only what its scope reaches.
 * - Unresolvable records (no place this module can name) go to coordinators only. That is the
 *   opposite of the service filter's display rule (`ward-service-scope.ts` shows them to every
 *   service) on purpose: a display filter should show more, an access rule should give less.
 * - A referral is trimmed to the role's own destination line, so a ward never learns where else
 *   the person was sent (FD-23).
 * - Hand-off windows keep a sender's view of the outcome for a set time, from the clinical values
 *   module.
 * - Break glass grants add one patient's own records, read only.
 *
 * Pure and browser free: the backend applies the same function to every reply (plan PR 2).
 */
import { communityTeamOptions } from "@/components/ward-management/referrals/referral-destination-options";
import { communityTeamSlug } from "@/components/ward-management/community/community-derivations";
import { communitySenderSentence } from "@/components/ward-management/ward-referral-addressee";
import { homeTeamHeadsUps, type HomeTeamHeadsUp } from "@/components/ward-management/community/home-team-heads-up";
import { communityEpisodeTeamsOf } from "@/components/ward-management/patients/community-episode-teams";
import { CLINICAL_VALUES } from "@/components/ward-management/ward-clinical-values";
import { withWardReadmission } from "@/components/ward-management/ward-readmission-copy";
import type { Instant } from "@/components/ward-management/ward-clock";
import type { Admission, PlannedAdmission } from "@/components/ward-management/ward-admissions";
import { TYPED_TEXT_NOT_KEPT } from "@/components/ward-management/ward-flow-demo-storage-constants";
import { STAGE_TRANSITION_BLOCKERS } from "@/components/ward-management/ward-flow-reducer";
import type {
  BedRelease,
  LeaveBed,
  Movement,
  Notice,
  ReadyCounts,
  Referral,
  Unit,
} from "@/components/ward-management/ward-model";
import type { Patient } from "@/components/ward-management/ward-patients";
import { seatReplayOrder, seatStart } from "@/components/ward-management/ward/ward-bed-layout";
import { readyPartition } from "@/components/ward-management/ward-shared-ready";
import {
  edInScope,
  unitInScope,
  type PlaceLookup,
  type WardAccess,
  type WardAccessScope,
  accessIsWholeNetwork,
} from "@/components/ward-management/ward-role-access";
import { type CommunitySenderCopy, sentOutcome } from "@/components/ward-management/ward-referral-visibility";
import { NOT_RECORDED_OBSERVATION } from "@/components/ward-management/ward-observation";
import { WAITLIST_INSTEAD_OF_DECLINE_REASONS } from "@/components/ward-management/ward-legal-clock";
import {
  acceptedAddressing,
  edReviewClosedByEd,
  edStillHoldsPerson,
  referralState,
} from "@/components/ward-management/ward-referrals";
import { referralPersonInEd } from "@/components/ward-management/ward-ed-presence";
import { WARD_WITHHELD_ID } from "@/components/ward-management/ward-withheld";

// Moved to `ward-access-scope-records.ts` (F-17); re-exported so existing importers keep working.
export {
  auditDetailWardInScope,
  coordinatorRecordScope,
  scopeBroadcastAlerts,
  SMALL_NUMBER_NOT_SHOWN,
  smallNumberParts,
  smallNumberText,
} from "./ward-access-scope-records";

const NO_GRANTS: ReadonlySet<string> = new Set<string>();
/** Fixed picker vocabulary used by the team statistics join; arbitrary typed team labels stay hidden. */
const COUNT_TEAM_NAMES: ReadonlySet<string> = new Set(communityTeamOptions());
const MINUTES_PER_HOUR = 60;
const MINUTES_PER_DAY = 24 * MINUTES_PER_HOUR;

/** The parts of the workspace that hold people. Everything else (units, configuration) is place
 *  information every role may read. */
export type ScopableWorkspace = {
  readonly movements: readonly Movement[];
  readonly referrals: readonly Referral[];
  readonly patients: readonly Patient[];
  readonly admissions: readonly Admission[];
  readonly notices: readonly Notice[];
  readonly units: readonly Unit[];
  readonly edDepartments?: readonly { readonly id: string; readonly siteCode: string }[];
  /** Read only to work out the Ready counts of wards outside the desk's records (`withReadyOutOfView`). */
  readonly bedReleases?: readonly BedRelease[];
};

/** A break glass grant: one patient, read only, until a time. */
export type BreakGlassGrant = {
  readonly patientId: string;
  readonly until: Instant;
};

export type ScopeOptions = {
  readonly now: Instant;
  readonly places: PlaceLookup;
  readonly grants?: readonly BreakGlassGrant[];
};

/** What the scoped workspace adds about itself, for the screens and the tests. */
export type ScopedWorkspace<T extends ScopableWorkspace> = T & {
  /** Patients visible only through break glass, so a screen can label them read only. */
  readonly breakGlassPatientIds: ReadonlySet<string>;
  /** Stays sent as ward and dates only, so nothing hung off them (leave, a release) goes too. */
  readonly datesOnlyAdmissionIds: ReadonlySet<string>;
  /**
   * D-154: a community team desk's own patients in an emergency department now, for the Home
   * team heads-up. Present only on a community desk. Each item is the UMRN, the ED's name and the
   * time, and nothing else; the ED stay itself stays out of `movements`.
   */
  readonly communityEdArrivals?: readonly HomeTeamHeadsUp[];
  /**
   * Role desk check (29 Nov 2026, D-285): on a transport officer's desk, how many pulled beds in the
   * officer's service have no transport booked yet. A count only: the journeys themselves stay out
   * of `movements` until the sending place books them. Present only on an officer desk.
   */
  readonly officerAwaitingBooking?: number;
};

function activeGrantIds(grants: readonly BreakGlassGrant[] | undefined, now: Instant): Set<string> {
  return new Set((grants ?? []).filter((grant) => grant.until > now).map((grant) => grant.patientId));
}

/** The units a movement touches: where it was accepted and every ward it was sent to. */
function movementUnitIds(movement: Movement): string[] {
  return movement.acceptedUnitId
    ? [movement.acceptedUnitId, ...movement.referredUnitIds]
    : [...movement.referredUnitIds];
}

/**
 * Only the desk's own wards in a movement's list of wards asked, so a ward never learns which other
 * wards the person was sent to (review on PR #330). A desk that sent the movement keeps the ward it
 * was accepted for: it is where its own person is going, and the stage reads from it.
 *
 * A desk that only received the movement learns nothing about any other ward either (FD-23, D-80):
 * no other ward's decline, withdrawn request, answer, waitlist, override, gender placement or
 * escalation attempt, and no other ward's acceptance or bed. The stage itself stays, so the journey
 * still reads in order.
 */
/** Desks whose copies keep `referredBy` (item 116). Every other desk loses it. */
const REFERRED_BY_ROLES: ReadonlySet<WardAccess["role"]> = new Set(["coordinator", "ed", "admin", "executive"]);

function ownReferredUnits(movement: Movement, unitIn: (unitId: string) => boolean, sent: boolean): Movement {
  const copy = { ...movement, referredUnitIds: movement.referredUnitIds.filter(unitIn) };
  const placementIn = (unitId: string) => unitIn(unitId) || (sent && movement.acceptedUnitId === unitId);
  // Records naming one ward keep only this desk's own; records naming several keep only its own ids.
  for (const key of ["declines", "withdrawnReferrals", "unwinds", "referralAnswerHistory"] as const) {
    const items: { unitId?: string }[] | undefined = movement[key];
    if (items)
      Object.assign(copy, {
        [key]: items.filter((item) => (item.unitId === undefined ? !sent : unitIn(item.unitId))),
      });
  }
  for (const key of ["overrides", "genderPlacements"] as const) {
    const items: { unitIds: string[] }[] | undefined = movement[key];
    if (items)
      Object.assign(copy, {
        [key]: items.flatMap((item) => {
          const unitIds = item.unitIds.filter(placementIn);
          return unitIds.length || (!sent && !item.unitIds.length) ? [{ ...item, unitIds }] : [];
        }),
      });
  }
  if (movement.waitlistedUnitIds) copy.waitlistedUnitIds = movement.waitlistedUnitIds.filter(unitIn);
  const answers = [
    ...movement.declines,
    ...movement.unwinds.filter((entry) => entry.kind === "acceptance_withdrawn" && entry.unitId !== undefined),
  ];
  const hiddenAnswers = answers.filter((answer) => answer.unitId !== undefined && !unitIn(answer.unitId));
  // An answer duplicated into chronology retains its destination's privacy, including its time.
  // Explicit provenance distinguishes simultaneous identical own/foreign answers. Legacy entries
  // have only the answer's time/reason tuple; an ambiguous match is withheld conservatively.
  copy.stageChanges = movement.stageChanges.filter((change) =>
    change.unitId !== undefined
      ? unitIn(change.unitId)
      : !hiddenAnswers.some(
          (answer) => change.reason !== undefined && answer.at === change.at && answer.reason === change.reason,
        ),
  );
  if (sent) {
    // The sender's truthful escalation progress is a response sibling. Neither a contact nor a
    // reason copied into the chronology may reveal a foreign request through this record.
    delete copy.escalation;
    delete copy.escalations;
    copy.stageChanges = copy.stageChanges.map((change) => {
      if (
        change.unitId !== undefined ||
        answers.some(
          (answer) =>
            answer.unitId !== undefined &&
            unitIn(answer.unitId) &&
            answer.at === change.at &&
            answer.reason === change.reason,
        )
      )
        return change;
      const chronology = { ...change };
      delete chronology.reason;
      return chronology;
    });
  } else {
    if (movement.escalation)
      copy.escalation = { ...movement.escalation, triedUnitIds: movement.escalation.triedUnitIds.filter(unitIn) };
    if (movement.escalations)
      copy.escalations = movement.escalations.map((entry) => ({
        ...entry,
        triedUnitIds: entry.triedUnitIds.filter(unitIn),
      }));
  }
  if (movement.acceptedUnitId && !placementIn(movement.acceptedUnitId)) {
    delete copy.acceptedUnitId;
    delete copy.heldBedNumber;
    delete copy.allocatedBed;
  }
  // The expected bed time names the accepting ward and its acceptance, so it goes with them too.
  if (movement.expectedBedTime && !placementIn(movement.expectedBedTime.unitId)) delete copy.expectedBedTime;
  // The legal mismatch names the accepting ward too, so it goes with that ward's acceptance.
  if (movement.legalMismatch && !placementIn(movement.legalMismatch.unitId)) delete copy.legalMismatch;
  return copy;
}

/** Has this movement finished, and when. `undefined` while it is still open. */
function movementEndedAt(movement: Movement): Instant | undefined {
  return movement.closure?.at;
}

type Addressing = Referral["destinations"][number];

function referralDestinationUnitIds(
  referral: Referral,
  keepLine: (addressing: Addressing) => boolean = () => true,
): string[] {
  return referral.destinations.flatMap((addressing) => {
    if (!keepLine(addressing)) return [];
    const destination = addressing.destination;
    const ids: string[] = [];
    if (destination.kind === "psychiatric_ward" && destination.unitId) ids.push(destination.unitId);
    if (addressing.acceptedUnitId) ids.push(addressing.acceptedUnitId);
    return ids;
  });
}

function referralSentByWard(referral: Referral, unitIn: (unitId: string) => boolean): boolean {
  return referral.source === "psychiatric_ward" && referral.originUnitId !== undefined && unitIn(referral.originUnitId);
}

function referralIsOpen(referral: Referral): boolean {
  return referral.destinations.some(
    (addressing) => addressing.state === "queued" && addressing.withdrawnAt === undefined,
  );
}

function referralClosedAt(referral: Referral): Instant {
  return Math.max(
    referral.raisedAt,
    ...referral.destinations.map((addressing) => addressing.decidedAt ?? addressing.withdrawnAt ?? referral.raisedAt),
  );
}

function withinHandoffWindow(closedAt: Instant, now: Instant, window: number): boolean {
  return now - closedAt <= window;
}

/**
 * Keep only the destination lines a predicate allows. A referral left with none is not this role's,
 * except a sender record whose membership was already established from the full source.
 * Its call log (fix plan item 4) is trimmed with it: a call names the ward or team rung, so a
 * trimmed copy keeps only calls to the referrer and to the places on the lines it kept, or it would
 * say where else the person was referred (FD-23).
 */
function trimReferral(
  referral: Referral,
  keep: (addressing: Referral["destinations"][number]) => boolean,
  keepEmpty = false,
): Referral | undefined {
  const destinations = referral.destinations.filter(keep);
  if (destinations.length === 0 && !keepEmpty) return undefined;
  if (
    destinations.length === referral.destinations.length &&
    referral.genderPlacements === undefined &&
    referral.contactLog === undefined &&
    referral.acceptOverrides === undefined
  )
    return referral;
  const kept = new Set(destinations);
  const hidden = referral.destinations.filter((line) => !kept.has(line));
  const trimmed = withoutHiddenReassessmentCopies(referral, { ...referral, destinations }, hidden);
  const keptUnits = new Set(referralDestinationUnitIds(trimmed));
  // Placement history names wards independently of the addressing lines. A receiving desk must
  // not recover a hidden destination from that history, even when all its lines were kept.
  if (referral.genderPlacements)
    trimmed.genderPlacements = referral.genderPlacements.flatMap((placement) => {
      const unitIds = placement.unitIds.filter((id) => keptUnits.has(id));
      return unitIds.length || (!keepEmpty && !placement.unitIds.length) ? [{ ...placement, unitIds }] : [];
    });
  // R2-15-06: an override names the ward that accepted, so a desk keeps only its own wards'.
  if (referral.acceptOverrides)
    trimmed.acceptOverrides = referral.acceptOverrides.filter(
      ({ unitId }) => keptUnits.has(unitId) || destinations.some((line) => line.acceptedUnitId === unitId),
    );
  if (referral.contactLog === undefined) return trimmed;
  const keptTeams = new Set(
    destinations.flatMap((line) =>
      line.destination.kind === "community_team" ? [communityTeamSlug(line.destination.teamName)] : [],
    ),
  );
  const contactLog = referral.contactLog.filter(({ contact }) =>
    contact.kind === "psychiatric_ward"
      ? keptUnits.has(contact.unitId)
      : contact.kind === "community_team"
        ? keptTeams.has(contact.teamId)
        : true,
  );
  return { ...trimmed, contactLog };
}

function withoutHiddenReassessmentCopies(referral: Referral, copy: Referral, hidden: readonly Addressing[]): Referral {
  if (hidden.length === 0) return copy;
  // ACCEPT_REFERRAL duplicates destination reassessments onto the parent. Keep provenance
  // from the full source: hiding an arm must also hide every duplicate parent copy of its
  // entry. Unrelated common/coordinator entries remain, including their original order.
  const hiddenHistory = hidden.flatMap((line) => line.reassessmentHistory ?? []);
  const hiddenNotes = new Set<string>();
  const legacyHiddenNotes = new Set<string>();
  for (const line of hidden) {
    if (line.reassessmentNote !== undefined) {
      hiddenNotes.add(line.reassessmentNote);
      if (!(line.reassessmentHistory ?? []).some((entry) => entry.note === line.reassessmentNote))
        legacyHiddenNotes.add(line.reassessmentNote);
    }
    for (const entry of line.reassessmentHistory ?? []) if (entry.note !== undefined) hiddenNotes.add(entry.note);
  }
  const reassessmentHistory = referral.reassessmentHistory?.filter(
    (entry) =>
      !(entry.note !== undefined && legacyHiddenNotes.has(entry.note)) &&
      !hiddenHistory.some(
        (origin) =>
          entry.at === origin.at &&
          entry.by === origin.by &&
          entry.note === origin.note &&
          entry.clinicalUpdate === origin.clinicalUpdate &&
          entry.clearanceUpdated === origin.clearanceUpdated &&
          entry.urgency === origin.urgency &&
          entry.highAcuity === origin.highAcuity,
      ),
  );
  // Legacy loose arm notes and the loose parent latest note have no author/time tuple.
  // Omit matching parent text conservatively; permitted arms themselves stay unchanged.
  // Never guess an allowed origin or manufacture a replacement from an older entry.
  const { reassessmentNote, ...parent } = copy;
  return {
    ...parent,
    ...(reassessmentHistory === undefined ? {} : { reassessmentHistory }),
    ...(reassessmentNote !== undefined && !hiddenNotes.has(reassessmentNote) ? { reassessmentNote } : {}),
  };
}

/** Sender membership and handoff windows are decided from the full source before this copy.
 * Own receiving arms remain available to a mixed ward/site desk. Of the foreign arms only the
 * actual primary acceptance survives; community follow-up cannot settle an open bed question. */
function senderReferralCopy(referral: Referral, ownLine: (addressing: Addressing) => boolean): Referral {
  const primary = referralState(referral) === "accepted" ? acceptedAddressing(referral) : undefined;
  const hidden = referral.destinations.filter((line) => line !== primary && !ownLine(line));
  const destinations = referral.destinations.flatMap((line) => {
    if (line !== primary && !ownLine(line)) return [];
    if (
      line === primary &&
      line.destination.kind === "psychiatric_ward" &&
      line.acceptedUnitId !== undefined &&
      line.destination.unitId !== undefined &&
      line.destination.unitId !== line.acceptedUnitId
    ) {
      const destination = { ...line.destination };
      delete destination.unitId;
      return [{ ...line, destination }];
    }
    return [line];
  });
  const copy = trimReferral({ ...referral, destinations }, () => true, true)!;
  return withoutHiddenReassessmentCopies(referral, copy, hidden);
}

/** A destination-ending closure must not disclose a team absent from this desk's referral copy.
 * The producer records the actual follow-up referral, which can differ from movement.referralId.
 * Without that provenance, legacy free text cannot safely identify its permitted destination. */
function destinationClosureCopy(movement: Movement, source: readonly Referral[], shown: readonly Referral[]): Movement {
  const closure = movement.closure;
  if (!closure || movement.edOutcome !== "for_community_follow_up") return movement;
  const referral = closure.referralId === undefined ? undefined : source.find((row) => row.id === closure.referralId);
  const visible = referral === undefined ? undefined : shown.find((row) => row.id === referral.id);
  const teams = referral?.destinations.filter((line) => line.destination.kind === "community_team") ?? [];
  // A referral with several community arms does not identify which arm supplied free text.
  // Preserve it only when every possible source arm is present on the permitted copy.
  const permitted = teams.length > 0 && teams.every((line) => visible?.destinations.includes(line));
  if (permitted) return movement;
  const projected = { ...closure, reason: "" };
  delete projected.referralId;
  return { ...movement, closure: projected };
}

/**
 * Is a destination line still the desk's business: open, or decided inside the hand-off window. A
 * line decided longer ago no longer brings its person to the desk (review on PR #330), the same
 * window that ends a finished movement.
 */
function lineIsCurrent(referral: Referral, addressing: Addressing, now: Instant, window: number): boolean {
  return addressing.state === "queued" || now - (addressing.decidedAt ?? referral.raisedAt) <= window;
}

const ENGINE_BLOCKERS: ReadonlySet<string> = new Set(Object.values(STAGE_TRANSITION_BLOCKERS));

/** What a collection reads beyond the always present fields, copied only when recorded. */
const COLLECTION_FIELDS = [
  "patientId",
  "referralId",
  "transportNeed",
  "gender",
  "legalForm",
  "acceptedUnitId",
  "acceptedAt",
  "heldBedNumber",
  "allocatedBed",
  "closure",
  "admissionId",
  "examination",
  "pullExpiresAt",
  "plannedMoveAt",
  "arrivalMode",
  "arrivalDetails",
  "arrivalException",
  "arrivalTimeCheck",
  "medicalClearance",
  "uploadedForms",
] as const satisfies readonly (keyof Movement)[];

/**
 * An open transport job with only what a collection needs (role access plan, Josh's yes 15 Oct
 * 2026): who, from where, to which ward, legal status, safety and the job itself. Built field by
 * field, never spread, so no diagnosis, decline, referral answer, override, owner or change history
 * reaches the officer. The required histories it never reads are empty, and only cancelled
 * transports are kept from the unwind trail.
 */
function collectionMovement(
  movement: Movement,
  referral: Referral | undefined,
  fromUnitId: string | undefined,
  inService: ReturnType<typeof officerJobInService>,
  unitInService: (unitId: string) => boolean,
): Movement {
  const trimmed: Record<string, unknown> = {
    id: movement.id,
    ...(movement.originUnitId === undefined
      ? { originEdId: movement.originEdId }
      : { originUnitId: movement.originUnitId }),
    ...(movement.sendingWardLeftAt === undefined ? {} : { sendingWardLeftAt: movement.sendingWardLeftAt }),
    openedAt: movement.openedAt,
    flaggedUrgent: movement.flaggedUrgent,
    urgency: movement.urgency,
    cohort: movement.cohort,
    security: movement.security,
    sex: movement.sex,
    observation: movement.observation,
    highAcuity: movement.highAcuity,
    legalStatus: movement.legalStatus,
    stage: movement.stage,
    owner: "",
    referredUnitIds: [],
    declines: [],
    statusChanges: [],
    urgencyChanges: [],
    overrides: [],
    withdrawnReferrals: [],
    stageChanges: [],
    unwinds: movement.unwinds.flatMap((unwind, index) => {
      if (unwind.kind !== "transport_cancelled") return [];
      const destinationUnitId = cancelledDestinationUnit(movement.unwinds, index);
      if (!inService(movement, { destinationUnitId })) return [];
      return [
        {
          ...countFields(unwind, ["kind", "at", "by", "reason", "transportId", "cadNumber"]),
          ...(destinationUnitId !== undefined && unitInService(destinationUnitId) && { unitId: destinationUnitId }),
        },
      ];
    }),
    // The officer reads the blocker only to spot the engine's own sentences. A person's typed
    // blocker note is not a collection field (review on PR #345).
    blocker: ENGINE_BLOCKERS.has(movement.blocker) ? movement.blocker : "",
  };
  for (const field of COLLECTION_FIELDS) if (movement[field] !== undefined) trimmed[field] = movement[field];
  if (movement.transport !== undefined) {
    const transport = { ...movement.transport };
    delete transport.cancelledDestinationUnitId;
    trimmed.transport = transport;
  }
  // A second pass over the officer copy has no referrals or stays, so keep what the first found (PR #637).
  const flags = referral?.intake?.riskFlags ?? movement.collectionRiskFlags;
  if (flags?.length) trimmed.collectionRiskFlags = [...flags];
  if (movement.patientId === undefined && referral?.patientId !== undefined) trimmed.patientId = referral.patientId;
  // WT-01 follow-up (walk-through rerun, 27 Oct 2026): the officer is given no referrals, so a
  // referral link here can never resolve, and the patient resolver rightly names nobody through a
  // link it cannot follow. The person rides on `patientId` instead.
  delete trimmed.referralId;
  const from = fromUnitId ?? movement.collectionFromUnitId;
  if (from !== undefined) trimmed.collectionFromUnitId = from;
  return trimmed as Movement;
}

/** Copy only reviewed count fields. New fields, including nested narrative, are withheld by default. */
function countFields<T extends object, K extends keyof T>(record: T, keys: readonly K[]): Pick<T, K> {
  const result = {} as Pick<T, K>;
  for (const key of keys) if (Object.hasOwn(record, key)) result[key] = record[key];
  return result;
}

/** Operational codes, joins and times only; author names and clinical narrative are not count inputs. */
function countsOnlyMovement(movement: Movement): Movement {
  return {
    ...countFields(movement, [
      "id",
      "patientId",
      "originEdId",
      "originUnitId",
      "sendingWardLeftAt",
      "openedAt",
      // Item 2 (30 Nov 2026 rulings): without it a scoped count would read the raise time as arrival.
      "edArrivalNotRecorded",
      "requestedAt",
      "referralId",
      "flaggedUrgent",
      "urgency",
      "atsCategory",
      "cohort",
      "security",
      "sex",
      "homeRegion",
      "gender",
      "observation",
      "highAcuity",
      "legalStatus",
      "stage",
      "referredUnitIds",
      // Unit codes only. The weekly "on wait lists now" count reads them, so a count-only copy needs them.
      "waitlistedUnitIds",
      "acceptedUnitId",
      "heldBedNumber",
      "referredAt",
      "referralDecisionOpenedAt",
      "acceptedAt",
      "edOutcome",
      "leftDepartmentAt",
      "formedAt",
      "legalFormReceivedAt",
      "legalFormReceivedTyped",
      "arrivalMode",
      // Item 116: a fixed code, counted without names.
      "referredBy",
      "pullExpiresAt",
      "plannedMoveAt",
      "admissionId",
      "sourceAdmissionId",
      "arrivalLateNotifiedAt",
      "examRevoked",
    ]),
    owner: "",
    blocker: "",
    statusChanges: movement.statusChanges.map((change) => ({
      ...countFields(change, ["at", "from", "to", "reason"]),
      by: "",
    })),
    urgencyChanges: movement.urgencyChanges.map((change) => ({
      ...countFields(change, ["at", "from", "to", "reason"]),
      by: "",
    })),
    overrides: movement.overrides.map((override) => ({
      ...countFields(override, ["at", "reason", "unitIds", "numConsulted", "gate"]),
      by: "",
    })),
    declines: movement.declines.map((decline) => countFields(decline, ["unitId", "at", "reason"])),
    withdrawnReferrals: movement.withdrawnReferrals.map((withdrawal) =>
      countFields(withdrawal, ["unitId", "at", "reason", "detail"]),
    ),
    stageChanges: movement.stageChanges.map((change) => ({ ...countFields(change, ["at", "from", "to"]), by: "" })),
    unwinds: movement.unwinds.map((unwind) => ({
      ...countFields(unwind, ["at", "kind", "transportId", "unitId"]),
      by: "",
      reason: "",
    })),
    ...(movement.referralAnswerHistory && {
      referralAnswerHistory: movement.referralAnswerHistory.map((answer) =>
        countFields(answer, ["unitId", "at", "answer"]),
      ),
    }),
    ...(movement.closure && { closure: { at: movement.closure.at, outcome: movement.closure.outcome, reason: "" } }),
    ...(movement.transport && {
      transport: countFields(movement.transport, [
        "id",
        "provider",
        "escortRequired",
        "escortType",
        "transportLegalStatus",
        "estimatedAt",
        "acceptedAt",
        "enRouteAt",
        "collectedAt",
        "arrivedAt",
        "cancelledAt",
        "stoppedAt",
        "needed",
      ]),
    }),
    ...(movement.legalForm && {
      legalForm: {
        ...countFields(movement.legalForm, ["code", "kind", "region", "dueAt"]),
        ...(movement.legalForm.continuedBy && {
          continuedBy: countFields(movement.legalForm.continuedBy, [
            "code",
            "startedAt",
            "recordedAt",
            "by",
            "continuedFormDueAt",
          ]),
        }),
      },
    }),
    ...(movement.medicalClearance && { medicalClearance: countFields(movement.medicalClearance, ["cleared", "at"]) }),
    ...(movement.medicalDeterioration && {
      medicalDeterioration: countFields(movement.medicalDeterioration, ["at", "by", "resumedAt"]),
    }),
    ...(movement.examination && { examination: countFields(movement.examination, ["at", "outcome"]) }),
  };
}

/** A referral with only count inputs, including an explicit projection of each destination line. */
function countsOnlyReferral(referral: Referral): Referral {
  return {
    ...countFields(referral, [
      "id",
      "patientId",
      "ageBand",
      "homeRegion",
      "source",
      "originUnitId",
      "raisedAt",
      "urgency",
      "atsCategory",
      "originSiteCode",
      "transportNeeded",
      "triagedAt",
      "inDepartmentAt",
    ]),
    history: "",
    suburb: { kind: "unknown", reason: "not_known" },
    destinations: referral.destinations.map((line) => ({
      ...countFields(line, [
        "state",
        "waitlistedAt",
        "referredAt",
        "decidedAt",
        "declineReason",
        "acceptOverrideReason",
        "acceptedUnitId",
        "withdrawnAt",
        "withdrawalReason",
        "heldBedNumber",
      ]),
      destination:
        line.destination.kind === "community_team"
          ? {
              kind: "community_team",
              teamName: COUNT_TEAM_NAMES.has(line.destination.teamName) ? line.destination.teamName : "",
            }
          : line.destination.kind === "emergency_department"
            ? countFields(line.destination, ["kind", "edId", "purpose"])
            : countFields(line.destination, [
                "kind",
                "unitId",
                "sex",
                "gender",
                "secureBedNeeded",
                "involuntaryBedNeeded",
                "highAcuityNursingNeeded",
              ]),
    })),
    ...(referral.medicalClearance && { medicalClearance: countFields(referral.medicalClearance, ["cleared", "at"]) }),
  };
}

function countsOnlyAdmission(admission: Admission): Admission {
  return {
    ...countFields(admission, [
      "id",
      "unitId",
      "patientId",
      "referralId",
      "movementId",
      "observation",
      "highAcuity",
      "sex",
      "gender",
      "homeRegion",
      "bedKind",
      "bedNumber",
      "state",
      "pulledAt",
      "arrivedAt",
      "awayAtEmergencyDepartmentSince",
      "expectedDischargeAt",
      "dischargeDateMoves",
      "dischargeDateSetAt",
      "dischargeDateSetBy",
      "dischargeConfirmedAt",
      "dischargeConfirmedBy",
      "blockReason",
      "leavingDestination",
      "leftAt",
      "dischargeBarrier",
      "clinicallyReadySince",
      "delayedDischargeReason",
      "delayedDischargeOwner",
      "delayedDischargeChaseBy",
      "endedDischargeDelays",
      "stepDownCandidate",
      // Redacted to counts and tick times below, after grant expansion (#403).
      "dischargeCriteria",
    ]),
    tentativeDiagnosis: null,
    followUp: admission.followUp
      ? { state: admission.followUp.state, recordedAt: admission.followUp.recordedAt, recordedBy: "" }
      : null,
  };
}

/** Capacity selectors need release/leave facts, never the names recorded alongside them. */
export function countsOnlyBedRelease(release: BedRelease): BedRelease {
  return {
    ...countFields(release, [
      "id",
      "unitId",
      "admissionId",
      "state",
      "expectedAt",
      "waitingOn",
      "blocker",
      "preparing",
      "preparationNote",
      "confirmedAt",
      "lastClearedBlockReason",
    ]),
    blockedBy: null,
    confirmedBy: "",
  };
}

export function countsOnlyLeaveBed(leave: LeaveBed): LeaveBed {
  return {
    ...countFields(leave, ["id", "unitId", "admissionId", "expectedReturn", "confirmedAt", "kind", "openWarningAt"]),
    confirmedBy: "",
  };
}

/**
 * A booking as forecast input only (Josh, 27 Oct 2026): the ward, dates, legal status and age group
 * the bed forecasts read, never who is coming. The person is the device copy's placeholder, so the
 * row still passes the stored-state check, which needs a patient or initials.
 */
export function countsOnlyPlannedAdmission(booking: PlannedAdmission): PlannedAdmission {
  return {
    ...countFields(booking, [
      "id",
      "reason",
      "unitId",
      "expectedArrivalAt",
      "arrivalTimeNotKnown",
      "expectedStayDays",
      "legalStatus",
      "ageBand",
      "sex",
      "state",
      "bookedAt",
      "changedAt",
      "changeCount",
      "cancelledAt",
      "cancelReason",
      "convertedAt",
      "admissionId",
    ]),
    patientId: null,
    initials: TYPED_TEXT_NOT_KEPT,
    bookedBy: "",
  };
}

/**
 * One key for a community team's spellings, so a desk named "Midland" finds patients whose
 * catchment team is "Midland Community Team" (review on PR #330). An empty name matches nothing.
 */
export function communityTeamKey(name: string | undefined): string {
  return (name ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/gu, " ")
    .trim()
    .replace(/ community team$/u, "");
}

/**
 * Whether a job belongs to the officer's own health service (D-80 item 7): it leaves from an ED or
 * ward of the service, or goes to one. An officer with no service (the local demo desk) has every job.
 * Exported for the phone alert that tells an officer a job was cancelled or stopped (L17-3), which
 * reads the whole record because the officer's own copy drops closed journeys.
 */
export function officerJobInService(
  workspace: ScopableWorkspace,
  scope: WardAccessScope,
  places: PlaceLookup,
): (movement: Movement, endedJob?: { readonly destinationUnitId?: string }) => boolean {
  const service = scope.kind === "jobs" ? scope.service : undefined;
  if (service === undefined) return () => true;
  const admissionUnits = new Map(workspace.admissions.map((admission) => [admission.id, admission.unitId]));
  const unitIn = (unitId: string | undefined) => unitId !== undefined && places.unitService(unitId) === service;
  return (movement, endedJob) =>
    (movement.originEdId !== undefined && places.edService(movement.originEdId) === service) ||
    unitIn(endedJob === undefined ? movement.acceptedUnitId : endedJob.destinationUnitId) ||
    (movement.sourceAdmissionId !== undefined && unitIn(admissionUnits.get(movement.sourceAdmissionId))) ||
    unitIn(movement.originUnitId) ||
    unitIn(movement.collectionFromUnitId);
}

/** A legacy notice without its own destination may join one unambiguous cancellation at that time. */
function legacyNoticeDestination(movement: Movement, at: Instant): string | undefined {
  const destinations = new Map<string, string | undefined>();
  for (const [index, unwind] of movement.unwinds.entries())
    if (unwind.kind === "transport_cancelled" && unwind.at === at && unwind.transportId)
      destinations.set(unwind.transportId, cancelledDestinationUnit(movement.unwinds, index));
  const job = movement.transport;
  if (job?.cancelledAt === at)
    destinations.set(job.id, destinations.get(job.id) ?? retainedCancellationDestination(movement));
  return destinations.size === 1 ? destinations.values().next().value : undefined;
}

function officerNotices(
  notices: readonly Notice[],
  workspace: ScopableWorkspace,
  scope: WardAccessScope,
  places: PlaceLookup,
): Notice[] {
  if (scope.kind !== "jobs" || scope.service === undefined) return [...notices];
  const { service } = scope;
  const inService = officerJobInService(workspace, scope, places);
  const movements = new Map(workspace.movements.map((movement) => [movement.id, movement]));
  return notices.flatMap((notice) => {
    const { movementId, unitId, transportCancellation } = notice.about;
    const movement = movementId === undefined ? undefined : movements.get(movementId);
    if (notice.kind !== "transport_cancelled_officer" && notice.kind !== "transport_stopped_officer")
      return movement === undefined || inService(movement) ? [notice] : [];
    const route =
      transportCancellation ??
      (movement
        ? officerTransportCancellationAbout(
            movement,
            workspace.admissions,
            unitId ?? legacyNoticeDestination(movement, notice.raisedAt),
          ).transportCancellation
        : { destinationUnitId: unitId });
    const originEdId = route?.originEdId;
    const sourceUnitId = route?.sourceUnitId;
    const destinationUnitId = route?.destinationUnitId;
    const ownRoute = {
      ...(originEdId !== undefined && places.edService(originEdId) === service && { originEdId }),
      ...(sourceUnitId !== undefined && places.unitService(sourceUnitId) === service && { sourceUnitId }),
      ...(destinationUnitId !== undefined &&
        places.unitService(destinationUnitId) === service && { destinationUnitId }),
    };
    if (Object.keys(ownRoute).length === 0) return [];
    // Carry only this service's place on the copy, so another pass need not hold the closed movement.
    const about = { ...notice.about, transportCancellation: ownRoute };
    if (unitId !== undefined && places.unitService(unitId) !== service) delete about.unitId;
    return [{ ...notice, about }];
  });
}

/**
 * A pulled bed with no transport booked yet: the journeys `bookTransportBlockedReason` lets a
 * sending place book (a bed pulled or at handover, no job), kept here so the scope reads no screen
 * module. A diverted journey is `moving`, so it is never counted.
 */
function awaitsTransportBooking(movement: Movement): boolean {
  return (movement.stage === "pulled" || movement.stage === "handover_ready") && movement.transport === undefined;
}

/** A patient with only what a transport officer needs: who to collect and how to keep them safe. */
function officerPatient(patient: Patient): Patient {
  return {
    id: patient.id,
    umrn: "",
    givenName: patient.givenName,
    familyName: patient.familyName,
    dateOfBirth: patient.dateOfBirth,
    ...(patient.preferredName === undefined ? {} : { preferredName: patient.preferredName }),
    ...(patient.gender === undefined ? {} : { gender: patient.gender }),
    ...(patient.sex === undefined ? {} : { sex: patient.sex }),
    ...(patient.interpreterLanguage === undefined ? {} : { interpreterLanguage: patient.interpreterLanguage }),
    ...(patient.legalStatus === undefined ? {} : { legalStatus: patient.legalStatus }),
  } as Patient;
}

/** A patient with no identity at all, for counts. */
function anonymousPatient(patient: Patient): Patient {
  return {
    id: patient.id,
    umrn: "",
    givenName: "Hidden",
    familyName: "",
    // Year only: a full birth date can identify someone even without a name (review on PR #330).
    dateOfBirth: `${patient.dateOfBirth.slice(0, 4)}-01-01`,
    ...(patient.sex === undefined ? {} : { sex: patient.sex }),
    ...(patient.gender === undefined ? {} : { gender: patient.gender }),
    ...(patient.legalStatus === undefined ? {} : { legalStatus: patient.legalStatus }),
  } as Patient;
}

/**
 * An admission with ward and dates only, for a community team watching its catchment client. Built
 * field by field, never spread, so nothing clinical (diagnosis, care journey, blockers, absence,
 * follow-up detail, the referral and movement joins) reaches the team (review on PR #330).
 */
function datesOnlyAdmission(admission: Admission): Admission {
  return {
    id: admission.id,
    unitId: admission.unitId,
    patientId: admission.patientId,
    sex: admission.sex,
    state: admission.state,
    pulledAt: admission.pulledAt,
    arrivedAt: admission.arrivedAt,
    expectedDischargeAt: admission.expectedDischargeAt,
    dischargeConfirmedAt: admission.dischargeConfirmedAt,
    leftAt: admission.leftAt,
    leavingDestination: admission.leavingDestination,
    // Hidden from this desk, so the level is not shown as General (root-cause fix 3.5).
    observation: NOT_RECORDED_OBSERVATION,
    highAcuity: false,
    referralId: null,
    movementId: null,
    homeRegion: null,
    tentativeDiagnosis: null,
    awayAtEmergencyDepartmentSince: null,
    dischargeDateMoves: 0,
    dischargeDateSetAt: null,
    dischargeDateSetBy: null,
    dischargeConfirmedBy: null,
    blockReason: null,
    followUp: null,
  };
}

/**
 * REG-174 (Josh: "Dates-only list. They see that the person is in hospital and the dates. No ward or
 * clinical detail."). A stay the team knows of only because the person lives in its catchment: the
 * ward and where they left to go stay on the server.
 */
function catchmentAdmission(admission: Admission): Admission {
  return { ...datesOnlyAdmission(admission), unitId: WARD_WITHHELD_ID, leavingDestination: null };
}

/** The same person's registration without its legal and care planning facts (REG-174). */
function catchmentPatient(patient: Patient): Patient {
  const copy = { ...patient };
  delete copy.legalStatus;
  delete copy.communityTreatmentOrder;
  delete copy.carePlans;
  delete copy.tribunalHearing;
  delete copy.culturalSupportRequested;
  delete copy.advanceHealthDirective;
  delete copy.enduringGuardian;
  return copy;
}

/**
 * D-657 item 3: a journey the community team only sent. It names no ward, so the wards kept beside a
 * booking, a cancelled job and a turnaround flag go too. `placeId` stays: it is the team that booked.
 */
function communitySenderMovement(movement: Movement): Movement {
  const copy = ownReferredUnits(movement, () => false, false);
  delete copy.turnaroundPriority;
  delete copy.collectionFromUnitId;
  if (copy.transport) {
    const { cancelledDestinationUnitId: _destination, ...transport } = copy.transport;
    void _destination;
    copy.transport = transport;
    if (transport.bookedBy) {
      const { unitId: _bookingWard, ...bookedBy } = transport.bookedBy;
      void _bookingWard;
      copy.transport.bookedBy = bookedBy;
    }
  }
  return copy;
}

/**
 * D-657 item 3: a notice about a referral the community team only sent says what happened, with no
 * ward and no reason. The stored sentence names both, so it is replaced, never edited down.
 */
function communitySenderNotice(notice: Notice): Notice {
  const { unitId: _ward, ...about } = notice.about;
  void _ward;
  return { ...notice, about, sentence: communitySenderSentence(notice.kind, notice.sentence) };
}

function noticeInScope(notice: Notice, access: WardAccess, places: PlaceLookup): boolean {
  if (notice.to.role !== access.role) return false;
  const placeId = notice.to.placeId;
  if (placeId === undefined) return access.scope.kind === "statewide" || access.scope.kind === "jobs";
  const scope = access.scope;
  switch (scope.kind) {
    case "statewide":
      return true;
    case "service":
      return places.unitService(placeId) === scope.service || places.edService(placeId) === scope.service;
    case "ward":
      return scope.unitIds.includes(placeId);
    case "ed":
      return scope.edId === placeId;
    case "team":
      return placeId === scope.teamName || placeId === places.teamSlug(scope.teamName);
    case "site":
      return places.unitSiteCode(placeId) === scope.siteCode || places.edSiteCode(placeId) === scope.siteCode;
    case "jobs":
      return true;
    // A ward TV has no inbox (D-772).
    case "tv":
      return false;
  }
}

/**
 * Q26 (D-657): a referral as the community team that sent it may read it: what happened and when.
 * A ward line keeps its state and dates, and loses the ward, its bed, its reasons and its notes. The
 * outcome is worked out here, because the journey it comes from is trimmed too.
 */
function communitySenderReferral(
  referral: Referral,
  movements: readonly Movement[],
  own: OwnLine,
): CommunitySenderCopy {
  // The parent copy of a hidden line's reassessments, its placement history and its calls go too.
  const keptLines = trimReferral(referral, own, true) ?? referral;
  const copy: CommunitySenderCopy = {
    ...keptLines,
    sentOutcome: sentOutcome(referral, movements),
    destinations: referral.destinations.map((line) => {
      if (own(line)) return line;
      const kept = { ...line };
      for (const key of HIDDEN_FROM_COMMUNITY_SENDER) delete kept[key];
      if (kept.destination.kind === "psychiatric_ward") {
        const destination = { ...kept.destination };
        delete destination.unitId;
        kept.destination = destination;
      }
      return kept;
    }),
  };
  // Ward ids sit in the reassessments and placements of an older copy too, so none is kept.
  if (!referral.destinations.some(own)) delete copy.genderPlacements;
  return copy;
}

type OwnLine = (addressing: Addressing) => boolean;

const HIDDEN_FROM_COMMUNITY_SENDER = [
  "declineReason",
  "acceptOverrideReason",
  "acceptedUnitId",
  "heldBedNumber",
  "reassessmentHistory",
  "reassessmentNote",
  "commitments",
  "decidedBy",
] as const satisfies readonly (keyof Addressing)[];

const KEPT_ON_ED_COPY: readonly string[] = WAITLIST_INSTEAD_OF_DECLINE_REASONS;

/** A movement on an ED's copy: each ward's decline without its reason, unless it waitlisted. */
function edMovementCopy(movement: Movement): Movement {
  const hidden = movement.declines.filter(
    (decline) => decline.reason !== undefined && !KEPT_ON_ED_COPY.includes(decline.reason),
  );
  if (hidden.length === 0) return movement;
  return {
    ...movement,
    declines: movement.declines.map(({ reason, ...decline }) =>
      reason !== undefined && KEPT_ON_ED_COPY.includes(reason) ? { ...decline, reason } : decline,
    ),
    // The reducer also records the decline reason on the stage change it appends.
    stageChanges: movement.stageChanges.map(({ reason, ...change }) =>
      reason !== undefined && hidden.some((decline) => decline.at === change.at && decline.reason === reason)
        ? change
        : { ...change, ...(reason === undefined ? {} : { reason }) },
    ),
  };
}

/** The reducer's decline notices end in "(reason).", so an ED's copy drops that bracket. */
function edNoticeCopy(notice: Notice): Notice {
  if (notice.kind !== "referral_declined") return notice;
  if (notice.about.referralId !== undefined && !notice.sentence.startsWith("psychiatric ward declined")) return notice;
  return { ...notice, sentence: notice.sentence.replace(/\s*\([^()]*\)(\.?)$/, "$1") };
}

/** A referral on an ED's copy: a ward's answer without its decline reason. */
function edReferralCopy(referral: Referral): Referral {
  if (
    !referral.destinations.some(
      (line) => line.destination.kind === "psychiatric_ward" && line.declineReason !== undefined,
    )
  )
    return referral;
  return {
    ...referral,
    destinations: referral.destinations.map(({ declineReason, ...line }) =>
      declineReason === undefined || line.destination.kind === "psychiatric_ward" ? line : { ...line, declineReason },
    ),
  };
}

/** Desks sent their own wards' stays, releases and named holds whole; every other desk is sent none. */
const WHOLE_OWN_WARD_ROLES: ReadonlySet<WardAccess["role"]> = new Set([
  "coordinator",
  "executive",
  "bed_manager",
  "ward",
]);

/**
 * Josh, 14 Nov 2026 ("all screens align"; Demo-Rules-RV2-17): "Beds ready now" read 24 on the ED,
 * community and Transport desks and 23 on the coordinator's, because those desks are not sent the
 * bed being made ready (a released stay's record) or other desks' named holds and pulls, so the
 * one rule (`readyPartition`) ran on less. Each ward whose records the desk is not sent now carries
 * its partition, worked out here from the whole workspace: seven counts, nothing about a person or
 * a record. The desk's own wards are left to its own records, so its own changes show at once.
 */
function withReadyOutOfView(
  units: readonly Unit[],
  whole: ScopableWorkspace,
  wholeRecordsSent: (unitId: string) => boolean,
): readonly Unit[] {
  const releases = whole.bedReleases;
  if (releases === undefined) return units;
  const holds = [...whole.movements, ...whole.referrals];
  return units.map((unit) => {
    if (wholeRecordsSent(unit.id)) return unit;
    const counts = readyPartition(unit, whole.admissions, releases, holds);
    const staysOnly = readyPartition(unit, whole.admissions, releases, []);
    // The same object while the counts hold, so a desk's steady lists do not redraw every ward.
    const before = readyOutOfViewCopies.get(unit);
    if (
      before?.readyOutOfView &&
      before.readyOutOfViewStaysOnly &&
      sameReadyCounts(before.readyOutOfView, counts) &&
      sameReadyCounts(before.readyOutOfViewStaysOnly, staysOnly)
    )
      return before;
    const copy = { ...unit, readyOutOfView: counts, readyOutOfViewStaysOnly: staysOnly };
    readyOutOfViewCopies.set(unit, copy);
    return copy;
  });
}

const readyOutOfViewCopies = new WeakMap<Unit, Unit>();

function sameReadyCounts(a: ReadyCounts, b: ReadyCounts): boolean {
  return (Object.keys(a) as (keyof ReadyCounts)[]).every((key) => a[key] === b[key]);
}

/**
 * F-150 (audit G FS-4): a ward's bed numbers come from replaying all its stays (`wardStaySeats`).
 * A desk not sent some of an own ward's stays (a ward desk drops a departed stay after its hand-off
 * window) replayed fewer stays, so Dabakarn's beds 10, 11 and 12 read 12, 10 and 11 on the ward
 * desk. Each own ward now carries those stays as seat history: bed times only, under a stand-in id,
 * so nothing names the stay or the person. The replay breaks a tie on time by id, so each stand-in
 * is the id of the stay it follows in the replay order (or none), then a NUL and its rank: it sorts
 * exactly where the real id would among everything the desk replays.
 */
function withSeatHistory(
  units: readonly Unit[],
  whole: readonly Admission[],
  sent: readonly Admission[],
  unitIn: (unitId: string) => boolean,
): readonly Unit[] {
  const sentIds = new Set(sent.map((admission) => admission.id));
  return units.map((unit) => {
    const stays = whole.filter((stay) => stay.unitId === unit.id && stay.state !== "waitlisted");
    if (!unitIn(unit.id) || stays.every((stay) => sentIds.has(stay.id))) return unit;
    // The released pull spans replay as `released:<id>` on every desk (`wardStaySeats`).
    const order: { start: number; id: string; stay?: Admission }[] = [
      ...stays.map((stay) => ({ start: seatStart(stay), id: stay.id, stay: sentIds.has(stay.id) ? undefined : stay })),
      ...(unit.releasedPullSpans ?? []).map((span) => ({ start: span.pulledAt, id: `released:${span.admissionId}` })),
    ].sort(seatReplayOrder);
    let before = "";
    const seatHistoryStays = order.flatMap(({ start, id, stay }, rank) => {
      if (rank > 0 && order[rank - 1].start !== start) before = "";
      if (stay === undefined) {
        before = id;
        return [];
      }
      const { state, pulledAt, arrivedAt, leftAt, bedKind, bedNumber } = stay;
      return [
        {
          id: `${before}\u0000${String(rank).padStart(6, "0")}`,
          state,
          pulledAt,
          arrivedAt,
          leftAt,
          // No key for an absent value: the shared state check refuses one set to undefined.
          ...(bedKind !== undefined && { bedKind }),
          ...(bedNumber !== undefined && { bedNumber }),
        },
      ];
    });
    return { ...unit, seatHistoryStays };
  });
}

/**
 * The workspace one role at one place may see. Returns the input itself, untouched, for a
 * statewide coordinator, so the whole view costs nothing.
 */
export function scopeWorkspace<T extends ScopableWorkspace>(
  workspace: T,
  access: WardAccess,
  options: ScopeOptions,
): ScopedWorkspace<T> {
  const { now, places } = options;
  const grantIds = activeGrantIds(access.role === "executive" ? undefined : options.grants, now);
  if (accessIsWholeNetwork(access))
    return { ...workspace, breakGlassPatientIds: NO_GRANTS, datesOnlyAdmissionIds: NO_GRANTS };

  const scope = access.scope;
  const unitIn = (unitId: string) => unitInScope(scope, unitId, places);
  // D-76: a journey from a community team is in no ED's scope.
  const edIn = (edId: string | undefined) => edId !== undefined && edInScope(scope, edId, places);
  const siteCodesInScope = new Set<string>();
  for (const unit of workspace.units) if (unitIn(unit.id)) siteCodesInScope.add(unit.siteCode);
  for (const ed of workspace.edDepartments ?? []) if (edIn(ed.id)) siteCodesInScope.add(ed.siteCode);
  if (scope.kind === "site") siteCodesInScope.add(scope.siteCode);
  if (scope.kind === "ed") {
    const edSite = places.edSiteCode(scope.edId);
    if (edSite) siteCodesInScope.add(edSite);
  }
  // A service desk also owns sites with only an ED (no ward to read the service from), so the
  // registry names their service (review on PR #365).
  const siteIn = (siteCode: string | undefined) =>
    siteCode !== undefined &&
    (siteCodesInScope.has(siteCode) || (scope.kind === "service" && places.siteService?.(siteCode) === scope.service));
  const edWindow = CLINICAL_VALUES.edHandoffWindow.value * MINUTES_PER_HOUR;
  const wardWindow = CLINICAL_VALUES.wardHandoffWindow.value * MINUTES_PER_DAY;

  let movements: Movement[] = [];
  let referrals: Referral[] = [];
  let admissions: Admission[] = [];
  const datesOnlyAdmissionIds = new Set<string>();
  /** Community only: what was asked OF this team, whose notices keep their full sentence. */
  let askedOfCommunity: { referralIds: ReadonlySet<string>; movementIds: ReadonlySet<string> } = {
    referralIds: new Set(),
    movementIds: new Set(),
  };
  let communityEdArrivals: HomeTeamHeadsUp[] | undefined;
  let anonymise = false;
  let officer = false;
  let officerAwaitingBooking: number | undefined;
  // PJ-25: a journey that starts at a ward is that ward's own. One that names its sending stay
  // follows that stay, so the sending ward loses sight of it when the handoff window ends.
  const startsIn = (movement: Movement) =>
    movement.originUnitId !== undefined && movement.sourceAdmissionId === undefined && unitIn(movement.originUnitId);

  switch (access.role) {
    case "coordinator":
    case "executive": {
      // A service coordinator or executive: everything that touches the service. An item with no
      // resolvable place is the coordinator's only when statewide, which was handled above.
      admissions = workspace.admissions.filter((admission) => unitIn(admission.unitId));
      const ownAdmissionIds = new Set(admissions.map((admission) => admission.id));
      referrals = workspace.referrals.filter(
        (referral) =>
          referral.destinations.some(
            (addressing) => addressing.destination.kind === "emergency_department" && edIn(addressing.destination.edId),
          ) ||
          referralDestinationUnitIds(referral).some(unitIn) ||
          referralSentByWard(referral, unitIn) ||
          (referral.source === "ed_medical" && siteIn(referral.originSiteCode)),
      );
      const ownReferralIds = new Set(referrals.map((referral) => referral.id));
      movements = workspace.movements.filter(
        (movement) =>
          edIn(movement.originEdId) ||
          movementUnitIds(movement).some(unitIn) ||
          startsIn(movement) ||
          (movement.sourceAdmissionId !== undefined && ownAdmissionIds.has(movement.sourceAdmissionId)) ||
          (movement.referralId !== undefined && ownReferralIds.has(movement.referralId)),
      );
      if (access.role === "executive") {
        // Statewide executives count the whole network; names never reach them.
        if (scope.kind === "statewide") {
          movements = [...workspace.movements];
          admissions = [...workspace.admissions];
          referrals = [...workspace.referrals];
        }
        anonymise = true;
        // Counts only: no typed narrative or working diagnosis reaches an executive (review on PR #330).
        referrals = referrals.map(countsOnlyReferral);
        movements = movements.map(countsOnlyMovement);
        admissions = admissions.map(countsOnlyAdmission);
      }
      break;
    }
    case "bed_manager": {
      admissions = workspace.admissions.filter((admission) => unitIn(admission.unitId));
      const ownAdmissionIds = new Set(admissions.map((admission) => admission.id));
      const sentReferralIds = new Set(
        workspace.referrals
          .filter(
            (referral) =>
              referralSentByWard(referral, unitIn) ||
              (referral.source === "ed_medical" && siteIn(referral.originSiteCode)),
          )
          .map((referral) => referral.id),
      );
      movements = workspace.movements
        .filter(
          (movement) =>
            edIn(movement.originEdId) ||
            movementUnitIds(movement).some(unitIn) ||
            startsIn(movement) ||
            (movement.sourceAdmissionId !== undefined && ownAdmissionIds.has(movement.sourceAdmissionId)) ||
            (movement.referralId !== undefined && sentReferralIds.has(movement.referralId)),
        )
        .map((movement) =>
          ownReferredUnits(
            movement,
            unitIn,
            edIn(movement.originEdId) ||
              startsIn(movement) ||
              (movement.sourceAdmissionId !== undefined && ownAdmissionIds.has(movement.sourceAdmissionId)) ||
              (movement.referralId !== undefined && sentReferralIds.has(movement.referralId)),
          ),
        );
      const referralIds = new Set(movements.map((movement) => movement.referralId).filter(Boolean));
      referrals = workspace.referrals.flatMap((referral) => {
        if (
          (referralSentByWard(referral, unitIn) ||
            (referral.source === "ed_medical" && siteIn(referral.originSiteCode))) &&
          (referralIds.has(referral.id) ||
            referralIsOpen(referral) ||
            withinHandoffWindow(referralClosedAt(referral), now, wardWindow))
        ) {
          return [
            senderReferralCopy(
              referral,
              (line) =>
                (line.destination.kind === "psychiatric_ward" &&
                  (line.destination.unitId === undefined || unitIn(line.destination.unitId))) ||
                (line.destination.kind === "emergency_department" && edIn(line.destination.edId)),
            ),
          ];
        }
        const linked = referralIds.has(referral.id) || referralDestinationUnitIds(referral).some(unitIn);
        if (!linked) return [];
        // Own site's lines only (plan section 5).
        const trimmed = trimReferral(
          referral,
          (addressing) =>
            (addressing.destination.kind === "psychiatric_ward" &&
              (addressing.destination.unitId === undefined
                ? !addressing.destination.coordinatorToPlace
                : unitIn(addressing.destination.unitId))) ||
            (addressing.destination.kind === "emergency_department" && edIn(addressing.destination.edId)),
        );
        return trimmed ? [trimmed] : [];
      });
      break;
    }
    case "ward": {
      admissions = workspace.admissions.filter(
        (admission) =>
          unitIn(admission.unitId) &&
          (admission.leftAt === null ||
            now - admission.leftAt <= wardWindow ||
            // R2-3-5, R2-3-6 (Josh): a named row stays until a person closes it.
            (admission.patientId !== null && dischargeStillOpen(admission, workspace) !== undefined)),
      );
      // A row kept only until someone closes it (R2-3-5) keeps the stay, not the onward journey: the
      // sending ward still loses sight of where the person went when the handover window ends.
      const ownAdmissionIds = new Set(
        admissions
          .filter((admission) => admission.leftAt === null || now - admission.leftAt <= wardWindow)
          .map((admission) => admission.id),
      );
      const sentReferralIds = new Set(
        workspace.referrals.filter((referral) => referralSentByWard(referral, unitIn)).map((referral) => referral.id),
      );
      movements = workspace.movements.filter((movement) => {
        const touchesWard =
          movementUnitIds(movement).some(unitIn) ||
          startsIn(movement) ||
          (movement.sourceAdmissionId !== undefined && ownAdmissionIds.has(movement.sourceAdmissionId)) ||
          (movement.referralId !== undefined && sentReferralIds.has(movement.referralId));
        if (!touchesWard) return false;
        const ended = movementEndedAt(movement);
        return ended === undefined || now - ended <= wardWindow;
      });
      movements = movements.map((movement) =>
        ownReferredUnits(
          movement,
          unitIn,
          startsIn(movement) ||
            (movement.sourceAdmissionId !== undefined && ownAdmissionIds.has(movement.sourceAdmissionId)) ||
            (movement.referralId !== undefined && sentReferralIds.has(movement.referralId)),
        ),
      );
      // D-80: the readmission flag on its own accepted journeys, as a discharge time only.
      movements = withWardReadmission(movements, workspace, unitIn);
      const referralIds = new Set(
        [
          ...movements.map((movement) => movement.referralId),
          ...admissions.map((admission) => admission.referralId),
        ].filter((id): id is string => typeof id === "string"),
      );
      referrals = workspace.referrals.flatMap((referral) => {
        if (
          referralSentByWard(referral, unitIn) &&
          (referralIds.has(referral.id) ||
            referralIsOpen(referral) ||
            withinHandoffWindow(referralClosedAt(referral), now, wardWindow))
        ) {
          return [
            senderReferralCopy(
              referral,
              (line) =>
                line.destination.kind === "psychiatric_ward" &&
                (line.acceptedUnitId !== undefined
                  ? unitIn(line.acceptedUnitId)
                  : line.destination.unitId === undefined
                    ? !line.destination.coordinatorToPlace
                    : unitIn(line.destination.unitId)),
            ),
          ];
        }
        const current = (addressing: Addressing) => lineIsCurrent(referral, addressing, now, wardWindow);
        if (!referralIds.has(referral.id) && !referralDestinationUnitIds(referral, current).some(unitIn)) return [];
        // Only this ward's own lines: a parallel referral never tells it which other wards were asked
        // or what they said (review on PR #330). A line naming no ward yet stays, as it is open to all.
        const trimmed = trimReferral(
          referral,
          (addressing) =>
            addressing.destination.kind === "psychiatric_ward" &&
            (addressing.acceptedUnitId !== undefined
              ? unitIn(addressing.acceptedUnitId)
              : addressing.destination.unitId === undefined
                ? !addressing.destination.coordinatorToPlace
                : unitIn(addressing.destination.unitId)),
        );
        return trimmed ? [trimmed] : [];
      });
      break;
    }
    case "ed": {
      movements = workspace.movements.filter((movement) => {
        if (!edIn(movement.originEdId)) return false;
        const ended = movementEndedAt(movement);
        return ended === undefined || now - ended <= edWindow;
      });
      const referralIds = new Set(movements.map((movement) => movement.referralId).filter(Boolean));
      const ownEdSiteCodes = new Set<string>();
      for (const ed of workspace.edDepartments ?? []) if (edIn(ed.id)) ownEdSiteCodes.add(ed.siteCode);
      if (scope.kind === "ed") {
        const edSite = places.edSiteCode(scope.edId);
        if (edSite) ownEdSiteCodes.add(edSite);
      }
      // MR-04 (Josh: "An ED sees every referral for people in it"): whoever sent it, while the
      // person is in this ED. A journey that ended, or a bed they reached, says they have gone.
      const gone = new Set<string | null | undefined>([
        ...workspace.movements
          .filter((movement) => {
            const outcome = movement.closure?.outcome;
            return movementEndedAt(movement) !== undefined && outcome !== "did_not_proceed";
          })
          .map((movement) => movement.referralId),
        ...workspace.admissions
          .filter((admission) => admission.arrivedAt !== null)
          .map((admission) => admission.referralId),
      ]);
      const personHere = (referral: Referral) =>
        referral.originSiteCode !== undefined &&
        ownEdSiteCodes.has(referral.originSiteCode) &&
        referralPersonInEd(referral) &&
        !gone.has(referral.id) &&
        referral.destinations.some(
          (line) => line.withdrawnAt === undefined && (line.state === "queued" || line.state === "accepted"),
        );
      // An ED sees its own referrals whole: it sent them, so it knows where they went.
      referrals = workspace.referrals.filter(
        (referral) =>
          referralIds.has(referral.id) ||
          personHere(referral) ||
          (referral.source === "ed_medical" &&
            referral.originSiteCode !== undefined &&
            ownEdSiteCodes.has(referral.originSiteCode) &&
            (referralIsOpen(referral) || withinHandoffWindow(referralClosedAt(referral), now, edWindow))) ||
          referral.destinations.some(
            (addressing) =>
              addressing.destination.kind === "emergency_department" &&
              edIn(addressing.destination.edId) &&
              (lineIsCurrent(referral, addressing, now, edWindow) ||
                // R2-15-07: a person still in this ED with no bed journey never drops off with time.
                (edReviewClosedByEd(addressing) && edStillHoldsPerson(referral, workspace.movements))),
          ),
      );
      break;
    }
    case "community": {
      const teamKey = communityTeamKey(scope.kind === "team" ? scope.teamName : undefined);
      const ownTeam = (name: string | undefined) => teamKey !== "" && communityTeamKey(name) === teamKey;
      const ownLine: OwnLine = ({ destination }) =>
        destination.kind === "community_team" && ownTeam(destination.teamName);
      referrals = workspace.referrals.flatMap((referral) => {
        // Only a community referral is the team's own: another source's typed team name grants nothing.
        if (referral.source === "community" && ownTeam(referral.sendingTeamName))
          return [communitySenderReferral(referral, workspace.movements, ownLine)];
        const trimmed = trimReferral(referral, ownLine);
        return trimmed ? [trimmed] : [];
      });
      const referralIds = new Set(referrals.map((referral) => referral.id));
      // Referrals asked of this team. A referral the team only sent shows its stay as dates only,
      // with no ward (D-657), never the receiving ward's record (review on PR #365).
      const askedOfTeam = new Set(
        referrals.filter((referral) => referral.destinations.some(ownLine)).map((referral) => referral.id),
      );
      // Q26 (D-657): the journey of a referral the team only sent names no ward and carries no reason.
      movements = workspace.movements.flatMap((movement) =>
        movement.referralId === undefined || !referralIds.has(movement.referralId)
          ? []
          : [askedOfTeam.has(movement.referralId) ? movement : communitySenderMovement(movement)],
      );
      // Own team's stays in full, and catchment clients' stays as dates only (round 3, decision 2,
      // narrowed by REG-174: no ward) so the team can make the 7 day follow up.
      const catchment = new Set(
        workspace.patients.filter((patient) => ownTeam(patient.catchmentCommunityTeam)).map((patient) => patient.id),
      );
      const askedMovementIds = new Set(
        movements
          .filter((movement) => movement.referralId !== undefined && askedOfTeam.has(movement.referralId))
          .map((movement) => movement.id),
      );
      askedOfCommunity = { referralIds: askedOfTeam, movementIds: askedMovementIds };
      const movementIds = new Set(movements.map((movement) => movement.id));
      // D-154 (Josh, 11 Nov 2026): the team's patients with an open episode who are in an ED now,
      // as UMRN, ED name and time only. Read from the whole workspace, so the ED stay itself is
      // never sent.
      if (teamKey !== "" && scope.kind === "team") {
        const umrns = new Map(workspace.patients.map((patient) => [patient.id as string, patient.umrn]));
        communityEdArrivals = homeTeamHeadsUps(
          workspace.movements,
          { id: communityTeamSlug(scope.teamName), name: scope.teamName },
          communityEpisodeTeamsOf,
          now,
          (patientId) => umrns.get(patientId),
        );
      }
      admissions = workspace.admissions.flatMap((admission) => {
        if (
          (admission.referralId !== null && askedOfTeam.has(admission.referralId)) ||
          (admission.movementId !== null && askedMovementIds.has(admission.movementId))
        )
          return [admission];
        if (
          (admission.referralId !== null && referralIds.has(admission.referralId)) ||
          (admission.movementId !== null && movementIds.has(admission.movementId))
        ) {
          datesOnlyAdmissionIds.add(admission.id);
          return [catchmentAdmission(admission)];
        }
        if (admission.patientId !== null && catchment.has(admission.patientId)) {
          datesOnlyAdmissionIds.add(admission.id);
          return [catchmentAdmission(admission)];
        }
        return [];
      });
      break;
    }
    case "officer": {
      const inService = officerJobInService(workspace, scope, places);
      const service = scope.kind === "jobs" ? scope.service : undefined;
      const unitInService = (unitId: string) => service === undefined || places.unitService(unitId) === service;
      const admissionUnits = new Map(workspace.admissions.map((admission) => [admission.id, admission.unitId]));
      movements = workspace.movements.filter(
        (movement) =>
          movement.transport !== undefined &&
          movement.transport.arrivedAt === undefined &&
          movement.closure === undefined &&
          inService(movement) &&
          (movement.transport.cancelledAt === undefined ||
            inService(movement, { destinationUnitId: retainedCancellationDestination(movement) })),
      );
      // A collection needs who, where, legal status and safety, never the working diagnosis
      // (review on PR #330) or the rest of the journey's record (Josh's yes, 15 Oct 2026). The
      // referral's risk flags (D-80 item 7) and, if the journey names no one, its person (WT-01) ride on it.
      const referrals = new Map(workspace.referrals.map((referral) => [referral.id, referral]));
      movements = movements.map((movement) =>
        collectionMovement(
          movement,
          movement.referralId === undefined ? undefined : referrals.get(movement.referralId),
          movement.originUnitId ??
            (movement.sourceAdmissionId === undefined ? undefined : admissionUnits.get(movement.sourceAdmissionId)),
          inService,
          unitInService,
        ),
      );
      // A count only (D-285): pulled beds with no transport booked yet, the sending place's to book.
      officerAwaitingBooking = workspace.movements.filter(
        (movement) => movement.closure === undefined && awaitsTransportBooking(movement) && inService(movement),
      ).length;
      officer = true;
      break;
    }
    case "admin":
      break;
  }

  // Patients the desk sees in its own right, before any grant.
  const ownPatientIds = new Set<string>();
  for (const item of [
    ...movements,
    ...admissions.filter((admission) => !datesOnlyAdmissionIds.has(admission.id)),
    ...referrals,
  ])
    if (item.patientId) ownPatientIds.add(item.patientId);

  // Break glass: one patient's own records, read only, for the granted time.
  if (grantIds.size > 0) {
    const fullAdmissionsById = new Map(workspace.admissions.map((admission) => [admission.id, admission]));
    admissions = admissions.map((admission) => {
      if (
        datesOnlyAdmissionIds.has(admission.id) &&
        admission.patientId !== null &&
        grantIds.has(admission.patientId)
      ) {
        datesOnlyAdmissionIds.delete(admission.id);
        return fullAdmissionsById.get(admission.id) ?? admission;
      }
      return admission;
    });
    const have = {
      movements: new Set(movements.map((movement) => movement.id)),
      admissions: new Set(admissions.map((admission) => admission.id)),
      referrals: new Set(referrals.map((referral) => referral.id)),
    };
    // A ward or bed manager learns nothing about other wards through break glass either (FD-23,
    // Audit 24-5 RA-01, Josh 24 Oct 2026): the same trim as its own copies.
    const wardTrim = access.role === "ward" || access.role === "bed_manager";
    for (const movement of workspace.movements)
      if (movement.patientId && grantIds.has(movement.patientId) && !have.movements.has(movement.id))
        movements.push(wardTrim ? ownReferredUnits(movement, unitIn, false) : movement);
    for (const admission of workspace.admissions)
      if (admission.patientId && grantIds.has(admission.patientId) && !have.admissions.has(admission.id))
        admissions.push(admission);
    for (const referral of workspace.referrals) {
      if (!referral.patientId || !grantIds.has(referral.patientId) || have.referrals.has(referral.id)) continue;
      if (!wardTrim) {
        referrals.push(referral);
        continue;
      }
      const trimmed = trimReferral(
        referral,
        (addressing) =>
          addressing.destination.kind === "psychiatric_ward" &&
          (addressing.acceptedUnitId !== undefined
            ? unitIn(addressing.acceptedUnitId)
            : addressing.destination.unitId === undefined
              ? !addressing.destination.coordinatorToPlace
              : unitIn(addressing.destination.unitId)),
      );
      if (trimmed) referrals.push(trimmed);
    }
  }

  // Apply after grant expansion too, so a grant cannot restore hidden destination text/IDs.
  if (access.role === "ward" || access.role === "bed_manager")
    movements = movements.map((movement) => destinationClosureCopy(movement, workspace.referrals, referrals));

  // Item 116 (Josh, 14 Dec 2026): who referred the person is for the coordinator's and the ED's
  // views. Kept only for those desks (and admin and the counts-only executive); every other desk's
  // copy drops it. Applied after grant expansion so a break glass grant cannot restore it.
  if (!REFERRED_BY_ROLES.has(access.role))
    movements = movements.map((movement) => {
      if (movement.referredBy === undefined) return movement;
      const copy = { ...movement };
      delete copy.referredBy;
      return copy;
    });

  // Apply after grant expansion as well: community and count-only executive snapshots never
  // carry typed criterion text. Both keep the same criterion count and tick times.
  if (access.role === "community" || access.role === "executive") {
    admissions = admissions.map((admission) =>
      admission.dischargeCriteria
        ? { ...admission, dischargeCriteria: communityDischargeCriteria(admission.dischargeCriteria) }
        : admission,
    );
  }

  // D-80: other wards' decline reasons are the coordinator's. An ED still sees each ward
  // answered, and a waitlist answer keeps its reason because it is the ward's state, not a refusal.
  if (access.role === "ed") {
    movements = movements.map(edMovementCopy);
    referrals = referrals.map(edReferralCopy);
  }

  // R2-3-6: the receiving ward's stay is not in this copy, so say only that the person arrived.
  if (!anonymise) admissions = withTransferArrivals(admissions, workspace);

  const patientIds = new Set<string>(grantIds);
  for (const movement of movements) if (movement.patientId) patientIds.add(movement.patientId);
  for (const admission of admissions) if (admission.patientId) patientIds.add(admission.patientId);
  for (const referral of referrals) if (referral.patientId) patientIds.add(referral.patientId);

  // Registration only bridges the unlinked intake. Once linked, the normal encounter and
  // hand-off rules own access; a historical source desk must not bypass their expiry.
  const linkedPatientIds = new Set<string>();
  for (const record of [...workspace.movements, ...workspace.admissions, ...workspace.referrals])
    if (record.patientId) linkedPatientIds.add(record.patientId);
  for (const patient of workspace.patients)
    if (!linkedPatientIds.has(patient.id) && registrationIsInScope(patient.registrationScope, access, places)) {
      patientIds.add(patient.id);
      ownPatientIds.add(patient.id);
    }
  let patients = workspace.patients.filter((patient) => patientIds.has(patient.id));
  if (officer) patients = patients.map(officerPatient);
  // REG-174: a person known only through a catchment stay is an identity, with no clinical facts.
  if (access.role === "community") {
    const byCatchmentOnly = new Set(
      admissions.filter((admission) => datesOnlyAdmissionIds.has(admission.id)).map((admission) => admission.patientId),
    );
    patients = patients.map((patient) =>
      byCatchmentOnly.has(patient.id) && !ownPatientIds.has(patient.id) && !grantIds.has(patient.id)
        ? catchmentPatient(patient)
        : patient,
    );
  }
  if (anonymise) patients = workspace.patients.filter((patient) => patientIds.has(patient.id)).map(anonymousPatient);

  let notices = anonymise ? [] : workspace.notices.filter((notice) => noticeInScope(notice, access, places));
  if (access.role === "ed") notices = notices.map(edNoticeCopy);
  if (access.role === "community") {
    const asked = askedOfCommunity;
    notices = notices.map((notice) =>
      (notice.about.referralId !== undefined && asked.referralIds.has(notice.about.referralId)) ||
      (notice.about.movementId !== undefined && asked.movementIds.has(notice.about.movementId))
        ? notice
        : communitySenderNotice(notice),
    );
  }
  // A service's officer hears only about its own service's jobs, including ones since cancelled.
  if (officer) notices = officerNotices(notices, workspace, scope, places);

  const visibleOnlyByGrant = new Set<string>();
  for (const id of grantIds) if (!ownPatientIds.has(id)) visibleOnlyByGrant.add(id);

  return {
    ...workspace,
    units: withReadyOutOfView(
      withSeatHistory(workspace.units, workspace.admissions, admissions, unitIn),
      workspace,
      (unitId) => WHOLE_OWN_WARD_ROLES.has(access.role) && unitIn(unitId),
    ),
    movements,
    referrals,
    admissions,
    patients,
    notices,
    breakGlassPatientIds: visibleOnlyByGrant,
    datesOnlyAdmissionIds,
    ...(communityEdArrivals ? { communityEdArrivals } : {}),
    ...(officerAwaitingBooking === undefined ? {} : { officerAwaitingBooking }),
  };
}

/**
 * D-59: the people a coordinator's own bookings name, added to its view, so a booking for one of its
 * wards keeps its person even when nothing else links them there. Nobody else is added.
 */
export function withBookedPatients<P extends { id: string }>(
  shown: readonly P[],
  all: readonly P[],
  bookings: readonly { patientId: string | null }[],
): P[] {
  const present = new Set(shown.map((patient) => patient.id));
  const booked = new Set(
    bookings.map((booking) => booking.patientId).filter((id): id is string => id !== null && !present.has(id)),
  );
  return booked.size === 0 ? [...shown] : [...shown, ...all.filter((patient) => booked.has(patient.id))];
}

/** Whether a booking's person is in view. An initials-only booking names nobody, so it always is. */
export function bookingPersonShown(booking: { patientId: string | null }, patients: ReadonlySet<string>): boolean {
  return booking.patientId === null || patients.has(booking.patientId);
}

/** Whether a record belongs to a person this desk sees only through break glass, so it stays read only. */
export function seenThroughBreakGlass(
  record: { patientId?: string | null },
  breakGlassPatientIds: ReadonlySet<string>,
): boolean {
  return typeof record.patientId === "string" && breakGlassPatientIds.has(record.patientId);
}

export type FullPatientAccessScope = Pick<
  ScopedWorkspace<ScopableWorkspace>,
  "patients" | "movements" | "referrals" | "admissions" | "datesOnlyAdmissionIds" | "breakGlassPatientIds"
>;

/**
 * Whether a scoped workspace holds full-access eligibility for `patientId`, as opposed to
 * visibility resting solely on a `datesOnlyAdmission`.
 *
 * Mirrors `scopeWorkspace`'s `ownPatientIds` + active break-glass grant rule: true when
 * `patientId` is in `scoped.patients` and either has no `datesOnlyAdmission`, or concurrently
 * holds a full admission (not in `datesOnlyAdmissionIds`), a visible movement, a visible
 * referral, or an active break-glass grant (`breakGlassPatientIds`).
 */
export function hasFullPatientAccess(scoped: FullPatientAccessScope, patientId: string): boolean {
  if (!scoped.patients.some((patient) => patient.id === patientId)) return false;
  if (scoped.breakGlassPatientIds.has(patientId)) return true;
  let hasDatesOnlyAdmission = false;
  for (const admission of scoped.admissions) {
    if (admission.patientId !== patientId) continue;
    if (!scoped.datesOnlyAdmissionIds.has(admission.id)) return true;
    hasDatesOnlyAdmission = true;
  }
  if (!hasDatesOnlyAdmission) return true;
  return (
    scoped.movements.some((movement) => movement.patientId === patientId) ||
    scoped.referrals.some((referral) => referral.patientId === patientId)
  );
}
