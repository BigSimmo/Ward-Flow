import type { AuditEvent } from "../ward-audit";
import type { Movement, Unit } from "../ward-model";
import type { Instant } from "../ward-clock";
import type { WardFlowRole } from "../ward-flow-roles";
import {
  candidateReason,
  eligibility,
  placementFit,
  type EligibilityVerdict,
  type ReadyBedsLookup,
} from "../ward-eligibility";
import { shortlistVerdict } from "../ward-derivations";

/** Every ward of the person's age group with its shortlist verdict, for the patient page's Ask wards. */
export function transitCandidates(
  movement: Movement,
  units: readonly Unit[],
  now: Instant,
  ready: ReadyBedsLookup | undefined,
) {
  return units
    .filter((unit) => unit.cohort === movement.cohort)
    .map((unit) => ({
      unit,
      verdict: shortlistVerdict(movement, unit, eligibility(movement, unit, now, ready), ready),
    }));
}

/** REG-242: the check that decided the ward's group, never another that also fails. */
export function decidingReason(verdict: EligibilityVerdict): string {
  return placementFit(verdict).gate?.detail ?? candidateReason(verdict);
}

/** R2-11-1: this desk's own step on this journey, never another desk's entry on it. */
export function isOwnMovementStep(event: AuditEvent, movementId: string, role: WardFlowRole | undefined): boolean {
  return event.actor.role === role && event.subject.kind === "movement" && event.subject.movementId === movementId;
}
