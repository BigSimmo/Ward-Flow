"use client";

import { type Movement } from "@/components/ward-management/ward-model";

import {
  tierDueSoonAfterMinutes,
  tierOverdueAfterMinutes,
  tierOverdueRuleText,
} from "@/components/ward-management/ward-shared-figures";
import { allClinicalValuesSigned } from "@/components/ward-management/ward-clinical-values";

/**
 * Tier targets for the queue. L4 (site review, 12 Oct 2026): Home used its own 8h/24h/72h while
 * Settings ("Tier 1 overdue after 1h") and the Referrals board used 1h/4h/24h, so one patient was
 * overdue on one page and not on another. Every marker now reads the one rule,
 * `tierOverdueAfterMinutes` (`ward-shared-figures.ts`). A row is overdue past its target and "due
 * in" within the hour (or half the window, if shorter) before it. Signed for the prototype (D-56).
 * Audit M5, D-210 (Josh, 14 Nov 2026): the windows count from the referral (`tierWaitFromReferral`).
 */
export function queueWaitThresholds(urgency: number): { dueSoon: number; overdue: number } {
  return { dueSoon: tierDueSoonAfterMinutes(urgency), overdue: tierOverdueAfterMinutes(urgency) };
}

/** Shown wherever the tier targets drive a figure. The status is read from
 *  `ward-clinical-values.ts`, so the note changes by itself once the tier values are signed. */
export const TIER_TARGETS_NOTE = `${tierOverdueRuleText()}, ${
  allClinicalValuesSigned(["tierOneOverdue", "tierTwoOverdue", "tierThreeOverdue", "anyTierOverdue"])
    ? "signed for the prototype"
    : "pending clinical sign-off"
}`;

/** Home flow mock-up (Q340): the five stages, in the order a person moves through them. */
export const FLOW_STAGES = [
  { id: "referral", label: "Referral", next: "Decide" },
  // D-220 (Josh, 14 Nov 2026): no ward has accepted yet. "Need a bed" is Capacity's wider figure.
  { id: "bed", label: "No ward yet", next: "Find a bed" },
  { id: "agreed", label: "Bed agreed", next: "Pull the bed" },
  { id: "ready", label: "Ready to move", next: "Record transport booking" },
  { id: "moving", label: "Moving", next: "Check in" },
] as const;
export type FlowStageId = (typeof FLOW_STAGES)[number]["id"];

/** The stage a movement is in, read only from its recorded stage and transport. */
export function flowStageOf(movement: Movement): Exclude<FlowStageId, "referral"> {
  // The recorded stage decides: an arrival plan can be set before collection (SET_ARRIVAL_DETAILS).
  if (movement.stage === "moving") return "moving";
  if (movement.stage === "handover_ready") return "ready";
  if (movement.stage === "accepted_awaiting_bed" || movement.stage === "pulled") return "agreed";
  return "bed";
}
