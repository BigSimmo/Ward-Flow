// F69 and DA-070 (26 Dec 2026): on the ward page's Referrals tab, Accept asks first, and accepting the
// only request waiting still says it was recorded and offers Undo. Synthetic seed data only.
import { fireEvent, render, screen, within } from "@testing-library/react";
import { expect, it, vi } from "vitest";

vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/navigation")>()),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
}));

import { ToastProvider } from "@/components/wf";
import { useWardFlow, WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import { awaitingWardAnswer } from "@/components/ward-management/ward-waitlist";
import { WardReferralsTabBody } from "@/components/ward-management/ward/ward-referrals-tab-body";

const WARD = "gry-adult-secure";

function Tab() {
  const { units, movements } = useWardFlow();
  const waiting = movements.filter((row) => row.stage === "destination_review" && awaitingWardAnswer(row, WARD));
  return (
    <WardReferralsTabBody
      unit={units.find((unit) => unit.id === WARD)!}
      waiting={0}
      bedRequests={waiting.length}
      onAccept={vi.fn()}
      onPull={vi.fn()}
    />
  );
}

it("records nothing on the first press, then says so and offers Undo for the last request", async () => {
  render(
    <ToastProvider>
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <Tab />
      </WardFlowProvider>
    </ToastProvider>,
  );
  expect(await screen.findByTestId("ward-referrals-total")).toHaveTextContent(
    "1 to answer1 bed request · 0 ward referrals",
  );
  const card = await screen.findByTestId("ward-referrals-answer");
  fireEvent.click(within(card).getByRole("button", { name: "Accept" }));
  expect(within(card).getByTestId(/^ward-incoming-/)).toBeInTheDocument();
  fireEvent.click(within(screen.getByTestId("ward-accept-dialog")).getByRole("button", { name: "Accept" }));
  expect(await screen.findByText(/^Accepted in principle for /)).toBeInTheDocument();
  expect(screen.getByRole("button", { name: /Undo/ })).toBeInTheDocument();
  expect(screen.queryByTestId("ward-referrals-total")).toBeNull();
  expect(screen.getByTestId("ward-referrals-bed-requests")).not.toBeVisible();
});
