import { copyTextToClipboard } from "@/components/ward-management/ward-clipboard";
import { formatSheetMoment } from "@/components/ward-management/ward-clock";

import type { DischargeWorkspaceState } from "./use-discharge-workspace-state";

/** Copies the Now list's counts, which are bed releases (History keeps its own admission-record summary). */
export function copyNowSummary(
  base: Pick<
    DischargeWorkspaceState,
    "now" | "dayZero" | "releaseGroups" | "datePassed" | "bedDaysPast" | "setCopyNote"
  >,
  toWorkCount: number,
  openCount: number,
) {
  const groups = base.releaseGroups;
  const text =
    `Discharges, by bed, as of ${formatSheetMoment(base.now, base.dayZero)}. ` +
    `${toWorkCount} to work now of ${openCount} open: ${groups.blocked.length} held up, ` +
    `${groups.confirmed.length} confirmed, ${groups.expected.length} expected · ` +
    `${groups["discharged-today"].length} discharged in the last 24 hours. ` +
    `${base.datePassed.length} past the ward's date, ${base.bedDaysPast} bed days.`;
  copyTextToClipboard(text).then(
    () => base.setCopyNote("Summary copied."),
    () => base.setCopyNote("Copying is not available in this browser."),
  );
}
