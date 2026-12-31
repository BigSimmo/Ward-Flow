"use client";

import { useMemo } from "react";

import { activeTaskItems } from "@/components/ward-management/ward-act-now-items";
import {
  deskNextStep,
  ESCALATED_STEP_LABEL,
  nextStepAction,
} from "@/components/ward-management/movements/movement-next-step";
import { isNoEligibleItem } from "@/components/ward-management/movements/use-no-eligible-ward";
import type { InboxItem } from "@/components/ward-management/ward-derivations";
import { useEffectiveWardAccess } from "@/components/ward-management/shell/ward-access-store";
import { useOptionalWardFlowSelect } from "@/components/ward-management/ward-flow-provider";
import { awaitingWardAnswer } from "@/components/ward-management/ward-waitlist";
import { INBOX_CATEGORIES } from "@/components/ward-management/ward-inbox-reducer";
import type { Movement, Unit } from "@/components/ward-management/ward-model";
import type { SenderMovementPartialView } from "@/components/ward-management/ward-partial-view-contract";
import { useSenderPresentation } from "@/components/ward-management/ward-sender-presentation";

/**
 * Item 51 (mock-up): the one line under a person's name, "Next step: <step> · Waiting on: <who>".
 * REG-60, D-675: the step and who it waits on are the Movements rule, so this page, Movements and
 * Handover never name different people. A task row's title names what is late ("Transport booking
 * overdue"), never the step, so this person's red row follows the step as its own part. When this
 * desk's copy cannot say, the step is the page's own (`fallbackStep`) and nobody is named.
 *
 * RR-11 (D-443 item 1 with D-451 item 3): while the bed is still being sought the line leads with
 * "No bed yet", and it names the wards still to answer in place of "Receiving ward" (`askedWards`).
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
  /** Set only while the bed is still being sought: the wards still to answer that this viewer may see. */
  askedWards?: readonly string[],
): string | null {
  const noEligible = items.some((item) => item.movementId === movement.id && isNoEligibleItem(item));
  const step = deskNextStep(movement, summary, now, noEligible);
  // R2-7-08: never "Waiting on" the desk chosen at escalation, which was told nothing.
  const escalated = step?.label === ESCALATED_STEP_LABEL;
  const label = escalated
    ? `Ring ${step.owner}, escalation recorded only`
    : step
      ? nextStepAction(step)
      : askedWards
        ? undefined
        : fallbackStep;
  if (!label && !askedWards) return null;
  const urgent = items
    .filter(
      (item) =>
        item.movementId === movement.id &&
        item.tone === "danger" &&
        !SAID_BY_THE_STEP.some((prefix) => item.id.startsWith(prefix)),
    )
    // The one that has waited longest, as Open next takes them.
    .sort((a, b) => (a.since ?? Number.POSITIVE_INFINITY) - (b.since ?? Number.POSITIVE_INFINITY))[0];
  const waitingOn = askedWards?.join(", ") || (escalated ? undefined : step?.owner || "not recorded");
  return [
    askedWards && "No bed yet",
    label && `Next step: ${label}`,
    step?.action ? step.label : undefined,
    waitingOn && `Waiting on: ${waitingOn}`,
    urgent?.title,
  ]
    .filter(Boolean)
    .join(" · ");
}

/**
 * The wards still to answer, by name, from this desk's own copy of the journey. The desks here already
 * read those names on this page (Ask wards). A sending ward or site whose destination details are
 * restricted (D-79 item 2) gets none, nor does any other desk.
 */
export function askedWardNames(
  movement: Movement,
  units: readonly Unit[],
  viewer: { role: string; restricted: boolean },
): string[] {
  if (viewer.restricted || !["coordinator", "ed", "ward", "bed_manager"].includes(viewer.role)) return [];
  return units.filter((unit) => awaitingWardAnswer(movement, unit.id)).map((unit) => unit.name);
}

/** This person's next-step line, for what this desk may see of who was asked, and its red task row. */
export function usePersonNextLine(
  movement: Movement | undefined,
  now: number,
  fallbackStep: string | undefined,
  bedSought: boolean,
): string | null {
  const { role } = useEffectiveWardAccess();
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
  if (!movement) return null;
  const summary = sender.movementFor(movement);
  const asked =
    bedSought && state ? askedWardNames(movement, state.units, { role, restricted: summary !== undefined }) : undefined;
  return nextStepLine(rows, movement, now, summary, fallbackStep, asked);
}
