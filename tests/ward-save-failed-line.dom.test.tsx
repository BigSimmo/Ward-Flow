// Item 53 (18 Dec 2026): one "Could not save" line for every sheet's failed save. Retry shows only
// while the shared save still holds the same command (same id, so it cannot be saved twice);
// otherwise the line says to check the record first. Synthetic outcomes only.
import { act, cleanup, fireEvent, render, renderHook, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useWardFormSave } from "@/components/ward-management/use-ward-form-save";
import { SaveFailedLine } from "@/components/ward-management/ward-save-failed-line";
import {
  WardSharedSaveContext,
  type WardSharedSave,
} from "@/components/ward-management/shell/ward-shared-save-context";
import { COULD_NOT_SAVE, COULD_NOT_SAVE_CHECK, saveProblem } from "@/components/ward-management/ward-save-failure";
import type { WardCommandOutcome } from "@/components/ward-management/ward-shared-client";

afterEach(cleanup);

const shared = (retry: () => void): WardSharedSave => ({ unconfirmedSave: true, status: "ready", error: null, retry });

describe("SaveFailedLine (item 53)", () => {
  it("offers Retry for a held save and resends through the shared Retry", () => {
    const retry = vi.fn();
    render(
      <WardSharedSaveContext.Provider value={shared(retry)}>
        <SaveFailedLine save={{ error: saveProblem("connectionLost"), retryable: true }} />
      </WardSharedSaveContext.Provider>,
    );
    expect(screen.getByText(COULD_NOT_SAVE)).toBeTruthy();
    expect(screen.getByText(saveProblem("connectionLost"))).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(retry).toHaveBeenCalledOnce();
  });

  it("says to check the record, with no Retry, for a refusal or without the shared save", () => {
    const { rerender } = render(
      <WardSharedSaveContext.Provider value={shared(vi.fn())}>
        <SaveFailedLine save={{ error: "No allocatable bed on this ward.", retryable: false }} />
      </WardSharedSaveContext.Provider>,
    );
    expect(screen.getByText(COULD_NOT_SAVE_CHECK)).toBeTruthy();
    expect(screen.getByText("No allocatable bed on this ward.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Retry" })).toBeNull();
    rerender(<SaveFailedLine save={{ error: saveProblem("notConfirmed"), retryable: true }} />);
    expect(screen.getByText(COULD_NOT_SAVE_CHECK)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Retry" })).toBeNull();
  });

  it("shows nothing without an error", () => {
    const { container } = render(<SaveFailedLine save={{}} />);
    expect(container.textContent).toBe("");
  });
});

describe("useWardFormSave retryable (item 53)", () => {
  it("is retryable only while the same command is held for its confirmation", async () => {
    const { result } = renderHook(() => useWardFormSave("synthetic-scope"));
    const held: WardCommandOutcome = {
      commandId: "c-1",
      status: "failed",
      message: saveProblem("connectionLost"),
      confirmation: new Promise(() => undefined),
      isCurrent: () => true,
    };
    await act(async () =>
      result.current.submit(
        () => Promise.resolve(held),
        () => undefined,
      ),
    );
    expect(result.current.retryable).toBe(true);
    const { result: refused } = renderHook(() => useWardFormSave("synthetic-scope-2"));
    await act(async () =>
      refused.current.submit(
        () => Promise.resolve({ commandId: "c-2", status: "refused", message: "Synthetic refusal." }),
        () => undefined,
      ),
    );
    expect(refused.current.error).toBeTruthy();
    expect(refused.current.retryable).toBe(false);
  });
});
