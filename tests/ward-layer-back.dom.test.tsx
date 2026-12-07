import { useEffect, useState } from "react";
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { Dialog } from "@/components/wf/dialog";
import { PhoneSheet } from "@/components/wf/phone";
import { Sheet } from "@/components/wf/sheet";
import { useDirtyStateGuard } from "@/components/ward-management/use-dirty-state-guard";

/** NAV-1 (D-412): Back closes the top-most layer first, and leaves no stray entry behind. */

const settle = () => act(async () => void (await Promise.resolve()));
const back = async () => {
  await act(async () => {
    window.history.back();
    await new Promise((resolve) => setTimeout(resolve, 20));
  });
};
const depth = () => window.history.state?.wfLayer ?? 0;

function Layers({ kinds = ["sheet"] as Array<"sheet" | "dialog" | "phone"> }) {
  const [open, setOpen] = useState<boolean[]>(kinds.map(() => false));
  const set = (index: number, value: boolean) => setOpen((all) => all.map((v, i) => (i === index ? value : v)));
  return (
    <>
      {kinds.map((kind, index) => (
        <button key={`b${index}`} onClick={() => set(index, true)}>{`open ${index}`}</button>
      ))}
      {kinds.map((kind, index) => {
        const props = { open: open[index], onClose: () => set(index, false) };
        if (kind === "dialog")
          return (
            <Dialog key={index} {...props} title={`layer ${index}`}>
              <p>body</p>
            </Dialog>
          );
        if (kind === "phone")
          return (
            <PhoneSheet key={index} {...props} title={`layer ${index}`}>
              <p>body</p>
            </PhoneSheet>
          );
        return (
          <Sheet key={index} {...props} title={`layer ${index}`}>
            <p>body</p>
          </Sheet>
        );
      })}
    </>
  );
}

// Two known entries, so a test can tell which one a Back landed on (jsdom keeps forward entries).
beforeEach(() => {
  window.history.replaceState({ base: "a" }, "", "/");
  window.history.pushState({ base: "b" }, "", "/");
});

afterEach(() => {
  cleanup();
  window.history.replaceState(null, "", "/");
});

describe("Back closes the top-most layer", () => {
  it.each(["sheet", "dialog", "phone"] as const)("closes a %s and stays on the page", async (kind) => {
    const user = userEvent.setup();
    render(<Layers kinds={[kind]} />);
    await user.click(screen.getByText("open 0"));
    await settle();
    expect(screen.getByRole("dialog")).toBeTruthy();
    expect(depth()).toBe(1);
    await back();
    expect(screen.queryByRole("dialog")).toBeNull();
    // Back landed on the entry the layer was opened from, not on the one before it.
    expect(window.history.state).toMatchObject({ base: "b" });
    expect(depth()).toBe(0);
  });

  it("closes nested layers one per Back", async () => {
    render(<Layers kinds={["sheet", "dialog"]} />);
    await act(async () => screen.getByText("open 0").click());
    await settle();
    await act(async () => screen.getByText("open 1").click());
    await settle();
    expect(depth()).toBe(2);
    expect(screen.getAllByRole("dialog", { hidden: true })).toHaveLength(2);
    await back();
    expect(screen.getAllByRole("dialog", { hidden: true })).toHaveLength(1);
    expect(screen.queryByText("layer 1")).toBeNull();
    await back();
    expect(screen.queryByRole("dialog", { hidden: true })).toBeNull();
    expect(depth()).toBe(0);
  });

  it("closing from the layer steps back over its entry, so Back never reopens it", async () => {
    const user = userEvent.setup();
    render(<Layers />);
    await user.click(screen.getByText("open 0"));
    await settle();
    await user.click(screen.getByRole("button", { name: "Close" }));
    await waitFor(() => expect(window.history.state).toMatchObject({ base: "b" }));
    expect(depth()).toBe(0);
    expect(screen.queryByRole("dialog")).toBeNull();
    // One Back now leaves the page's own entry for the one before it: no stray entry, no reopen.
    await back();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(window.history.state).toMatchObject({ base: "a" });
  });

  it("Escape still closes only the top layer and leaves one entry per open layer", async () => {
    const user = userEvent.setup();
    render(<Layers kinds={["sheet", "dialog"]} />);
    await user.click(screen.getByText("open 0"));
    await settle();
    await act(async () => screen.getByText("open 1").click());
    await settle();
    await user.keyboard("{Escape}");
    await waitFor(() => expect(depth()).toBe(1));
    expect(screen.queryByText("layer 1")).toBeNull();
    expect(screen.getByText("layer 0")).toBeTruthy();
  });

  it("leaves a move to another page standing when the layer unmounts with it", async () => {
    function Host() {
      const [shown, setShown] = useState(true);
      return shown ? (
        <Sheet open onClose={() => {}} title="menu">
          <button
            onClick={() => {
              window.history.pushState({}, "", "/elsewhere");
              setShown(false);
            }}
          >
            go
          </button>
        </Sheet>
      ) : null;
    }
    render(<Host />);
    await settle();
    await act(async () => screen.getByText("go").click());
    await settle();
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(window.location.pathname).toBe("/elsewhere");
    expect(window.history.state).not.toMatchObject({ base: "b" });
  });

  it("does not undo a link's move when the router lands it after the layer has closed", async () => {
    function Host() {
      const [open, setOpen] = useState(true);
      return (
        <Sheet open={open} onClose={() => setOpen(false)} title="menu">
          <a
            href="/elsewhere"
            onClick={(event) => {
              event.preventDefault();
              setOpen(false);
              // The router's push comes later than the close, as a navigation to another page does.
              setTimeout(() => window.history.pushState({}, "", "/elsewhere"), 5);
            }}
          >
            go
          </a>
        </Sheet>
      );
    }
    render(<Host />);
    await settle();
    await act(async () => screen.getByText("go").click());
    await act(async () => void (await new Promise((resolve) => setTimeout(resolve, 60))));
    expect(window.location.pathname).toBe("/elsewhere");
  });

  it("adds no entry of its own where the host pushed one for the same open", async () => {
    function Host() {
      const [open, setOpen] = useState(false);
      // The bed panel's way: the host pushes its own entry in an effect after the layer's.
      useEffect(() => {
        if (open) window.history.pushState({ ...window.history.state, hostEntry: true }, "", window.location.href);
      }, [open]);
      return (
        <>
          <button onClick={() => setOpen(true)}>open host</button>
          <Sheet open={open} onClose={() => setOpen(false)} title="host sheet">
            <p>body</p>
          </Sheet>
        </>
      );
    }
    render(<Host />);
    await act(async () => screen.getByText("open host").click());
    await settle();
    expect(window.history.state).toMatchObject({ hostEntry: true });
    expect(depth()).toBe(0);
    await back();
    // One Back: the host's single entry only, so the page's own entry is current again.
    expect(window.history.state).toMatchObject({ base: "b" });
  });

  it("does not ask to leave a dirty form when Back only closes a layer over it", async () => {
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    function DirtyPage() {
      useDirtyStateGuard(true);
      return <Layers />;
    }
    try {
      render(<DirtyPage />);
      await act(async () => screen.getByText("open 0").click());
      await settle();
      await back();
      expect(screen.queryByRole("dialog")).toBeNull();
      expect(confirm).not.toHaveBeenCalled();
      // Closing from the layer steps back over its entry the same way.
      await act(async () => screen.getByText("open 0").click());
      await settle();
      await act(async () => screen.getByRole("button", { name: "Close" }).click());
      await waitFor(() => expect(depth()).toBe(0));
      expect(confirm).not.toHaveBeenCalled();
    } finally {
      confirm.mockRestore();
    }
  });
});
