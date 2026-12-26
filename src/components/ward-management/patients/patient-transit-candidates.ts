import type { AuditEvent } from "../ward-audit";
import type { Movement, Unit } from "../ward-model";
import type { Instant } from "../ward-clock";
import type { WardFlowRole } from "../ward-flow-roles";
import { lockedForOpenBedNeed } from "@/components/ward-management/ward-bed-designation";
import {
  acceptsWaitingForBed,
  candidateReason,
  eligibility,
  placementFit,
  readyBedsFor,
  staleCountWords,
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

/** One ward not asked yet, as the Find a ward list draws it. */
export function notAskedRow(
  { unit, verdict }: { unit: Unit; verdict: EligibilityVerdict },
  movement: Movement,
  ready: ReadyBedsLookup | undefined,
  now: Instant,
) {
  const kind = placementFit(verdict).kind;
  return {
    unit,
    fit: kind === "fits" || kind === "stale_count",
    ready: readyBedsFor(unit, ready),
    ...(kind === "stale_count" ? { stale: staleCountWords(unit, now) } : {}),
    ...(kind === "not_suitable" ? { unsuitable: true } : {}),
    ...(kind === "no_bed" && !unit.isClosed && acceptsWaitingForBed(verdict) ? { noBed: true } : {}),
    // D-228: a fully locked ward for a movement that needs an open bed reads "Locked", not "Fits".
    ...(lockedForOpenBedNeed(movement, unit) ? { locked: true } : {}),
    reason: decidingReason(verdict),
  };
}
