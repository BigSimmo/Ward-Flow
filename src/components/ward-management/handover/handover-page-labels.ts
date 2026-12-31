import type { HandoverGrouping } from "./handover-model";
import { GROUPING_LABEL } from "./handover-view-state";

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
