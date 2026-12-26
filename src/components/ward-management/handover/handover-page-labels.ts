import type { HandoverGrouping, HandoverSort } from "./handover-model";

export const SORT_LABEL: Record<HandoverSort, string> = {
  wait: "Longest wait first",
  tier: "Tier first",
  due: "Due first",
};

export const GROUPING_LABEL: Record<HandoverGrouping, string> = {
  meet: "Group: meeting order",
  ed: "Group: emergency department",
  ward: "Group: destination ward",
  owner: "Group: owner",
  none: "No groups",
};

/** "Meeting order" from "Group: meeting order", for the arrange button and the Group menu. */
export function groupingName(id: HandoverGrouping): string {
  return GROUPING_LABEL[id].replace("Group: ", "").replace(/^./, (first) => first.toUpperCase());
}

export const GROUP_TONE = {
  act: "danger",
  urg: "danger",
  due: "warning",
  rel: "warning",
  bed: "neutral",
  acc: "neutral",
  mov: "info",
} as const;
