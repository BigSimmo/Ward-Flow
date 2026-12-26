"use client";

import { useMemo } from "react";

import { activeTaskItems } from "@/components/ward-management/ward-act-now-items";
import { movementNextStep, type MovementNextStep } from "@/components/ward-management/movements/movement-next-step";
import { nextStepWords } from "@/components/ward-management/movements/movement-status-sentence";
import type { InboxItem } from "@/components/ward-management/ward-derivations";
import { useOptionalWardFlowSelect, useWardFlowClock } from "@/components/ward-management/ward-flow-provider";
import { INBOX_CATEGORIES } from "@/components/ward-management/ward-inbox-reducer";

/**
 * Item 51 (mock-up): the one line under a person's name, "Next step: <step> · Waiting on: <who>".
 * REG-60: the step and who it waits on come from the shared next-step rule (`movementNextStep`), as
 * Movements shows them. A task row's title names what is late ("Transport booking overdue"), never the
 * step, so this person's red row follows the step as its own part. With no step to give (a journey this
 * desk sees in part), the step is the page's own and nobody is named.
 */

/** Red rows that only say an accepted bed is not pulled yet: the step "Pull the bed" already says it. */
const SAID_BY_THE_STEP = [
  INBOX_CATEGORIES.bed_agreed_pull.idPrefix,
  INBOX_CATEGORIES.target_transfer_acceptance.idPrefix,
];

export function nextStepLine(
  items: readonly InboxItem[],
  movementId: string,
  step: Pick<MovementNextStep, "label" | "owner"> | null | undefined,
  fallbackStep: string | undefined,
): string | null {
  const label = step?.label ?? fallbackStep;
  if (!label) return null;
  const urgent = items
    .filter(
      (item) =>
        item.movementId === movementId &&
        item.tone === "danger" &&
        !SAID_BY_THE_STEP.some((prefix) => item.id.startsWith(prefix)),
    )
    // The one that has waited longest, as Open next takes them.
    .sort((a, b) => (a.since ?? Number.POSITIVE_INFINITY) - (b.since ?? Number.POSITIVE_INFINITY))[0];
  return [nextStepWords({ label, owner: step?.owner ?? "not recorded" }), urgent?.title].filter(Boolean).join(" · ");
}

/** This person's next-step line, from the shared task rows. Null outside a ward provider. */
export function usePersonNextLine(movementId: string | undefined, fallbackStep: string | undefined): string | null {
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
  const now = useWardFlowClock(0);
  return useMemo(() => {
    if (!state || !movementId) return null;
    const rows = activeTaskItems(
      { ...state, stuckHandoverMinutes: state.configuration.transportBookedTargetMinutes },
      now,
    );
    const movement = state.movements.find((row) => row.id === movementId);
    return nextStepLine(rows, movementId, movement && movementNextStep(movement), fallbackStep);
  }, [state, movementId, fallbackStep, now]);
}
