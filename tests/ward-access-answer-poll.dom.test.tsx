// Item 90 (18 Dec 2026): a person waiting for access is told the answer. The screen checks about
// every 30 seconds while the tab is visible (not while hidden), keeps "Check again", and says
// approved, declined or still waiting. Synthetic ids only.
import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  ACCESS_ANSWER_POLL_MS,
  ACCESS_APPROVED_OPEN_MS,
  WardAskForAccess,
} from "@/components/ward-management/ward-shared-role-gate";
import type { SharedOwnRequestStatus } from "@/components/ward-management/ward-shared-own-request";
import { ownRequestStatusOf } from "@/components/ward-management/ward-shared-own-request";
import { STANDARD_WARD_SITES } from "@/components/ward-management/ward-sites";

const unit = STANDARD_WARD_SITES[0]!.units[0]!;
const scope = { kind: "ward", unitIds: [unit.id] };
const waiting: SharedOwnRequestStatus = {
  request: { id: "r1", actorId: "a1", role: "ward", scope, decision: null, minutes: { requested: -5 } },
};
const answered = (
  decision: "approved" | "declined",
  decidedAt = "2026-12-18T01:00:00.000Z",
): SharedOwnRequestStatus => ({
  request: null,
  answered: { role: "ward", scope, decision, decidedAt },
});

function setVisibility(state: "visible" | "hidden") {
  Object.defineProperty(document, "visibilityState", { configurable: true, get: () => state });
  document.dispatchEvent(new Event("visibilitychange"));
}

async function flush() {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
}

describe("access request answer (item 90)", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-18T02:00:00.000Z"));
    setVisibility("visible");
  });
  afterEach(() => {
    vi.useRealTimers();
    setVisibility("visible");
  });

  it("checks every 30 seconds while visible, pauses while hidden, and says approved", async () => {
    const replies = [waiting, waiting, answered("approved")];
    const ownRequestStatus = vi.fn(async () => replies.shift() ?? answered("approved"));
    const onRetry = vi.fn();
    render(
      <WardAskForAccess
        canRequest
        api={{ ownRequest: async () => null, ownRequestStatus, requestAccess: vi.fn() }}
        onRetry={onRetry}
        onSignOut={vi.fn()}
      />,
    );
    await flush();
    expect(screen.getByRole("status")).toHaveTextContent("You have asked for");
    expect(screen.getByRole("status")).toHaveTextContent("checks for the answer every 30 seconds");
    expect(ownRequestStatus).toHaveBeenCalledTimes(1);
    // Hidden: no checks however long it waits.
    setVisibility("hidden");
    await act(async () => {
      vi.advanceTimersByTime(ACCESS_ANSWER_POLL_MS * 4);
    });
    expect(ownRequestStatus).toHaveBeenCalledTimes(1);
    // Visible again: checks at once, then every 30 seconds.
    setVisibility("visible");
    await flush();
    expect(ownRequestStatus).toHaveBeenCalledTimes(2);
    await act(async () => {
      vi.advanceTimersByTime(ACCESS_ANSWER_POLL_MS);
    });
    await flush();
    expect(ownRequestStatus).toHaveBeenCalledTimes(3);
    expect(screen.getByRole("status")).toHaveTextContent(
      `Your request for Nurse in charge, ${unit.name} was approved.`,
    );
    expect(onRetry).toHaveBeenCalled();
    // "Check again" stays as the fallback.
    expect(screen.getByRole("button", { name: "Check again" })).toBeInTheDocument();
  });

  it("says a declined request and lets the person ask again", async () => {
    const requestAccess = vi.fn(async () => null);
    render(
      <WardAskForAccess
        canRequest
        api={{ ownRequest: async () => null, ownRequestStatus: async () => answered("declined"), requestAccess }}
        onRetry={vi.fn()}
        onSignOut={vi.fn()}
      />,
    );
    await flush();
    expect(screen.getByRole("status")).toHaveTextContent(
      `Your request for Nurse in charge, ${unit.name} was declined.`,
    );
    fireEvent.click(screen.getByRole("button", { name: "Ask for access" }));
    await flush();
    expect(requestAccess).toHaveBeenCalled();
    expect(screen.getByRole("status")).toHaveTextContent("You have asked for");
    expect(screen.queryByText(/was declined/)).toBeNull();
  });

  it("never claims an old approval the screen did not see waiting", async () => {
    render(
      <WardAskForAccess
        canRequest
        api={{
          ownRequest: async () => null,
          ownRequestStatus: async () => answered("approved"),
          requestAccess: vi.fn(),
        }}
        onRetry={vi.fn()}
        onSignOut={vi.fn()}
      />,
    );
    await flush();
    expect(screen.queryByText(/was approved/)).toBeNull();
    expect(screen.getByRole("button", { name: "Ask for access" })).toBeInTheDocument();
  });

  it("stops checking once approved, and shows the form again if the board does not open", async () => {
    const replies = [waiting, answered("approved")];
    const ownRequestStatus = vi.fn(async () => replies.shift() ?? answered("approved"));
    const onRetry = vi.fn();
    render(
      <WardAskForAccess
        canRequest
        api={{ ownRequest: async () => null, ownRequestStatus, requestAccess: vi.fn() }}
        onRetry={onRetry}
        onSignOut={vi.fn()}
      />,
    );
    await flush();
    await act(async () => {
      vi.advanceTimersByTime(ACCESS_ANSWER_POLL_MS);
    });
    await flush();
    expect(screen.getByRole("status")).toHaveTextContent("was approved");
    expect(screen.getByRole("status")).toHaveTextContent("Opening BedChart");
    expect(onRetry).toHaveBeenCalledTimes(1);
    expect(ownRequestStatus).toHaveBeenCalledTimes(2);
    // The retry did not open the board: no more checks, no endless "Opening BedChart".
    await act(async () => {
      vi.advanceTimersByTime(ACCESS_APPROVED_OPEN_MS);
    });
    await flush();
    expect(screen.queryByText(/Opening BedChart/)).toBeNull();
    expect(screen.getByTestId("ward-access-approved-not-opened")).toHaveTextContent(
      `Your request for Nurse in charge, ${unit.name} was approved, but BedChart did not open.`,
    );
    expect(screen.getByRole("button", { name: "Ask for access" })).toBeInTheDocument();
    setVisibility("hidden");
    setVisibility("visible");
    await act(async () => {
      vi.advanceTimersByTime(ACCESS_ANSWER_POLL_MS * 4);
    });
    await flush();
    expect(ownRequestStatus).toHaveBeenCalledTimes(2);
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it("shows a decline only when decided within 14 days or seen waiting here", async () => {
    const old = "2026-11-01T01:00:00.000Z";
    const { unmount } = render(
      <WardAskForAccess
        canRequest
        api={{
          ownRequest: async () => null,
          ownRequestStatus: async () => answered("declined", old),
          requestAccess: vi.fn(),
        }}
        onRetry={vi.fn()}
        onSignOut={vi.fn()}
      />,
    );
    await flush();
    expect(screen.queryByText(/was declined/)).toBeNull();
    expect(screen.getByRole("button", { name: "Ask for access" })).toBeInTheDocument();
    unmount();

    const replies = [waiting, answered("declined", old)];
    render(
      <WardAskForAccess
        canRequest
        api={{
          ownRequest: async () => null,
          ownRequestStatus: async () => replies.shift() ?? answered("declined", old),
          requestAccess: vi.fn(),
        }}
        onRetry={vi.fn()}
        onSignOut={vi.fn()}
      />,
    );
    await flush();
    await act(async () => {
      vi.advanceTimersByTime(ACCESS_ANSWER_POLL_MS);
    });
    await flush();
    expect(screen.getByRole("status")).toHaveTextContent("was declined");
  });

  it("reads only well-formed answers from the server", () => {
    expect(ownRequestStatusOf({ request: null })).toEqual({ request: null });
    expect(
      ownRequestStatusOf({ request: null, answered: { role: "ward", decision: "maybe", decidedAt: "x" } }),
    ).toEqual({
      request: null,
    });
    expect(ownRequestStatusOf(answered("declined"))).toEqual(answered("declined"));
    expect(ownRequestStatusOf(null)).toEqual({ request: null });
  });
});
