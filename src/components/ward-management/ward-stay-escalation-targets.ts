import type { WardFlowRole } from "./ward-flow-roles";

/**
 * 22d (Josh approved 4 Dec 2026): the roles a delayed discharge can be escalated to, and their
 * labels. Kept apart from the reducer slice so page code can read them without loading it.
 */
export const STAY_ESCALATION_TARGETS = [
  "bed_manager",
  "executive",
  "coordinator",
] as const satisfies readonly WardFlowRole[];
export type StayEscalationTarget = (typeof STAY_ESCALATION_TARGETS)[number];

export const STAY_ESCALATION_TARGET_LABELS: Record<StayEscalationTarget, string> = {
  bed_manager: "Bed manager",
  executive: "Executive",
  coordinator: "Coordinator",
};
