// Pull the bed form (wave 4, D-188 as settled by Josh 13 Nov 2026): the words and small rules the
// form and its kept row share. Pure functions only; nothing here raises an event.

import type { Instant } from "./ward-clock";
import { formatInstant } from "./ward-clock";
import type { RecordedBedPull } from "./ward-command-metadata";
import { WARD_FLOW_ROLE_LABELS, type WardFlowRole } from "./ward-flow-roles";
import type { Movement, Referral, Unit } from "./ward-model";
import { PULL_FORM_FIELDS, type PullFormField } from "./ward-model-movement-parts";
import { UNDO_WINDOW_MINUTES } from "./ward-operational-defaults";
import { refusalLine } from "./ward-refusal-words";
import { isNotVoluntary } from "./ward-legal-meaning";
import type { AcceptedAwaitingPull } from "./referrals/accepted-awaiting-pull";

/** The desks that may pull a bed (D-188 point a): the ward-desk clinician and the coordinator. */
type PullDesk = Extract<WardFlowRole, "coordinator" | "ward">;

/** The desk named by role, never a person (D-188 point c): "Bed coordinator", "Nurse in charge". */
function pullDeskName(desk: PullDesk): string {
  return WARD_FLOW_ROLE_LABELS[desk];
}

/**
 * The three facts the movement carries: PR C's `PullFormField`, the names the pull's own record
 * (`RAISE_REFERRAL.changedOnPull`) takes, so the form sends its changes without a mapping.
 */
export type PullFact = PullFormField;

/**
 * Where a fact on the form came from, as its label line says it (D-188):
 * - `recorded`: filled in from the record, naming the record ("From Bunbury ED board").
 * - `not-recorded`: the record holds nothing; "Not recorded", nothing selected.
 * - `changed`: the desk pulling changed or chose it; "Changed by Bed coordinator".
 */
export type PullFactSource =
  { kind: "recorded"; from: string } | { kind: "not-recorded" } | { kind: "changed"; by: PullDesk };

export function pullFactSource(recorded: boolean, changed: boolean, from: string, desk: PullDesk): PullFactSource {
  if (changed) return { kind: "changed", by: desk };
  return recorded ? { kind: "recorded", from } : { kind: "not-recorded" };
}

export function pullFactSourceText(source: PullFactSource): string {
  if (source.kind === "changed") return `Changed by ${pullDeskName(source.by)}`;
  return source.kind === "recorded" ? source.from : "Not recorded";
}

/**
 * The facts the desk changed from the record, in form order. D-188 point b: the change stays on the
 * pull and never updates the person's record. The form sends it as `RAISE_REFERRAL.changedOnPull`,
 * which PR C stores on the pull's own stage change (`stageChanges[].changedOnPull`).
 */
export function pullFormChanges(changed: Readonly<Record<PullFact, boolean>>): PullFact[] {
  return PULL_FORM_FIELDS.filter((fact) => changed[fact]);
}

const FACT_WORDS: Record<PullFact, string> = {
  legalStatus: "legal status",
  legalForm: "legal form",
  observation: "observation level",
};

/**
 * Whether Pull the bed on an open journey asks for the legal form: only when the journey holds none
 * (D-289). A journey keeps no form for "No form", so, as the Home form reads a journey (no form is
 * "No form"), a Voluntary journey with no form holds its answer; only a status that rests on a form
 * with none recorded is asked. Item 46 (30 Nov 2026 rulings): the chosen form stays on the pull and
 * is never recorded to the journey (D-188 point b). Item 45: the Ward page asks by this rule too.
 */
export function pullAsksLegalForm(movement: Pick<Movement, "legalForm" | "legalStatus">): boolean {
  return movement.legalForm === undefined && isNotVoluntary(movement.legalStatus);
}

/** The lock line under Pull the bed while "Check every" is blank (D-188 (tightened 13 Nov), D-187). */
export const CHOOSE_INTERVAL_LINE = "Choose how often to check";

/** The lock line under Pull the bed: "Choose legal status, legal form and observation level". */
export function chooseFactsLine(missing: readonly PullFact[]): string | undefined {
  if (missing.length === 0) return undefined;
  const words = missing.map((fact) => FACT_WORDS[fact]);
  const list = words.length === 1 ? words[0] : `${words.slice(0, -1).join(", ")} and ${words.at(-1)}`;
  return `Choose ${list}`;
}

/** An instant's on-screen clock face, am/pm (item 13): "9:57 am". */
export function clockText(at: Instant): string {
  return formatInstant(at);
}

/** When the ward accepted: the accepted arm's recorded decision time, when there is one. */
export function acceptedDecisionAt({ referral, unitId }: AcceptedAwaitingPull): Instant | undefined {
  return referral.destinations.find(
    (arm) =>
      arm.state === "accepted" &&
      arm.destination.kind === "psychiatric_ward" &&
      (arm.acceptedUnitId ?? arm.destination.unitId) === unitId,
  )?.decidedAt;
}

/** When the accepting ward was asked: its arm's own ask time, else the referral's raised time. */
export function acceptedAskedAt({ referral, unitId }: AcceptedAwaitingPull): Instant | undefined {
  const arm = referral.destinations.find(
    (a) =>
      a.state === "accepted" &&
      a.destination.kind === "psychiatric_ward" &&
      (a.acceptedUnitId ?? a.destination.unitId) === unitId,
  );
  return arm?.referredAt ?? referral.raisedAt;
}

/** A bed just pulled from the form: what its kept row and its Undo need. */
export type PulledBed = RecordedBedPull & {
  entry: AcceptedAwaitingPull;
  /** The person, as the row and toast name them (surname first, through the name display). */
  name: string;
  /** The desk that pulled; the movement's stage change records it as `by`. */
  desk: PullDesk;
  /** The unit a ward desk acted as; absent for the coordinator. */
  actingUnitId?: string;
  /** D-262: this tap also started the journey (one-tap Pull the bed), so its Undo ends it too. */
  startedJourney?: true;
};

/** The last moment the pull can be undone from its row ("Undo pull · until 10:47"). */
export function pullUndoUntil(pulled: Pick<PulledBed, "at">): Instant {
  return pulled.at + UNDO_WINDOW_MINUTES;
}

/** The movement the pull started, once the state holds it. */
export function pulledMovement(movements: readonly Movement[], pulled: PulledBed): Movement | undefined {
  return movements.find((movement) => movement.id === pulled.movementId);
}

/** Whether a transport booking stands on the pulled bed's movement; the engine refuses Undo pull until it is cancelled. */
export function pullHasTransportBooked(movements: readonly Movement[], pulled: PulledBed): boolean {
  const transport = pulledMovement(movements, pulled)?.transport;
  return transport !== undefined && transport.cancelledAt === undefined;
}

/** R-MOVE-14: the refused Undo pull, one line naming the person (never a code or a journey number). */
export function pullUndoTransportBookedLine(pulled: Pick<PulledBed, "name">): string {
  return refusalLine(`Transport is booked for ${pulled.name}`, "Cancel the booking first, then undo the pull");
}

/** Only the exact recorded stage can still be undone. A later pull may share its desk and minute. */
export function pullStageIndex(movement: Movement, pulled: PulledBed): number | undefined {
  const index = movement.stageChanges.length - 1;
  const last = movement.stageChanges[index];
  return !movement.closure &&
    movement.id === pulled.movementId &&
    movement.acceptedUnitId === pulled.unitId &&
    movement.stage === "pulled" &&
    index === pulled.stageIndex &&
    last?.to === "pulled" &&
    last.by === pulled.desk &&
    last.at === pulled.at
    ? index
    : undefined;
}

/** Whether the kept row still shows: inside the window, and the pull not yet released or replaced. */
export function pullStillUndoable(movements: readonly Movement[], pulled: PulledBed, now: Instant): boolean {
  if (now > pullUndoUntil(pulled)) return false;
  const movement = pulledMovement(movements, pulled);
  // A shared save not yet in the state keeps the row; it is checked again when Undo is pressed.
  return movement === undefined || pullStageIndex(movement, pulled) !== undefined;
}

/**
 * MECH-10 (30 Nov 2026): a page that was reloaded has lost its kept rows, though the pull's Undo
 * window may still be open. This rebuilds them from the journeys themselves: a journey whose last
 * step is a pull by this desk, inside the window, with its referral and ward still on the board.
 * No new element: the row is the one a fresh pull keeps, with the same "Undo pull · until HH:MM".
 * `desk` is the desk rule for the ward that accepted (`acceptedPullDesk`); a desk that may not pull
 * there, or that is not the desk that pulled, is offered nothing.
 */
export function restoredPulledBeds(input: {
  movements: readonly Movement[];
  referrals: readonly Referral[];
  units: readonly Pick<Unit, "id" | "name">[];
  now: Instant;
  nameOf: (referral: Referral) => string;
  desk: (unitId: string) => { role: PullDesk; actingUnitId?: string } | { refusal: string };
}): PulledBed[] {
  const restored: PulledBed[] = [];
  for (const movement of input.movements) {
    const stageIndex = movement.stageChanges.length - 1;
    const last = movement.stageChanges[stageIndex];
    const unitId = movement.acceptedUnitId;
    if (movement.closure || movement.stage !== "pulled" || last?.to !== "pulled" || unitId === undefined) continue;
    if (last.at > input.now || input.now > last.at + UNDO_WINDOW_MINUTES) continue;
    const referral = input.referrals.find((candidate) => candidate.id === movement.referralId);
    const unit = input.units.find((candidate) => candidate.id === unitId);
    if (!referral || !unit) continue;
    const desk = input.desk(unitId);
    if ("refusal" in desk || desk.role !== last.by) continue;
    // A one-tap pull opens its journey in the same step, so its Undo ends that journey too (D-262).
    const startedJourney = stageIndex === 0 && movement.openedAt === last.at && movement.unwinds.length === 0;
    restored.push({
      movementId: movement.id,
      unitId,
      stageIndex,
      at: last.at,
      entry: { referral, unitId, unitName: unit.name, movementId: movement.id, startsJourney: true },
      name: input.nameOf(referral),
      desk: desk.role,
      ...(desk.actingUnitId === undefined ? {} : { actingUnitId: desk.actingUnitId }),
      ...(startedJourney ? { startedJourney: true as const } : {}),
    });
  }
  return restored;
}
