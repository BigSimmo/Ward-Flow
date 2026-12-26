/*
 * WORK FOR THE WARD DESKS AND THE TRANSPORT OFFICER ON THE TWO SURGE DAYS (R2-22-07).
 *
 * The demo network generator (`ward-demo-network.ts`) made ED waits and acceptances only, so on "EMHS
 * surge" and "Winter surge" no ward had a request to answer and the officer had one job. This pass
 * runs after every other record is built, on those two days alone. It moves people who are already
 * waiting along the ordinary steps (asked, accepted, bed pulled, transport booked and so on). It
 * adds a few country residents waiting for a bed in their home region, and nobody else.
 *
 * EVERYTHING HERE IS SYNTHETIC. Times are invented minutes before the sample day's anchor. No form
 * end time is written.
 *
 * Every ward is chosen by the engine's own checks (`eligibility`, `movementWaitsForBed`,
 * `failingBeforeBed`, the bed kind and staffing counts), and each record is written as the reducer's
 * own event writes it. `tests/ward-demo-surge-desk-pressure.dom.test.tsx` replays each one through the
 * real events. The reducer cannot run here: it reads these networks to build its own first state.
 */
import {
  lacksObservationStaff,
  remainingHighAcuityCapacity,
  type Admission,
} from "@/components/ward-management/ward-admissions";
import { lockedBedsFree, openBedsFree } from "@/components/ward-management/ward-bed-designation";
import { eligibility, failingBeforeBed, movementWaitsForBed } from "@/components/ward-management/ward-eligibility";
import type { HomeRegion, Movement, StageChange, TransportJob, Unit } from "@/components/ward-management/ward-model";
import { sampleDayPullLimit } from "./ward-seeded-pull-holds";

export type DeskPressureVariant = "surge" | "winter";

type JourneyStep = "booked" | "ready" | "accepted" | "en_route" | "collected" | "delivered";

/** One transport job, every time in minutes before the anchor. A negative `eta` is still to come. */
type JobPlan = {
  pulled: number;
  booked: number;
  eta: number;
  ready?: number;
  accepted?: number;
  enRoute?: number;
  collected?: number;
  delivered?: number;
  /** Booked before the provider gave its dispatch number, as the booking form allows. */
  cadToFollow?: true;
};

/**
 * The jobs both surge days carry, longest journeys first: at least one at each ordinary step, and
 * late ones both ways the officer's list counts late (not accepted in time, or past the expected
 * arrival by more than the late-arrival grace).
 */
const SHARED_JOBS: readonly JobPlan[] = [
  // On the road.
  { pulled: 225, booked: 200, ready: 185, accepted: 175, enRoute: 120, collected: 70, eta: 75 }, // late
  { pulled: 220, booked: 190, ready: 170, accepted: 160, enRoute: 100, collected: 55, eta: 15, delivered: 8 },
  { pulled: 210, booked: 170, ready: 150, accepted: 140, enRoute: 60, collected: 25, eta: -20 },
  // Going to collect.
  { pulled: 215, booked: 190, ready: 180, accepted: 150, enRoute: 35, eta: 90 }, // late
  { pulled: 150, booked: 95, ready: 80, accepted: 70, enRoute: 15, eta: -30 },
  // Accepted, not set off.
  { pulled: 205, booked: 180, ready: 160, accepted: 155, eta: 80 }, // late
  { pulled: 140, booked: 70, ready: 50, accepted: 45, eta: -40 },
  // Ready to move, nobody has accepted the job.
  { pulled: 160, booked: 110, ready: 75, eta: 20, cadToFollow: true }, // late
  { pulled: 130, booked: 75, ready: 60, eta: -15 }, // late
  { pulled: 90, booked: 22, ready: 12, eta: -70 },
  // Booked, not yet ready to move.
  { pulled: 120, booked: 48, eta: -45 }, // late
  { pulled: 75, booked: 10, eta: -90, cadToFollow: true },
  { pulled: 85, booked: 18, eta: -80 },
];

/** Winter surge is the heavier day. */
const WINTER_JOBS: readonly JobPlan[] = [
  { pulled: 200, booked: 165, ready: 150, accepted: 130, enRoute: 50, eta: 65 }, // late
  { pulled: 145, booked: 100, ready: 90, eta: -10 }, // late
  { pulled: 110, booked: 65, ready: 40, accepted: 38, eta: -55 },
];

const JOBS: Record<DeskPressureVariant, readonly JobPlan[]> = {
  surge: SHARED_JOBS,
  winter: [...SHARED_JOBS, ...WINTER_JOBS],
};

/** How long ago each request was sent to the wards, in minutes. Cycled along the people waiting. */
const REQUEST_AGES: readonly number[] = [45, 35, 260, 70, 150, 185, 160, 310, 20, 205, 55, 135];

/** How many wards each person is asked of, cycled. Never past the parallel referral cap. */
const WARDS_ASKED: Record<DeskPressureVariant, readonly number[]> = { surge: [2, 1, 2], winter: [2, 2, 1] };

/** Country residents waiting in a metropolitan ED for a bed in their home region. */
export type HomeRegionWait = { edId: string; homeRegion: HomeRegion; wardId: string; waited: number };
export const HOME_REGION_WAITS: Record<DeskPressureVariant, readonly HomeRegionWait[]> = {
  surge: [
    { edId: "rph-ed", homeRegion: "South West", wardId: "dn-bun-adult", waited: 340 },
    { edId: "fsh-ed", homeRegion: "Great Southern", wardId: "dn-alb-adult", waited: 390 },
  ],
  winter: [
    { edId: "rph-ed", homeRegion: "South West", wardId: "dn-bun-adult", waited: 340 },
    { edId: "fsh-ed", homeRegion: "Great Southern", wardId: "dn-alb-adult", waited: 390 },
    { edId: "jhc-ed", homeRegion: "Mid West", wardId: "dn-ger-adult", waited: 365 },
    { edId: "scgh-ed", homeRegion: "Kimberley", wardId: "dn-brm-secure", waited: 420 },
  ],
};

export type DeskPressureInput = {
  variant: DeskPressureVariant;
  now: number;
  movements: Movement[];
  admissions: Admission[];
  /** Every ward's figures as they stand now, derived from the admissions. */
  units: () => Unit[];
  /** The site a department or ward sits on, so nobody is driven to the building they are in. */
  siteOfEd: (edId: string) => string;
  serviceOf: (siteCode: string) => string;
  /** The hold whose limit is about to pass: it stays as the generator made it. */
  untouchedMovementId: string | undefined;
  /** A pulled bed in the generator's own shape. */
  holdBed: (admissionId: string, unitId: string, movement: Movement, locked: boolean, pulledAt: number) => Admission;
};

/** The metropolitan public services; a country or private ward is asked only for its own people. */
const METRO_SERVICES = ["East Metro", "North Metro", "South Metro"];

export function addDeskPressure(input: DeskPressureInput): void {
  addTransportJobs(input);
  addWardRequests(input);
}

function change(at: number, from: StageChange["from"], to: StageChange["to"], by: StageChange["by"]): StageChange {
  return { at, from, to, by };
}

/** The coordinator's first request to the wards, as `REFER_TO_UNITS` records it. */
function firstAsked(at: number): StageChange {
  return { at, to: "destination_review", from: "placement_requested", by: "coordinator" };
}

/** Wards worth asking for this person: their home region's for a country resident, else metropolitan. */
function wardsInReach(input: DeskPressureInput, movement: Movement): Unit[] {
  const homeWard = HOME_REGION_WAITS[input.variant].find((entry) => entry.homeRegion === movement.homeRegion)?.wardId;
  if (homeWard !== undefined) return input.units().filter((unit) => unit.id === homeWard);
  const own = input.serviceOf(input.siteOfEd(movement.originEdId!));
  const metro = input.units().filter((unit) => METRO_SERVICES.includes(input.serviceOf(unit.siteCode)));
  return [
    ...metro.filter((unit) => input.serviceOf(unit.siteCode) === own),
    ...metro.filter((unit) => input.serviceOf(unit.siteCode) !== own),
  ];
}

/** The checks `PULL_PATIENT` makes: a bed of the right kind, the staff, and every suitability gate. */
function canPull(input: DeskPressureInput, movement: Movement, unit: Unit): boolean {
  if (unit.allocatable.value <= 0) return false;
  if (movement.security === "Secure" && lockedBedsFree(unit) <= 0) return false;
  if (lacksObservationStaff(movement.observation, unit, input.admissions)) return false;
  if (movement.highAcuity && remainingHighAcuityCapacity(unit, input.admissions) <= 0) return false;
  return eligibility(movement, unit, input.now).eligible;
}

function firstTransportNumber(movements: readonly Movement[]): number {
  return movements.filter((movement) => movement.transport !== undefined).length + 1;
}

function addTransportJobs(input: DeskPressureInput): void {
  const { now, movements, admissions } = input;
  let jobNumber = firstTransportNumber(movements);
  for (const plan of JOBS[input.variant]) {
    // Asked, then accepted, then pulled, each a little after the step before it.
    const acceptedAt = now - plan.pulled - 15;
    const referredAt = acceptedAt - 35;
    for (const [index, movement] of movements.entries()) {
      if (movement.transport || movement.id === input.untouchedMovementId || !movement.originEdId) continue;
      const fromSite = input.siteOfEd(movement.originEdId);
      const held = admissions.find((admission) => admission.id === movement.admissionId);
      let next: Movement;
      if (held) {
        // A bed is already pulled for them: only the transport is new, and it follows that pull.
        const unit = input.units().find((candidate) => candidate.id === held.unitId);
        if (!unit || unit.siteCode === fromSite || held.pulledAt! + 5 > now - plan.booked) continue;
        next = movement;
      } else {
        if (movement.openedAt + 10 > referredAt) continue;
        const accepted = movement.acceptedUnitId;
        const ward = wardsInReach(input, movement).find(
          (unit) =>
            unit.siteCode !== fromSite &&
            (accepted === undefined || unit.id === accepted) &&
            canPull(input, movement, unit),
        );
        if (!ward) continue;
        const pulledAt = now - plan.pulled;
        const locked = movement.security === "Secure" || openBedsFree(ward) <= 0;
        const number = admissions.filter((admission) => admission.id.startsWith(`AD-DN-${ward.id.slice(3)}-H`)).length;
        const admissionId = `AD-DN-${ward.id.slice(3)}-H${number + 1}`;
        admissions.push(input.holdBed(admissionId, ward.id, movement, locked, pulledAt));
        next = {
          ...movement,
          stage: "pulled",
          acceptedUnitId: ward.id,
          acceptedAt,
          referredAt,
          referralDecisionOpenedAt: referredAt,
          admissionId,
          pullExpiresAt: sampleDayPullLimit(pulledAt),
          stageChanges: [
            firstAsked(referredAt),
            change(acceptedAt, "destination_review", "accepted_awaiting_bed", "ward"),
            change(pulledAt, "accepted_awaiting_bed", "pulled", "ward"),
          ],
        };
      }
      movements[index] = withJob(next, plan, now, jobNumber);
      jobNumber += 1;
      break;
    }
  }
}

function stepOf(plan: JobPlan): JourneyStep {
  if (plan.delivered !== undefined) return "delivered";
  if (plan.collected !== undefined) return "collected";
  if (plan.enRoute !== undefined) return "en_route";
  if (plan.accepted !== undefined) return "accepted";
  return plan.ready !== undefined ? "ready" : "booked";
}

/** What is outstanding at each step, in the reducer's own words (`STAGE_TRANSITION_BLOCKERS`). */
const STEP_BLOCKER: Record<JourneyStep, string> = {
  booked: "Awaiting a transport provider response",
  ready: "Awaiting a transport provider response",
  accepted: "Awaiting the transport provider's departure",
  en_route: "Awaiting collection — transport is on the way to collect",
  collected: "None — in transit",
  delivered: "None — in transit",
};

function withJob(movement: Movement, plan: JobPlan, now: number, jobNumber: number): Movement {
  const at = (minutes: number | undefined) => (minutes === undefined ? undefined : now - minutes);
  const [readyAt, acceptedAt, enRouteAt, collectedAt, arrivedAt] = [
    at(plan.ready),
    at(plan.accepted),
    at(plan.enRoute),
    at(plan.collected),
    at(plan.delivered),
  ];
  const voluntary = movement.legalStatus === "Voluntary";
  const number = String(jobNumber).padStart(3, "0");
  const transport: TransportJob = {
    id: `TR-DN-${number}`,
    provider: voluntary ? "Patient transport service" : "Ambulance service",
    escortRequired: !voluntary,
    ...(voluntary ? {} : { escortType: jobNumber % 2 === 0 ? ("nurse" as const) : ("security" as const) }),
    ...(plan.cadToFollow ? {} : { cadNumber: `DEMO-CAD-0${number}` }),
    transportLegalStatus: voluntary ? "voluntary" : "involuntary",
    estimatedAt: now - plan.eta,
    bookedAt: now - plan.booked,
    bookedBy: { role: "ed", placeId: movement.originEdId },
    ...(acceptedAt === undefined ? {} : { acceptedAt }),
    ...(enRouteAt === undefined ? {} : { enRouteAt }),
    ...(collectedAt === undefined ? {} : { collectedAt, identityChecked: { at: collectedAt, by: "officer" as const } }),
    ...(arrivedAt === undefined ? {} : { arrivedAt }),
  };
  return {
    ...movement,
    stage: collectedAt !== undefined ? "moving" : readyAt !== undefined ? "handover_ready" : "pulled",
    transport,
    blocker: STEP_BLOCKER[stepOf(plan)],
    stageChanges: [
      ...movement.stageChanges,
      ...(readyAt === undefined ? [] : [change(readyAt, "pulled", "handover_ready", "ed")]),
      ...(collectedAt === undefined ? [] : [change(collectedAt, "handover_ready", "moving", "officer")]),
    ],
  };
}

/** The wards `REFER_TO_UNITS` would let this person be asked of: suitable, with or without a free bed. */
function canAsk(movement: Movement, unit: Unit, now: number): boolean {
  const verdict = eligibility(movement, unit, now);
  return movementWaitsForBed(movement, unit) ? failingBeforeBed(verdict.gates).length === 0 : verdict.eligible;
}

/** Everyone still waiting with no ward asked is asked of one or two, the least asked wards first. */
function addWardRequests(input: DeskPressureInput): void {
  const { now, movements, variant } = input;
  const asked = new Map<string, number>();
  let turn = 0;
  for (const [index, movement] of movements.entries()) {
    if (movement.stage !== "placement_requested") continue;
    const age = REQUEST_AGES[turn % REQUEST_AGES.length]!;
    const wards = wardsInReach(input, movement)
      .filter((unit) => canAsk(movement, unit, now))
      .sort((a, b) => (asked.get(a.id) ?? 0) - (asked.get(b.id) ?? 0))
      .slice(0, WARDS_ASKED[variant][turn % WARDS_ASKED[variant].length]);
    // Nobody is asked about before they have been in the department a short while.
    if (wards.length === 0 || movement.openedAt + 30 > now) continue;
    const referredAt = Math.max(now - age, movement.openedAt + 15);
    for (const ward of wards) asked.set(ward.id, (asked.get(ward.id) ?? 0) + 1);
    movements[index] = {
      ...movement,
      stage: "destination_review",
      referredUnitIds: wards.map((ward) => ward.id),
      referredAt,
      referralDecisionOpenedAt: referredAt,
      stageChanges: [firstAsked(referredAt)],
    };
    turn += 1;
  }
}
