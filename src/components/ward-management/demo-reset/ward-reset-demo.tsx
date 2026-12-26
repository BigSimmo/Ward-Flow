"use client";

import { useState, type ReactNode } from "react";

import { Dialog, useOptionalToast } from "@/components/wf";

import { useWardShellAuthority } from "../shell/ward-shell-public-context";
import { resetWardDemoBrowserState } from "../ward-browser-data";
import { useOptionalWardFlowSelect, useWardFlowSelect } from "../ward-flow-provider";
import { useWardRaise } from "../ward-flow-raise";
import { scenarioLabels } from "../ward-scenarios";
import type { WardCommandOutcome } from "../ward-shared-client";
import { RESET_KEEPS_CLOCK, demoDataReach } from "./ward-demo-reset";

/**
 * Reset demo's one home (D-693): the account menu on desktop and iPad, and the account rows of the
 * phone Menu. It moved from the Tools Demo panel with its confirm and its rules unchanged:
 *
 * - offered only where demo controls are on, and never to an executive or outside a demo world;
 * - DA-10: it asks first, and says the demo was reset only when the world really reloaded. A refused
 *   reset says nothing changed; a failed shared save says it is not confirmed;
 * - F-65 and K8: an accepted reset also clears this browser's demo-day leftovers and, on this
 *   device's own demo, the saved demo day and the desk.
 *
 * The result is a toast, because the menu that asked has closed. Draw `confirm` outside the menu.
 */
export function useResetDemo(onConfirmed?: () => void): { offered: boolean; ask: () => void; confirm: ReactNode } {
  const world = useOptionalWardFlowSelect("demoControlsAvailable");
  const executive = useWardShellAuthority()?.role === "executive";
  const offered = world !== null && world.demoControlsAvailable !== false && !executive;
  const [asking, setAsking] = useState(false);
  // A confirm is dropped when demo controls go off, so it never reopens by itself (DA-10).
  if (asking && !offered) setAsking(false);
  return {
    offered,
    ask: () => setAsking(true),
    confirm: asking && offered ? <ResetDemoConfirm onClose={() => setAsking(false)} onConfirmed={onConfirmed} /> : null,
  };
}

/** Mounted only while it asks, so a closed menu never follows the clock or the world. */
function ResetDemoConfirm({ onClose, onConfirmed }: { onClose: () => void; onConfirmed?: () => void }) {
  const { scenario, shared, worldGeneration, clearDemoDeviceState } = useWardFlowSelect(
    "scenario",
    "shared",
    "worldGeneration",
    "clearDemoDeviceState",
  );
  const raise = useWardRaise("demo");
  const toast = useOptionalToast();
  const isShared = shared?.enabled === true;
  const reach = demoDataReach(isShared);
  const label = scenarioLabels[scenario];

  function reset() {
    const notConfirmed = () =>
      toast?.push({
        tone: "warning",
        title: "Check the demo",
        body: "The reset was not confirmed. Refresh the page and check the board before trying again.",
        wrap: true,
      });
    const settle = (outcome: WardCommandOutcome | void) => {
      // An old desk or world must never announce into the one that replaced it.
      if (!outcome || outcome.isCurrent?.() === false) return;
      if (outcome.status === "failed") {
        if (outcome.message) toast?.push({ tone: "warning", title: outcome.message, wrap: true });
        else notConfirmed();
        return;
      }
      if (
        outcome.status !== "accepted" ||
        (outcome.generation !== undefined && outcome.generation === worldGeneration)
      ) {
        toast?.push({ tone: "warning", title: "The demo was not reset", body: "Nothing changed." });
        return;
      }
      if (!isShared) clearDemoDeviceState?.();
      resetWardDemoBrowserState({ desk: !isShared });
      toast?.push({ tone: "success", title: "Demo reset", body: `${label} reset to its start ${reach}.`, wrap: true });
    };
    onClose();
    onConfirmed?.();
    const outcome = raise("RESET_SCENARIO");
    if (outcome && "then" in outcome) void outcome.then(settle, notConfirmed);
    else settle(outcome);
  }

  return (
    <Dialog
      open
      onClose={onClose}
      title="Reset the demo?"
      description={`This puts ${label} back to its start and replaces the demo data ${reach}. There is no undo. ${RESET_KEEPS_CLOCK}`}
      size="sm"
      // Item 164: Back stays off here. Its answer reloads the demo, which rewrites the page's history,
      // and a dialog history entry popped at the same moment stepped the page back out of BedChart.
      closeOnBack={false}
      data-testid="ward-reset-demo-confirm"
      primary={{ label: "Reset demo", tone: "danger", onAction: reset }}
      secondary={[{ label: "Cancel", onAction: onClose }]}
    />
  );
}
