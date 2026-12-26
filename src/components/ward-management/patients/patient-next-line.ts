"use client";

import { useMemo } from "react";

import { activeTaskItems } from "@/components/ward-management/ward-act-now-items";
import { movementNextStep, type MovementNextStep } from "@/components/ward-management/movements/movement-next-step";
import type { InboxItem } from "@/components/ward-management/ward-derivations";
import { useEffectiveWardAccess } from "@/components/ward-management/shell/ward-access-store";
import type { Movement, Unit } from "@/components/ward-management/ward-model";
import { useSenderPresentation } from "@/components/ward-management/ward-sender-presentation";
import { awaitingWardAnswer } from "@/components/ward-management/ward-waitlist";
import { useOptionalWardFlowSelect, useWardFlowClock } from "@/components/ward-management/ward-flow-provider";
import { INBOX_CATEGORIES } from "@/components/ward-management/ward-inbox-reducer";

/**
 * Item 51 (mock-up): the one line under a person's name, "Next step: <step> · Waiting on: <who>".
 * REG-60: the step and who it waits on come from the shared next-step rule (`movementNextStep`), as
 * Movements shows them. A task row's title names what is late ("Transport booking overdue"), never the
 * step, so this person's red row follows the step as its own part. With no step to give (a journey this
 * desk sees in part), the step is the page's own and nobody is named.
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
  movementId: string,
  step: Pick<MovementNextStep, "label" | "owner"> | null | undefined,
  fallbackStep: string | undefined,
  /** Set only while the bed is still being sought: the wards still to answer that this viewer may see. */
  askedWards?: readonly string[],
): string | null {
  const label = step?.label ?? (askedWards ? undefined : fallbackStep);
  if (!label && !askedWards) return null;
  const urgent = items
    .filter(
      (item) =>
        item.movementId === movementId &&
        item.tone === "danger" &&
        !SAID_BY_THE_STEP.some((prefix) => item.id.startsWith(prefix)),
    )
    // The one that has waited longest, as Open next takes them.
    .sort((a, b) => (a.since ?? Number.POSITIVE_INFINITY) - (b.since ?? Number.POSITIVE_INFINITY))[0];
  const waitingOn = askedWards?.join(", ") || step?.owner || "not recorded";
  return [askedWards && "No bed yet", label && `Next step: ${label}`, `Waiting on: ${waitingOn}`, urgent?.title]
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

/** This person's next-step line, from the shared task rows. Null outside a ward provider. */
export function usePersonNextLine(
  movement: Movement | undefined,
  fallbackStep: string | undefined,
  bedSought: boolean,
): string | null {
  const movementId = movement?.id;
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
  const now = useWardFlowClock(0);
  return useMemo(() => {
    if (!state || !movementId) return null;
    const rows = activeTaskItems(
      { ...state, stuckHandoverMinutes: state.configuration.transportBookedTargetMinutes },
      now,
    );
    const asked =
      bedSought && movement
        ? askedWardNames(movement, state.units, { role, restricted: sender.movementFor(movement) !== undefined })
        : undefined;
    return nextStepLine(rows, movementId, movement && movementNextStep(movement), fallbackStep, asked);
  }, [state, movement, movementId, fallbackStep, bedSought, role, sender, now]);
}
