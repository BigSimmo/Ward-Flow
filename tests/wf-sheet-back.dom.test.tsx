import { useState } from "react";

import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";

import { PhoneSheet } from "@/components/wf/phone";
import { Sheet } from "@/components/wf/sheet";
import { registerSheetBackApproval } from "@/components/wf/sheet-history";

// NAV-1 (bug hunt 7 Dec 2026): Back closes an open sheet first instead of leaving the page.

function sheetTokens(): string[] {
  const tokens = (window.history.state as { wfSheets?: unknown } | null)?.wfSheets;
  return Array.isArray(tokens) ? (tokens as string[]) : [];
}

function Harness({
  kind = "sheet",
  refuseClose = false,
  ownerPushes = false,
}: {
  kind?: "sheet" | "phone";
  refuseClose?: boolean;
  ownerPushes?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [inner, setInner] = useState(false);
  const [other, setOther] = useState(false);
  const close = () => {
    if (!refuseClose) setOpen(false);
  };
  const body = (
    <>
      <button type="button" onClick={() => setInner(true)}>
        Open inner
      </button>
      <button type="button" onClick={() => setOpen(false)}>
        Save
      </button>
      <button type="button" data-sheet-close="" onClick={() => setOpen(false)}>
        Done
      </button>
      <button
        type="button"
        onClick={() => {
          setOpen(false);
          setOther(true);
        }}
      >
        Swap
      </button>
      <Sheet open={inner} onClose={() => setInner(false)} title="Inner sheet">
        <p>Inner</p>
      </Sheet>
    </>
  );
  return (
    <>
      <button
        type="button"
        onClick={() => {
          // A shell drawer pushes its own entry in the tap that opens it.
          if (ownerPushes) window.history.pushState({ ...window.history.state, wardDrawer: "tools" }, "");
          setOpen(true);
        }}
      >
        Open
      </button>
      {kind === "sheet" ? (
        <Sheet open={open} onClose={close} title="Test sheet" portal={false}>
          {body}
        </Sheet>
      ) : (
        <PhoneSheet open={open} onClose={close} title="Test sheet">
          <p>Phone body</p>
        </PhoneSheet>
      )}
      <Sheet open={other} onClose={() => setOther(false)} title="Other sheet" portal={false}>
        <p>Other</p>
      </Sheet>
    </>
  );
}

async function back() {
  await act(async () => {
    window.history.back();
    await new Promise((resolve) => setTimeout(resolve, 30));
  });
}

afterEach(async () => {
  // Leave each test on a clean entry.
  window.history.replaceState({}, "");
});

describe("Back closes an open sheet (NAV-1)", () => {
  it("opening adds one entry on the same address and Back closes the sheet", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    const before = window.history.length;
    const href = window.location.href;
    await user.click(screen.getByRole("button", { name: "Open" }));
    expect(screen.getByRole("dialog", { name: "Test sheet" })).toBeTruthy();
    await waitFor(() => expect(sheetTokens()).toHaveLength(1));
    expect(window.history.length).toBe(before + 1);
    expect(window.location.href).toBe(href);

    await back();
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Test sheet" })).toBeNull());
    expect(sheetTokens()).toHaveLength(0);
    expect(window.location.href).toBe(href);
  });

  it("closing with X steps back over the sheet's own entry", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(screen.getByRole("button", { name: "Open" }));
    await waitFor(() => expect(sheetTokens()).toHaveLength(1));
    await user.click(screen.getByRole("button", { name: "Close" }));
    expect(screen.queryByRole("dialog", { name: "Test sheet" })).toBeNull();
    await waitFor(() => expect(sheetTokens()).toHaveLength(0));
    // The sheet can open again and Back still closes it.
    await user.click(screen.getByRole("button", { name: "Open" }));
    await waitFor(() => expect(sheetTokens()).toHaveLength(1));
    await back();
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Test sheet" })).toBeNull());
  });

  it("Escape steps back over the sheet's own entry", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(screen.getByRole("button", { name: "Open" }));
    await waitFor(() => expect(sheetTokens()).toHaveLength(1));
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Test sheet" })).toBeNull());
    await waitFor(() => expect(sheetTokens()).toHaveLength(0));
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 30));
    });
    // It stepped back rather than unmarking: Forward returns to the sheet's old entry.
    await act(async () => {
      window.history.forward();
      await new Promise((resolve) => setTimeout(resolve, 30));
    });
    expect(sheetTokens()).toHaveLength(1);
    expect(screen.queryByRole("dialog", { name: "Test sheet" })).toBeNull();
  });

  it("a close made by the screen unmarks the entry instead of stepping back", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(screen.getByRole("button", { name: "Open" }));
    await waitFor(() => expect(sheetTokens()).toHaveLength(1));
    const href = window.location.href;
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(screen.queryByRole("dialog", { name: "Test sheet" })).toBeNull();
    expect(sheetTokens()).toHaveLength(0);
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 30));
    });
    // No Back was taken, so a page change started by the same tap is not cancelled.
    expect(window.location.href).toBe(href);
    expect(sheetTokens()).toHaveLength(0);
  });

  it("a sheet's own close control drawn by its content steps back too", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(screen.getByRole("button", { name: "Open" }));
    await waitFor(() => expect(sheetTokens()).toHaveLength(1));
    await user.click(screen.getByRole("button", { name: "Done" }));
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 30));
    });
    await act(async () => {
      window.history.forward();
      await new Promise((resolve) => setTimeout(resolve, 30));
    });
    // Forward finds the sheet's old entry: Done stepped back over it rather than leaving it behind.
    expect(sheetTokens()).toHaveLength(1);
  });

  it("a sheet opened as another closes still gets its own Back", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(screen.getByRole("button", { name: "Open" }));
    await waitFor(() => expect(sheetTokens()).toHaveLength(1));
    await user.click(screen.getByRole("button", { name: "Swap" }));
    expect(screen.getByRole("dialog", { name: "Other sheet" })).toBeTruthy();
    await waitFor(() => expect(sheetTokens()).toHaveLength(1));
    await back();
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Other sheet" })).toBeNull());
  });

  it("a page's own history.back() steps over an entry the screen left behind", async () => {
    // A bed panel keeps its own entry and closes by stepping back over it.
    window.history.replaceState({ mark: "page" }, "");
    window.history.pushState({ mark: "owner" }, "");
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(screen.getByRole("button", { name: "Open" }));
    await waitFor(() => expect(sheetTokens()).toHaveLength(1));
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(sheetTokens()).toHaveLength(0);
    // A second sheet reuses the entry the first left behind, so closed sheets never pile up.
    await user.click(screen.getByRole("button", { name: "Open" }));
    await waitFor(() => expect(sheetTokens()).toHaveLength(1));
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(sheetTokens()).toHaveLength(0);
    await back();
    expect((window.history.state as { mark?: string }).mark).toBe("page");
  });

  it("Back closes only the top sheet when one opens over another", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(screen.getByRole("button", { name: "Open" }));
    await waitFor(() => expect(sheetTokens()).toHaveLength(1));
    await user.click(screen.getByRole("button", { name: "Open inner" }));
    await waitFor(() => expect(sheetTokens()).toHaveLength(2));

    await back();
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Inner sheet" })).toBeNull());
    expect(screen.getByRole("dialog", { name: "Test sheet" })).toBeTruthy();

    await back();
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Test sheet" })).toBeNull());
  });

  it("adds no second entry when the opener already pushed its own (shell drawers)", async () => {
    const user = userEvent.setup();
    render(<Harness ownerPushes />);
    await user.click(screen.getByRole("button", { name: "Open" }));
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 10));
    });
    expect((window.history.state as { wardDrawer?: string }).wardDrawer).toBe("tools");
    expect(sheetTokens()).toHaveLength(0);
  });

  it("a sheet that stays open after Back keeps its Back entry", async () => {
    const user = userEvent.setup();
    render(<Harness refuseClose />);
    await user.click(screen.getByRole("button", { name: "Open" }));
    await waitFor(() => expect(sheetTokens()).toHaveLength(1));
    await back();
    expect(screen.getByRole("dialog", { name: "Test sheet" })).toBeTruthy();
    await waitFor(() => expect(sheetTokens()).toHaveLength(1));
    // Its Back still works next time.
    expect(screen.getByRole("dialog", { name: "Test sheet" })).toBeTruthy();
  });

  it("a Back the unsaved-changes guard undoes leaves the sheet open", async () => {
    const user = userEvent.setup();
    registerSheetBackApproval({ approve: () => {}, withdraw: () => {}, cancelled: () => true });
    try {
      render(<Harness />);
      await user.click(screen.getByRole("button", { name: "Open" }));
      await waitFor(() => expect(sheetTokens()).toHaveLength(1));
      await back();
      expect(screen.getByRole("dialog", { name: "Test sheet" })).toBeTruthy();
    } finally {
      registerSheetBackApproval(null);
    }
  });

  it("the phone sheet closes on Back too", async () => {
    const user = userEvent.setup();
    render(<Harness kind="phone" />);
    await user.click(screen.getByRole("button", { name: "Open" }));
    await waitFor(() => expect(sheetTokens()).toHaveLength(1));
    await back();
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Test sheet" })).toBeNull());
  });
});
