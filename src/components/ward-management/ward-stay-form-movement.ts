// CARE-3: recording a legal form for a person already on a ward who has no journey (Movement) to
// hold it. Seeded stays and converted bookings arrive with no Movement, and across the app a stay's
// form is read from the Movement that brought it (`stayMovement` in `ward-stay-legal.ts`,
// `admittedOnAForm`). So the Record a form sheet lists such a stay under a stand-in Movement whose id
// is fixed by the stay ("WF-STAY-<admission id>"), and the first form saved for it creates that
// Movement for real, linked both ways to the stay, then records the form on it through the ordinary
// `RECORD_LEGAL_FORM_WRITTEN` path (`withStayFormMovement`, in the reducer). Synthetic data only.
import type { Admission } from "@/components/ward-management/ward-admissions";
import { stayBedKind } from "@/components/ward-management/ward-bed-numbers";
import type { LegalStatus, Movement, MovementId, Unit } from "@/components/ward-management/ward-model";
import type { Patient } from "@/components/ward-management/ward-patients";
import { resolveSubjectPatient } from "@/components/ward-management/ward-patient-resolver";
import { stayLegalStatus, type StayLegalSource } from "@/components/ward-management/ward-stay-legal";

const STAY_MOVEMENT_PREFIX = "WF-STAY-";

/**
 * `isOpen` from `ward-derivations.ts`, kept here: this module sits on the reducer path, and importing
 * `ward-derivations` there changes module order enough to break scenario mocks in tests.
 */
function isOpenJourney(movement: Movement): boolean {
  return !movement.closure && movement.stage !== "arrived";
}

/** The words a stay's status carries on its new Movement when none is recorded anywhere. */
const STATUS_NOT_RECORDED = "Not recorded";

export type StayFormSource = StayLegalSource & {
  admissions: readonly Admission[];
  movements: readonly Movement[];
  patients: readonly Patient[];
  units: readonly Unit[];
};

/** The Movement id a stay's first recorded form creates. A record-address id, so links encode it. */
export function stayMovementId(admissionId: string): MovementId {
  return `WF-STAY-${admissionId}`;
}

/** The stay a stay-form Movement id names. */
export function stayAdmissionId(movementId: string): string {
  return movementId.slice(STAY_MOVEMENT_PREFIX.length);
}

/** Whether this Movement id is a stay's form Movement (still a stand-in, or created by a save). */
export function isStayStandIn(id: string | null | undefined): boolean {
  return typeof id === "string" && id.startsWith(STAY_MOVEMENT_PREFIX);
}

/**
 * The stand-in Movement for an occupied stay with no Movement linked either way, whose person has no
 * open journey either (an open journey records its own forms). Undefined otherwise. The Movement
 * carries the stay's own facts: its ward, bed kind, sex, observation and recorded legal status, and
 * reads as arrived when the stay did, which is the same shape as a seeded arrived journey.
 */
function stayStandIn(admission: Admission, source: StayFormSource): Movement | undefined {
  if (admission.state !== "occupied" || admission.movementId !== null) return undefined;
  // The person is read through the archived D-14 resolver, never by following the link here.
  const patient = resolveSubjectPatient(admission, source).patient;
  if (!patient) return undefined;
  const id = stayMovementId(admission.id);
  const samePerson = (movement: Movement) => resolveSubjectPatient(movement, source).patient?.id === patient.id;
  if (
    source.movements.some(
      (movement) =>
        movement.id === id ||
        movement.admissionId === admission.id ||
        (isOpenJourney(movement) && samePerson(movement)),
    )
  )
    return undefined;
  const unit = source.units.find((candidate) => candidate.id === admission.unitId);
  const arrivedAt = admission.arrivedAt ?? admission.pulledAt;
  if (!unit || arrivedAt === null) return undefined;
  return {
    id,
    patientId: patient.id,
    admissionId: admission.id,
    openedAt: arrivedAt,
    ...(admission.referralId ? { referralId: admission.referralId } : {}),
    flaggedUrgent: false,
    urgency: 2,
    cohort: unit.cohort,
    security: stayBedKind(unit, admission) === "open" ? "Open" : "Secure",
    sex: admission.sex,
    ...(admission.gender === undefined ? {} : { gender: admission.gender }),
    ...(admission.tentativeDiagnosis ? { tentativeDiagnosis: admission.tentativeDiagnosis } : {}),
    ...(admission.homeRegion ? { homeRegion: admission.homeRegion } : {}),
    observation: admission.observation,
    highAcuity: admission.highAcuity,
    // As recorded for the stay, never inferred from the form; the words "Not recorded" when nothing is.
    legalStatus: (stayLegalStatus(admission, source) ?? STATUS_NOT_RECORDED) as LegalStatus,
    statusChanges: [],
    urgencyChanges: [],
    overrides: [],
    stage: "arrived",
    owner: unit.name,
    referredUnitIds: [],
    acceptedUnitId: unit.id,
    declines: [],
    blocker: "None — on the ward",
    withdrawnReferrals: [],
    unwinds: [],
    stageChanges: [],
    closure: { at: arrivedAt, outcome: "arrived", reason: `On the ward at ${unit.name}` },
  };
}

/** Every stay that would take a stand-in now, for the Record a form sheet. */
export function stayStandInMovements(source: StayFormSource): Movement[] {
  return source.admissions.flatMap((admission) => stayStandIn(admission, source) ?? []);
}

/** The stand-in a stay-form id names, when that stay still takes one. */
export function stayStandInById(source: StayFormSource, id: string): Movement | undefined {
  if (!isStayStandIn(id) || source.movements.some((movement) => movement.id === id)) return undefined;
  const admission = source.admissions.find((candidate) => candidate.id === stayAdmissionId(id));
  return admission ? stayStandIn(admission, source) : undefined;
}

/**
 * Records a form for a stay with no Movement in one step: the stand-in becomes a real Movement,
 * linked both ways to its stay (`admission.movementId`, as a runtime arrival is), and `record` then
 * runs the ordinary form event on that state. A refusal keeps neither: the state is as it was, with
 * only the refusal added, so nothing is left half made.
 */
export function withStayFormMovement<
  S extends { movements: Movement[]; admissions: Admission[]; rejections: unknown[] },
>(state: S, movement: Movement, record: (withMovement: S) => S): S {
  const withMovement: S = {
    ...state,
    movements: [...state.movements, movement],
    admissions: state.admissions.map((admission) =>
      admission.id === movement.admissionId ? { ...admission, movementId: movement.id } : admission,
    ),
  };
  const next = record(withMovement);
  return next.rejections.length > state.rejections.length
    ? { ...next, movements: state.movements, admissions: state.admissions }
    : next;
}
