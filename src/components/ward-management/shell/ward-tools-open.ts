"use client";

import { openWardDrawer } from "./ward-drawer-bus";
import type { ToolsSheetToolId } from "../tools/ward-tools-sheet";
import type { Cohort } from "../ward-model";
import type { ReferralGender } from "../ward-model-vocabulary";

const TOOLS_TOOL_EVENT = "ward-flow-tools-open-tool";

/**
 * Lives in the shell beside the drawer bus, so any screen (Settings' Open Demo) can open a tool
 * without importing another screen. tools/ward-tools-open.ts re-exports it.
 */

/**
 * L11-2 (approved 1 Dec 2026): Find a bed opened for one patient starts at that patient's age group
 * and recorded gender. Never legal status (D-309): the finder asks for it afresh.
 */
export type BedFinderPreset = {
  cohort: Cohort;
  gender?: ReferralGender;
  bed?: "locked" | "open";
  /** REG-81: opened from Capacity for the one bed type that is short, not for a patient. */
  shortage?: boolean;
};

let pendingBedFinderPreset: BedFinderPreset | undefined;

/** The preset the last request carried, read when the finder draws. */
export function peekBedFinderPreset(): BedFinderPreset | undefined {
  return pendingBedFinderPreset;
}

/** The finder has read it; a later opening without a patient starts from the plain filters. */
export function clearBedFinderPreset() {
  pendingBedFinderPreset = undefined;
}

/** Opens the Tools sheet at one tool: the Board time pills use it to reach the one Demo panel. */
export function requestToolsTool(tool: ToolsSheetToolId, returnFocus?: HTMLElement, preset?: BedFinderPreset) {
  // Every request sets it, so a preset never outlives the opening it was made for.
  pendingBedFinderPreset = tool === "bed-finder" ? preset : undefined;
  openWardDrawer("tools");
  window.dispatchEvent(new CustomEvent(TOOLS_TOOL_EVENT, { detail: { tool, returnFocus } }));
}

export function subscribeToolsTool(onTool: (tool: ToolsSheetToolId, returnFocus?: HTMLElement) => void) {
  function handler(event: Event) {
    const detail = (event as CustomEvent<{ tool?: ToolsSheetToolId; returnFocus?: HTMLElement }>).detail;
    if (detail?.tool) onTool(detail.tool, detail.returnFocus);
  }
  window.addEventListener(TOOLS_TOOL_EVENT, handler);
  return () => window.removeEventListener(TOOLS_TOOL_EVENT, handler);
}
