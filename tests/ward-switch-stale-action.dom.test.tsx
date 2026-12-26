// tests/ward-switch-stale-action.dom.test.tsx
import { act, render, renderHook, screen } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";

/**
 * AUD-06: an action started on one ward must not land on another after a quick ward switch.
 * Every engine event names its own ward (`actingUnitId`), so the record is right; the risk is the
 * screen. Both ward views now start fresh per ward, and a save answering after its screen has gone
 * is dropped. Synthetic ids only.
 */
let mounts = 0;
vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/navigation")>()),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
  useSearchParams: () => new URLSearchParams("tab=referrals"),
}));
vi.mock("@/components/ward-management/ward/ward-screen-lazy", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/components/ward-management/ward/ward-screen-lazy")>()),
  WardAnswerInReferrals: ({ unitId }: { unitId: string }) => {
    const [instance] = useState(() => ++mounts);
    return <p data-testid="answer-view">{`${unitId} view ${instance}`}</p>;
  },
  WardDailySheetDialog: () => null,
  WardDischargeNotices: () => null,
  WardReferralInbox: () => null,
}));

import { WardScreen } from "@/components/ward-management/ward/ward-screen";
import { WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import { useWardCommandCompletion } from "@/components/ward-management/ward/use-ward-command-completion";
import type { WardCommandOutcome } from "@/components/ward-management/ward-shared-client";

describe("AUD-06: a quick ward switch", () => {
  it("starts a fresh answer view for the new ward, so the last ward's open answer cannot carry over", async () => {
    mounts = 0;
    window.history.replaceState(null, "", "?tab=referrals");
    const at = (unitId: string) => (
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <WardScreen unitId={unitId} />
      </WardFlowProvider>
    );
    const { rerender } = render(at("gry-adult-secure"));
    expect(await screen.findByTestId("answer-view")).toHaveTextContent("gry-adult-secure view 1");
    rerender(at("fsh-older-adult"));
    expect(await screen.findByTestId("answer-view")).toHaveTextContent("fsh-older-adult view 2");
    window.history.replaceState(null, "", "/");
  });

  it("drops a save's answer that arrives after its ward's screen has gone", async () => {
    let answer: (outcome: WardCommandOutcome) => void = () => {};
    const save = new Promise<WardCommandOutcome>((resolve) => {
      answer = resolve;
    });
    const settled = vi.fn();
    const { result, unmount } = renderHook(() => useWardCommandCompletion(vi.fn()));
    act(() => {
      result.current("decline:MV-1", () => save, settled);
    });
    unmount();
    await act(async () => answer({ commandId: "c1", status: "accepted" }));
    expect(settled).not.toHaveBeenCalled();
  });
});
