// D-690: brings a saved workspace's ward names, bed numbers and ward list up to date with the app's
// own files (ward-sites.ts), without touching a patient, stay, move or any other record. Pure: it
// plans the change, and the store saves it (workspace-ward-details.mjs).
import {
  numberedBedKind,
  lockedBedsFree,
  openBedsFree,
} from "../../src/components/ward-management/ward-bed-designation";
import { emptyBedNumbersByKind } from "../../src/components/ward-management/ward-bed-numbers";
import type { WardFlowState } from "../../src/components/ward-management/ward-flow-reducer";
import type { Unit } from "../../src/components/ward-management/ward-model";
import { numberedReservationBeds } from "../../src/components/ward-management/ward-movement-bed-hold";
import { scenarioUnits } from "../../src/components/ward-management/ward-scenarios";
import { isValidSharedWardFlowState } from "../../src/components/ward-management/ward-shared-state-validation";
import { wardStaySeats } from "../../src/components/ward-management/ward/ward-bed-layout";

type WardDetailChange = { unitId: string; field: string; from: unknown; to: unknown };
type WardDetailsPlan = {
  /** The updated state, or null when nothing changes or anything is refused. */
  state: WardFlowState | null;
  changes: WardDetailChange[];
  added: { unitId: string; name: string; beds: number; lockedBeds: number }[];
  removed: { unitId: string; name: string }[];
  /** Why nothing is changed: one line per bed or ward in the way. Names wards and beds, never people. */
  refusals: string[];
  /** Differences this update leaves alone, because they decide who a ward may take. */
  notUpdated: WardDetailChange[];
};

/** Fields that differ but are never copied: each steers or describes who may be placed on the ward. */
const LEFT_ALONE = [
  "siteCode",
  "cohort",
  "sexDesignation",
  "forensic",
  "authorised",
  "speciallingCapacity",
  "highAcuityCapacity",
] as const;

/** True when `id` is any text value or key inside `value`. */
function names(value: unknown, id: string): boolean {
  if (typeof value === "string") return value === id;
  if (!value || typeof value !== "object") return false;
  if (Array.isArray(value)) return value.some((entry) => names(entry, id));
  return Object.entries(value).some(([key, entry]) => key === id || names(entry, id));
}

/** The bed each current stay is shown in on this ward. */
function currentSeats(unit: Unit, state: WardFlowState): Map<string, number | undefined> {
  const seats = wardStaySeats(unit, state.admissions);
  return new Map(
    state.admissions
      .filter((stay) => stay.unitId === unit.id && (stay.state === "pulled" || stay.state === "occupied"))
      .map((stay) => [
        stay.id,
        stay.bedNumber !== undefined && stay.bedNumber <= unit.beds ? stay.bedNumber : seats.get(stay.id),
      ]),
  );
}

/** Lowers, never raises, the ward's ready figures until they promise no bed its numbers lack. */
function withinItsNumbers(unit: Unit, state: WardFlowState): Unit {
  const free = emptyBedNumbersByKind(unit, state.admissions);
  let next = unit;
  while (next.allocatableLocked > 0 && lockedBedsFree(next) > free.locked)
    next = { ...next, allocatableLocked: next.allocatableLocked - 1 };
  while (next.allocatable.value > 0 && openBedsFree(next) > free.open)
    next = { ...next, allocatable: { ...next.allocatable, value: next.allocatable.value - 1 } };
  return next;
}

function resized(saved: Unit, beds: number, lockedBeds: number, state: WardFlowState, refusals: string[]): Unit {
  const refuse = (why: string) => refusals.push(`${saved.name} (${saved.id}): ${why}`);
  const empty = saved.empty.value + beds - saved.beds;
  if (empty < 0) {
    refuse(`${saved.beds} to ${beds} beds would remove a bed the ward's own count says is in use.`);
    return saved;
  }
  const value = Math.min(saved.allocatable.value, empty);
  const next = withinItsNumbers(
    {
      ...saved,
      beds,
      lockedBeds,
      // A new bed starts empty and not ready: it is offered only once the ward confirms its count.
      empty: { ...saved.empty, value: empty },
      // A new revision, as any bed change makes, so a count typed against the old beds is refused.
      allocatable: { ...saved.allocatable, value, revision: (saved.allocatable.revision ?? 0) + 1 },
      allocatableLocked: Math.min(saved.allocatableLocked, lockedBeds, value),
      held: Math.min(saved.held, Math.max(0, beds - saved.blocked)),
    },
    state,
  );
  const before = currentSeats(saved, state);
  const after = currentSeats(next, state);
  let unseated = 0;
  for (const [stayId, bed] of before) {
    const kept = after.get(stayId);
    if (bed === undefined) unseated += Number(kept === undefined);
    else if (bed > beds) refuse(`bed ${bed} has a patient and would be removed.`);
    else if (kept !== bed) refuse(`the patient in bed ${bed} would be shown in another bed.`);
    else if (numberedBedKind(saved, bed) !== numberedBedKind(next, bed))
      refuse(`bed ${bed} has a patient and would change between locked and open.`);
  }
  if (unseated > 0) refuse("a patient on the ward has no bed number. Give them one first.");
  for (const [bed, kind] of numberedReservationBeds(saved, state.admissions, state.movements, state.referrals)) {
    if (bed > beds) refuse(`bed ${bed} is held for someone and would be removed.`);
    else if (numberedBedKind(next, bed) !== kind)
      refuse(`bed ${bed} is held for someone and would change between locked and open.`);
  }
  for (const bed of new Set((saved.closedBeds ?? []).map((mark) => mark.bedNumber)))
    if (bed > beds) refuse(`bed ${bed} has a bed closure record and would be removed.`);
  return next;
}

/** A ward new to this workspace: every bed empty, none ready, until the ward confirms its count. */
function newWard(spec: Unit, now: number): Unit {
  return {
    // Plain JSON, as every saved record is: a field left undefined in the files is not saved.
    ...(JSON.parse(JSON.stringify(spec)) as Unit),
    // No ward has confirmed these, so both times read as out of date from the start.
    empty: { ...spec.empty, value: spec.beds, confirmedAt: now - spec.empty.staleAfterMinutes - 1 },
    allocatable: { ...spec.allocatable, value: 0, confirmedAt: now - spec.allocatable.staleAfterMinutes - 1 },
    allocatableLocked: 0,
    held: 0,
    blocked: 0,
    sexMix: { Female: 0, Male: 0 },
  };
}

/**
 * Compares the saved wards with the app's own for the scenario the workspace is on. All or nothing:
 * one refusal means no change at all. Running it again after it is saved finds nothing to do.
 * `now` is the workspace's own minute; `wards` is for tests.
 */
export function planWardDetails(
  state: WardFlowState,
  now: number,
  wards: readonly Unit[] = scenarioUnits(state.scenario),
): WardDetailsPlan {
  const plan: WardDetailsPlan = { state: null, changes: [], added: [], removed: [], refusals: [], notUpdated: [] };
  const saved = new Map(state.units.map((unit) => [unit.id, unit]));
  const units = wards.map((spec) => {
    const current = saved.get(spec.id);
    if (!current) {
      plan.added.push({ unitId: spec.id, name: spec.name, beds: spec.beds, lockedBeds: spec.lockedBeds });
      return newWard(spec, now);
    }
    const note = (into: WardDetailChange[], field: keyof Unit) => {
      if (current[field] !== spec[field])
        into.push({ unitId: spec.id, field, from: current[field] ?? null, to: spec[field] ?? null });
    };
    const from = plan.changes.length;
    for (const field of ["name", "referenceUnitId", "beds", "lockedBeds"] as const) note(plan.changes, field);
    for (const field of LEFT_ALONE) note(plan.notUpdated, field);
    if (plan.changes.length === from) return current;
    const moved =
      current.beds === spec.beds && current.lockedBeds === spec.lockedBeds
        ? current
        : resized(current, spec.beds, spec.lockedBeds, state, plan.refusals);
    const next: Unit = { ...moved, name: spec.name };
    if (spec.referenceUnitId === undefined) delete next.referenceUnitId;
    else next.referenceUnitId = spec.referenceUnitId;
    return next;
  });
  const kept = new Set(wards.map((ward) => ward.id));
  const others = { ...state, units: [] };
  for (const unit of state.units) {
    if (kept.has(unit.id)) continue;
    plan.removed.push({ unitId: unit.id, name: unit.name });
    // Any record at all, open or closed: a record is never left naming a ward that is gone.
    if (names(others, unit.id))
      plan.refusals.push(`${unit.name} (${unit.id}): records still name this ward, so it cannot be removed.`);
  }
  if (plan.refusals.length || !(plan.changes.length || plan.added.length || plan.removed.length)) return plan;
  const next = { ...state, units };
  if (!isValidSharedWardFlowState(next))
    plan.refusals.push("The updated workspace would not pass its own save check, so nothing is changed.");
  else plan.state = next;
  return plan;
}
