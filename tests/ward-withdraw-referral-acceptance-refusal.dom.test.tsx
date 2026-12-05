import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { WithdrawReferralAcceptance } from "@/components/ward-management/referrals/withdraw-referral-acceptance";
import { STEP_BACK_REASONS, stepBackReasonLabels, type StepBackReason } from "@/components/ward-management/ward-model";
import type { WardCommandOutcome } from "@/components/ward-management/ward-shared-client";

/*
 * 5 Dec 2026 audit: the D-334 "Withdraw acceptance" dialog used to close even when the save was
 * refused (for example a bed journey started meanwhile). It now reads the save result.
 */
afterEach(cleanup);

const TEST_ID = "withdraw-test";

async function openAndConfirm(
  onWithdraw: (reason: StepBackReason) => WardCommandOutcome | Promise<WardCommandOutcome>,
) {
  render(<WithdrawReferralAcceptance wardName="Ward A" heldBedNumber={3} onWithdraw={onWithdraw} testId={TEST_ID} />);
  fireEvent.click(screen.getByTestId(TEST_ID));
  const dialog = await screen.findByTestId(`${TEST_ID}-dialog`);
  fireEvent.click(screen.getByLabelText(stepBackReasonLabels[STEP_BACK_REASONS[0]]));
  fireEvent.click(screen.getByTestId(`${TEST_ID}-confirm`));
  return dialog;
}

describe("Withdraw acceptance dialog (D-334)", () => {
  it("stays open and says why when the save is refused", async () => {
    const onWithdraw = vi.fn(() => ({
      commandId: "c1",
      status: "refused" as const,
      message: "A bed journey has started for this referral.",
    }));
    await openAndConfirm(onWithdraw);
    const failure = await screen.findByTestId(`${TEST_ID}-failure`);
    expect(failure).toHaveTextContent(/Not recorded/);
    expect(screen.getByTestId(`${TEST_ID}-dialog`)).toBeInTheDocument();
  });

  it("closes once the save is accepted", async () => {
    const onWithdraw = vi.fn(() => ({ commandId: "c2", status: "accepted" as const }));
    await openAndConfirm(onWithdraw);
    await waitFor(() => expect(screen.queryByTestId(`${TEST_ID}-dialog`)).toBeNull());
    expect(onWithdraw).toHaveBeenCalledTimes(1);
  });
});
