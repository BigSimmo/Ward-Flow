"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import { CircleX } from "lucide-react";
import { Button } from "@/components/wf";
import { withLoadRetry } from "@/components/ward-management/load-retry";
import type { WardCommandDispatch } from "@/components/ward-management/ward-shared-client";
import type { StepBackReason } from "@/components/ward-management/ward-model";

// Phone script budget (3 Dec 2026): the reason dialog loads only once the button is pressed.
const WithdrawReferralAcceptanceDialog = dynamic(
  withLoadRetry(() => import("./withdraw-referral-acceptance-dialog").then((m) => m.WithdrawReferralAcceptanceDialog)),
  { ssr: false },
);

/**
 * D-334 (Josh, 2 Dec 2026): the coordinator takes back a ward's "yes" on a referral with no bed
 * journey, after the 5-minute Undo has run out. The same act and reason list as the journey's
 * "Withdraw acceptance" (`movement-workspace-cockpit.tsx`), asked in a short dialog because a
 * referral row has no room for the reason.
 */
export function WithdrawReferralAcceptance({
  wardName,
  heldBedNumber,
  onWithdraw,
  testId,
}: {
  wardName: string;
  heldBedNumber: number | undefined;
  onWithdraw: (reason: StepBackReason) => ReturnType<WardCommandDispatch> | undefined;
  testId: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      {/* Icon only: the decided row's action column holds Pull bed beside it, as the bed-board link does. */}
      <Button
        variant="ghost"
        size="sm"
        iconOnly
        icon={CircleX}
        aria-label={`Withdraw ${wardName}'s acceptance`}
        title="Withdraw acceptance"
        data-testid={testId}
        onClick={() => setOpen(true)}
      />
      {open ? (
        <WithdrawReferralAcceptanceDialog
          wardName={wardName}
          heldBedNumber={heldBedNumber}
          onWithdraw={onWithdraw}
          onClose={() => setOpen(false)}
          testId={testId}
        />
      ) : null}
    </>
  );
}
