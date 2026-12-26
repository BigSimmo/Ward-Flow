import { useCallback } from "react";
import { copyTextToClipboard } from "@/components/ward-management/ward-clipboard";
import type { ClockZoneLabel, Instant } from "@/components/ward-management/ward-clock";
import { announceToWardShell } from "@/components/ward-management/shell/ward-live-region";
import { isbarText, summaryText, type HandoverRow, type RowGroup } from "./handover-model";
import { watchLine, type WatchRow } from "./needs-watching";

type CopyInputs = {
  groups: RowGroup[];
  /** Q7 (26 Dec 2026): the copy opens with the same people the page and the print do. */
  watching: readonly WatchRow[];
  scopeLabel: string;
  shiftLine: string;
  now: Instant;
  zone: ClockZoneLabel;
  dayZero?: Date;
  rowCount: number;
  readyBeds: (unitId: string) => number;
  setCopied: (copied: boolean) => void;
};

/**
 * The handover page's two copy actions: the whole sheet as text, and one patient's ISBAR. Each says
 * what happened in the live region, and a copy the browser blocks says so rather than failing quietly.
 */
export function useHandoverCopy({
  groups,
  watching,
  scopeLabel,
  shiftLine,
  now,
  zone,
  dayZero,
  rowCount,
  readyBeds,
  setCopied,
}: CopyInputs) {
  const copySummary = useCallback(() => {
    const text = summaryText(
      groups,
      scopeLabel,
      shiftLine,
      now,
      now,
      zone,
      dayZero,
      watching.map((row) => watchLine(row)),
    );
    void copyTextToClipboard(text).then(
      () => {
        setCopied(true);
        announceToWardShell(`Summary copied, ${rowCount} synthetic patients.`);
      },
      () => announceToWardShell("Copy was blocked by the browser."),
    );
  }, [groups, watching, scopeLabel, shiftLine, now, zone, dayZero, rowCount, setCopied]);
  const copyIsbar = useCallback(
    (row: HandoverRow) => {
      void copyTextToClipboard(isbarText(row, now, readyBeds, dayZero)).then(
        () => announceToWardShell(`ISBAR for ${row.name} copied.`),
        () => announceToWardShell("Copy was blocked by the browser."),
      );
    },
    [now, readyBeds, dayZero],
  );
  return { copySummary, copyIsbar };
}
