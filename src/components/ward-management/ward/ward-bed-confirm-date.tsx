"use client";

import { Button } from "@/components/wf";
import { useRoleGate } from "@/components/ward-management/ward-role-gate";

/**
 * FE-30 (questions page no. 97, 26 Dec 2026): the bed page's Confirmed row, with the walk-round's own
 * "Confirm discharge date" beside "Not yet confirmed". A desk that may never confirm sees words only.
 */
export function BedConfirmedValue({ words, onConfirm }: { words: string; onConfirm?: () => void }) {
  const gate = useRoleGate()("CONFIRM_BED_RELEASE");
  if (!onConfirm || gate.never === true) return words;
  return (
    <>
      {words}{" "}
      <Button
        variant="sec"
        size="sm"
        disabledReason={gate.allowed ? undefined : gate.reason}
        onClick={onConfirm}
        data-testid="ward-bed-confirm-date"
      >
        Confirm discharge date
      </Button>
    </>
  );
}
