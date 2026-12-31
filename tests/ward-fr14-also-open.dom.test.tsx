// @vitest-environment jsdom
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

import { ReferralAlsoOpen } from "@/components/ward-management/referrals/referral-also-open";
import { SharedSessionContext } from "@/components/ward-management/shell/ward-shared-session-context";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

it("FR-14: names the other desks by role, then clears when they leave", async () => {
  vi.useFakeTimers();
  const referralOpen = vi.fn().mockResolvedValueOnce(["coordinator", "made-up"]).mockResolvedValue([]);
  const session = { signOut: () => {}, logRecordView: () => {}, referralOpen };
  render(
    <SharedSessionContext.Provider value={session}>
      <ReferralAlsoOpen id="RF-001" />
    </SharedSessionContext.Provider>,
  );
  await act(async () => {});
  expect(screen.getByTestId("ward-referral-also-open").textContent).toBe("Also open on: Bed coordinator");
  await act(async () => vi.advanceTimersByTime(30_000));
  expect(referralOpen).toHaveBeenCalledTimes(2);
  expect(screen.queryByTestId("ward-referral-also-open")).toBeNull();
});

it("FR-14: says nothing in the local demo", () => {
  const { container } = render(<ReferralAlsoOpen id="RF-001" />);
  expect(container.innerHTML).toBe("");
});
