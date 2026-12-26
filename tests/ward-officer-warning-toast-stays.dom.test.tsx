import "@testing-library/jest-dom/vitest";
import { act, cleanup, renderHook, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { useTransportCommandFeedback } from "@/components/ward-management/officer/use-transport-command-feedback";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import { WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { UNDO_WINDOW_TOAST_MS } from "@/components/ward-management/ward-operational-defaults";
import { ToastProvider } from "@/components/wf";

/**
 * Audit A-3 (26 Oct 2026): the transport officer's "was not confirmed, record it again" warning
 * closed itself after 3.5 seconds. A warning now stays until it is closed or replaced (the H-0230
 * rule); a recorded step still clears itself. DA-024 (26 Dec 2026): they are the app's shared toasts,
 * and Undo stays for its whole window with the time it ends. Synthetic records only.
 */
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const wrapper = ({ children }: { children: ReactNode }) => (
  <ToastProvider>
    <WardFlowProvider initialNow={NOW_ANCHOR}>{children}</WardFlowProvider>
  </ToastProvider>
);

async function report(status: "accepted" | "failed", success: string, action: string, undo?: boolean) {
  const undoStep = vi.fn();
  const { result } = renderHook(() => useTransportCommandFeedback(undoStep), { wrapper });
  await act(async () => {
    await result.current.reportOutcome("WF-SYN", async () => ({ commandId: "c1", status }), success, action, undo);
  });
  return undoStep;
}

describe("officer toast timing (A-3)", () => {
  it("keeps an unconfirmed step's warning on screen until it is closed", async () => {
    vi.useFakeTimers();
    await report("failed", "Done.", "Collect");
    act(() => vi.advanceTimersByTime(60_000));
    expect(screen.getAllByTestId("toast")).toHaveLength(1);
    expect(screen.getByTestId("toast")).toHaveTextContent("Collect was not confirmed");
    act(() => screen.getByRole("button", { name: /^Dismiss/u }).click());
    expect(screen.queryByTestId("toast")).toBeNull();
  });

  it("clears a recorded step without Undo by itself", async () => {
    vi.useFakeTimers();
    await report("accepted", "Collected.", "Collect", false);
    expect(screen.getByTestId("toast")).toHaveTextContent("Collected.");
    act(() => vi.advanceTimersByTime(12_000));
    expect(screen.queryByTestId("toast")).toBeNull();
  });

  it("keeps Undo for the whole window and says when it ends", async () => {
    vi.useFakeTimers();
    const undoStep = await report("accepted", "Transport en route for Synthetic, Person.", "En route");
    act(() => vi.advanceTimersByTime(UNDO_WINDOW_TOAST_MS - 5_000));
    expect(screen.getByTestId("toast")).toHaveTextContent(/Synthetic, Person · Undo until \d+:\d\d/u);
    act(() => screen.getByRole("button", { name: "Undo" }).click());
    expect(undoStep).toHaveBeenCalledWith("WF-SYN");
  });
});
