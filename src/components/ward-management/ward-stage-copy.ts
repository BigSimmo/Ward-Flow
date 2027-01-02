import { BACK_AT_SENDING_ED } from "@/components/ward-management/ward-change-reasons";
import type { Movement, MovementStage } from "@/components/ward-management/ward-model";

/**
 * WHAT A COORDINATOR READS FOR EACH MOVEMENT STAGE.
 *
 * `MovementStage`'s own values are raw lifecycle identifiers (`accepted_awaiting_bed`), never
 * display text. A screen renders these labels, never the identifier.
 *
 * 🔴 **THIS LIVES IN ITS OWN MODULE SO THE REDUCER CAN USE IT, AND THAT IS THE WHOLE REASON.**
 *
 * Owner ruling O-16.8, 2026-09-11: the reducer's refusal messages must use these labels rather than
 * printing the raw identifier at a coordinator. They could not, while this constant lived in
 * `ward-derivations.ts` — that module imports FROM the reducer, so importing back would close a
 * cycle, and it also imports `lucide-react`, which would drag icon components into pure domain
 * logic.
 *
 * ⚠️ **The constant itself depends on nothing but `MovementStage`.** So the obstacle was never the
 * constant; it was the module it happened to sit in. `ward-derivations.ts` re-exports it, so every
 * existing importer is untouched.
 *
 * ⚠️ **ONE LABEL SET, NEVER TWO.** These are on seven screens and a coordinator already reads them
 * there. A sentence that sits awkwardly around a label is recast AROUND the label — a mid-sentence
 * variant would be two wordings for one state, which is the defect archived D-32 forbids arriving as a fix.
 */
export const stageCopy: Record<MovementStage, { label: string; shortLabel: string }> = {
  placement_requested: { label: "Referred", shortLabel: "Referred" },
  destination_review: { label: "Destination review", shortLabel: "Review" },
  accepted_awaiting_bed: { label: "Accepted, awaiting bed", shortLabel: "Accepted" },
  pulled: { label: "Bed pulled", shortLabel: "Pulled" },
  handover_ready: { label: "Ready to move", shortLabel: "Ready to move" },
  moving: { label: "Moving", shortLabel: "Moving" },
  arrived: { label: "Arrived", shortLabel: "Arrived" },
};

/**
 * WT-07 (walk-through, 26 Oct 2026): the officer's Delivered records `transport.arrivedAt` and
 * leaves the journey at `moving` until the ward confirms arrival (A4-16). Every screen reads this
 * one test, so none says Moving or runs the pull clock after Delivered.
 */
export function deliveredAwaitingWard(movement: Pick<Movement, "stage" | "transport" | "closure">): boolean {
  return movement.stage === "moving" && movement.transport?.arrivedAt !== undefined && movement.closure === undefined;
}

/**
 * Together-X1b-3 (master stress test, 14 Nov 2026): `RECORD_DIVERSION` leaves the journey at
 * `moving`, open, with its bed still pulled until `RELEASE_DIVERTED_BED`. Every screen reads this
 * one test, so none says Moving, "on the way" or offers Confirm arrival for a person who is not coming.
 */
export function divertedAwaitingRelease(movement: Pick<Movement, "stage" | "transport" | "closure">): boolean {
  return movement.stage === "moving" && movement.transport?.diversion !== undefined && movement.closure === undefined;
}

/** The diverted journey's status, in the stored blocker's own terms (the bed waits to be released). */
export const DIVERTED_STATUS_LABEL = "Diverted, pulled bed to be released";

/** PJ-13 (26 Dec 2026): the crew has delivered the person and the ward has not confirmed it. One wording everywhere. */
export const ARRIVED_TO_CHECK_IN = "Arrived, ward to check in";

/** The words for a person who has left the ED for the ward: on the way until the crew delivers them. */
export function leftForWardWords(movement: Pick<Movement, "stage" | "transport" | "closure">): string {
  return deliveredAwaitingWard(movement) ? ARRIVED_TO_CHECK_IN : "On the way";
}

/** The journey's status in words: the stage label, the one delivered state, or the diverted state. */
export function movementStatusLabel(movement: Pick<Movement, "stage" | "transport" | "closure">): string {
  if (divertedAwaitingRelease(movement)) return DIVERTED_STATUS_LABEL;
  return deliveredAwaitingWard(movement) ? ARRIVED_TO_CHECK_IN : stageCopy[movement.stage].label;
}

/**
 * Transport stopped or was diverted back to the sending ED, or the person was found and brought back,
 * and nobody has recorded that they left again. Every screen reads this one test, so none says they
 * are on the road.
 */
export function backInEd(movement: Pick<Movement, "transport"> & Partial<Pick<Movement, "leftDepartmentAt">>): boolean {
  const transport = movement.transport;
  const place = transport?.found?.place ?? transport?.stoppedWhereabouts ?? transport?.diversion?.place;
  return place === BACK_AT_SENDING_ED && movement.leftDepartmentAt === undefined;
}

/** A person `backInEd` finds, in words. */
export const BACK_IN_ED_WORDS = "Back in ED after transport";

/**
 * REG-17: when a person was collected, for as long as they are on the way. The one test for a line
 * that says "In transit": a wait on transport or on the bed is over once they have been collected.
 */
export function collectedOnTheWayAt(movement: Pick<Movement, "stage" | "transport">): number | undefined {
  if (movement.transport?.cancelledAt !== undefined || movement.stage === "arrived" || backInEd(movement))
    return undefined;
  return movement.transport?.collectedAt;
}

/**
 * WORDS-1: a list's group heads and Find's Stage filter use the stage strip's own words for every stage
 * (Referred, Review, Accepted, Pulled, Ready to move, Moving), so one stage has one name on one screen.
 * The drawer timeline and the patient page keep every full label (`stageCopy[stage].label`).
 */
export function stageGroupLabel(stage: MovementStage): string {
  return stageCopy[stage].shortLabel;
}
