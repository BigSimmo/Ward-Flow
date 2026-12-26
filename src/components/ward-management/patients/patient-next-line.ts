"use client";

import { useMemo } from "react";

import { activeTaskItems } from "@/components/ward-management/ward-act-now-items";
import { deskNextStep, nextStepAction } from "@/components/ward-management/movements/movement-next-step";
import type { InboxItem } from "@/components/ward-management/ward-derivations";
import { useOptionalWardFlowSelect } from "@/components/ward-management/ward-flow-provider";
import { INBOX_CATEGORIES } from "@/components/ward-management/ward-inbox-reducer";
import type { Movement } from "@/components/ward-management/ward-model";
import type { SenderMovementPartialView } from "@/components/ward-management/ward-partial-view-contract";
import { useSenderPresentation } from "@/components/ward-management/ward-sender-presentation";

/**
 * Item 51 (mock-up): the one line under a person's name, "Next step: <step> · Waiting on: <who>".
 * REG-60, D-675: the step and who it waits on are the Movements rule, so this page, Movements and
 * Handover never name different people. A task row's title names what is late ("Transport booking
 * overdue"), never the step, so this person's red row follows the step as its own part. When this
 * desk's copy cannot say, the step is the page's own (`fallbackStep`) and nobody is named.
 */

/** Red rows that only say an accepted bed is not pulled yet: the step "Pull the bed" already says it. */
const SAID_BY_THE_STEP = [
  INBOX_CATEGORIES.bed_agreed_pull.idPrefix,
  INBOX_CATEGORIES.target_transfer_acceptance.idPrefix,
];

export function nextStepLine(
  items: readonly InboxItem[],
  movement: Movement,
  now: number,
  summary: SenderMovementPartialView | null | undefined,
  fallbackStep: string | undefined,
): string | null {
  const step = deskNextStep(movement, summary, now);
  if (!step && !fallbackStep) return null;
  const urgent = items
    .filter(
      (item) =>
        item.movementId === movement.id &&
        item.tone === "danger" &&
        !SAID_BY_THE_STEP.some((prefix) => item.id.startsWith(prefix)),
    )
    // The one that has waited longest, as Open next takes them.
    .sort((a, b) => (a.since ?? Number.POSITIVE_INFINITY) - (b.since ?? Number.POSITIVE_INFINITY))[0];
  return [
    `Next step: ${step ? nextStepAction(step) : fallbackStep}`,
    step?.action ? step.label : undefined,
    `Waiting on: ${step?.owner ?? "not recorded"}`,
    urgent?.title,
  ]
    .filter(Boolean)
    .join(" · ");
}

/** This person's next-step line, for what this desk may see of who was asked, and its red task row. */
export function usePersonNextLine(
  movement: Movement | undefined,
  now: number,
  fallbackStep: string | undefined,
): string | null {
  const sender = useSenderPresentation();
  const state = useOptionalWardFlowSelect(
    "movements",
    "units",
    "configuration",
    "inboxSnoozes",
    "leaveBeds",
    "admissions",
    "patients",
    "referrals",
    "supportNotifications",
    "plannedAdmissions",
    "broadcastAlerts",
  );
  const rows = useMemo(
    () =>
      state
        ? activeTaskItems({ ...state, stuckHandoverMinutes: state.configuration.transportBookedTargetMinutes }, now)
        : [],
    [state, now],
  );
  return movement ? nextStepLine(rows, movement, now, sender.movementFor(movement), fallbackStep) : null;
}
