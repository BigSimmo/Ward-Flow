// Review 20 Dec 2026 (Ward desk): a ward's "Accept referral" in its own referral inbox says what it
// recorded, names the person, and offers the same timed Undo as Pull, Release and Decline (D-187,
// D-192, D-326). Undo puts the referral back with this ward, waiting for its answer. Synthetic data only.
import "@testing-library/jest-dom/vitest";
import { useEffect, useRef } from "react";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { WardReferralInbox } from "@/components/ward-management/referrals/ward-referral-inbox";
import { WardFlowProvider, useWardFlow } from "@/components/ward-management/ward-flow-provider";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import { ToastProvider } from "@/components/wf/toast-provider";

const UNIT = seedWardFlowState().units.find((unit) => unit.cohort === "Adult")!;

// The ward's own desk: the inbox answers as this ward (`actingUnitId` from the route).
vi.mock("next/navigation", () => ({
  usePathname: () => `/bedchart/ward/${encodeURIComponent(UNIT.id)}`,
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
}));

function Refer() {
  const { dispatch } = useWardFlow();
  const done = useRef(false);
  useEffect(() => {
    if (done.current) return;
    done.current = true;
    dispatch({
      type: "RECEIVE_REFERRAL",
      role: "community",
      now: NOW_ANCHOR,
      ageBand: "Adult",
      source: "community",
      originSiteCode: "BTY",
      urgency: 2,
      destinations: [
        {
          kind: "psychiatric_ward",
          unitId: UNIT.id,
          sex: "Female",
          gender: "Female",
          secureBedNeeded: false,
          involuntaryBedNeeded: false,
          highAcuityNursingNeeded: false,
        },
      ],
      homeRegion: "Perth Metropolitan",
      suburb: { kind: "named", name: "Bentley" },
      transportNeeded: true,
      history: "Synthetic accept and undo case.",
    });
  }, [dispatch]);
  return null;
}

async function settle() {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

describe("ward referral inbox Accept (review 20 Dec 2026)", () => {
  it("says the referral was accepted, offers a timed Undo, and Undo returns it to waiting", async () => {
    render(
      <ToastProvider>
        <WardFlowProvider initialNow={NOW_ANCHOR}>
          <Refer />
          <WardReferralInbox unitId={UNIT.id} />
        </WardFlowProvider>
      </ToastProvider>,
    );
    const inbox = () => within(screen.getByRole("region", { name: "Ward referral inbox" }));
    const accept = inbox().getByRole("button", { name: "Accept referral" });
    expect(accept).not.toHaveAttribute("aria-disabled");
    expect(inbox().getByText("Awaiting review")).toBeInTheDocument();

    fireEvent.click(accept);
    await settle();

    // The message: what was recorded and when its Undo runs out.
    expect(screen.getByText(/^Referral accepted for /u)).toBeInTheDocument();
    expect(screen.getByText(/· Undo until \d{1,2}:\d{2}/u)).toBeInTheDocument();
    expect(inbox().queryByRole("button", { name: "Accept referral" })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    await settle();

    expect(screen.getByText(/^Undone: Decision/u)).toBeInTheDocument();
    expect(inbox().getByRole("button", { name: "Accept referral" })).toBeInTheDocument();
    expect(inbox().getByText("Awaiting review")).toBeInTheDocument();
  });
});
