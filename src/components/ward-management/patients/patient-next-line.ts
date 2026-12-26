"use client";

import { useMemo } from "react";

import { activeTaskItems } from "@/components/ward-management/ward-act-now-items";
import type { InboxItem } from "@/components/ward-management/ward-derivations";
import { useEffectiveWardAccess } from "@/components/ward-management/shell/ward-access-store";
import type { Movement, Unit } from "@/components/ward-management/ward-model";
import { useSenderPresentation } from "@/components/ward-management/ward-sender-presentation";
import { awaitingWardAnswer } from "@/components/ward-management/ward-waitlist";
import { useOptionalWardFlowSelect, useWardFlowClock } from "@/components/ward-management/ward-flow-provider";

/**
 * Item 51 (mock-up): the one line under a person's name, "Next step: <step> · Waiting on: <who>".
 * It reads the same task rows Home's Open next and Alerts read: the row's title is the step and its
 * owner is who it waits on. "Waiting on" is read from that row, never worked out afresh, so it is
 * only as right as the row. With no row for this person, the step is the journey's own next step and
 * nobody is named.
 *
 * RR-11 (D-443 item 1 with D-451 item 3): while the bed is still being sought the line leads with
 * "No bed yet", and with no task row it waits on the wards still to answer (`askedWards`).
 */
export function nextStepLine(
  items: readonly InboxItem[],
  movementId: string,
  fallbackStep: string | undefined,
  /** Set only while the bed is still being sought: the wards still to answer that this viewer may see. */
  askedWards?: readonly string[],
): string | null {
  const lead = askedWards ? "No bed yet · " : "";
  const mine = items
    .filter((item) => item.movementId === movementId)
    // Red first, then the one that has waited longest, as Open next takes them.
    .sort(
      (a, b) =>
        Number(b.tone === "danger") - Number(a.tone === "danger") ||
        (a.since ?? Number.POSITIVE_INFINITY) - (b.since ?? Number.POSITIVE_INFINITY),
    )[0];
  if (mine) return `${lead}Next step: ${mine.title} · Waiting on: ${mine.owner}`;
  if (askedWards) return `${lead}Waiting on: ${askedWards.join(", ") || "no one named"}`;
  return fallbackStep ? `Next step: ${fallbackStep} · Waiting on: no one named` : null;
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
    return nextStepLine(rows, movementId, fallbackStep, asked);
  }, [state, movement, movementId, fallbackStep, bedSought, role, sender, now]);
}
