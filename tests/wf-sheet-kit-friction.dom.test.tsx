import { Suspense, lazy, useRef, useState, type ReactElement } from "react";

import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { timeOnScreen } from "@/components/wf/date-field";
import { Dialog } from "@/components/wf/dialog";
import { PhoneSheet } from "@/components/wf/phone";
import { Sheet } from "@/components/wf/sheet";
import { firstEmptyField, handleEnterSave, SHEET_ENTER_SAVE_ATTRIBUTE } from "@/components/wf/sheet-fields";
import { useModalFocus } from "@/components/wf/use-modal-focus";

// Friction fixes 144, 149, 150, 164, 166, 167 and 168 (Josh, 18 Dec 2026): shared sheet and dialog
// behaviour in the kit.

/** A desktop with a mouse (`desktop`) or a phone (`phone`), as the kit's media queries read it. */
function useScreen(kind: "desktop" | "phone") {
  vi.stubGlobal(
    "matchMedia",
    vi.fn((query: string) => ({
      matches: kind === "desktop" ? !query.includes("max-width") : query.includes("max-width"),
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
  window.history.replaceState({}, "");
  document.body.style.overflow = "";
});

function FormSheet({ confirmOnly = false }: { confirmOnly?: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Open
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title="Form sheet">
        {confirmOnly ? (
          <p>Release this bed?</p>
        ) : (
          <>
            <label>
              Filled <input defaultValue="kept" />
            </label>
            <label>
              Reason <select defaultValue="">{[<option key="" value="" />]}</select>
            </label>
            <label>
              Note <input />
            </label>
          </>
        )}
      </Sheet>
    </>
  );
}

describe("item 149: a desktop form sheet opens ready to type", () => {
  it("focuses the first empty box on a desktop", async () => {
    useScreen("desktop");
    const user = userEvent.setup();
    render(<FormSheet />);
    await user.click(screen.getByRole("button", { name: "Open" }));
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("textbox", { name: "Note" })));
  });

  it("keeps focus on Close on a phone, so no keyboard pops up", async () => {
    useScreen("phone");
    const user = userEvent.setup();
    render(<FormSheet />);
    await user.click(screen.getByRole("button", { name: "Open" }));
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("button", { name: "Close" })));
  });

  it("keeps focus on Close in a confirm with nothing to type", async () => {
    useScreen("desktop");
    const user = userEvent.setup();
    render(<FormSheet confirmOnly />);
    await user.click(screen.getByRole("button", { name: "Open" }));
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("button", { name: "Close" })));
  });

  it("never picks a box marked off, a filled box or a select", () => {
    useScreen("desktop");
    const panel = document.createElement("div");
    panel.innerHTML =
      '<input value="x"><select></select><div data-sheet-autofocus="false"><input id="off"></div><textarea id="note"></textarea>';
    document.body.append(panel);
    expect(firstEmptyField(panel)?.id).toBe("note");
    panel.remove();
  });
});

function SaveDialog({
  onSave,
  enterSaves = true,
  problem,
}: {
  onSave: () => void;
  enterSaves?: boolean;
  problem?: string;
}) {
  return (
    <Dialog
      open
      onClose={() => {}}
      title="Intake hours"
      primary={{ label: "Save", onAction: onSave, enterSaves, disabledReason: problem }}
    >
      <label>
        From <input />
      </label>
      <label>
        Note <textarea />
      </label>
      <button type="button">Other</button>
    </Dialog>
  );
}

describe("item 150: Enter saves an opted-in plain form, once", () => {
  async function enterIn(element: HTMLElement) {
    element.focus();
    fireEvent.keyDown(element, { key: "Enter" });
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 5));
    });
  }

  it("presses Save once for Enter in a one-line box, and not again until something changes", async () => {
    const onSave = vi.fn();
    render(<SaveDialog onSave={onSave} />);
    const box = screen.getByRole("textbox", { name: "From" });
    await enterIn(box);
    expect(onSave).toHaveBeenCalledTimes(1);
    await enterIn(box);
    expect(onSave).toHaveBeenCalledTimes(1);
    fireEvent.input(box, { target: { value: "9" } });
    await enterIn(box);
    expect(onSave).toHaveBeenCalledTimes(2);
  });

  it("leaves Enter alone in a text area, on a button, and while Save is not allowed", async () => {
    const onSave = vi.fn();
    const { rerender } = render(<SaveDialog onSave={onSave} />);
    await enterIn(screen.getByRole("textbox", { name: "Note" }));
    await enterIn(screen.getByRole("button", { name: "Other" }));
    expect(onSave).not.toHaveBeenCalled();
    rerender(<SaveDialog onSave={onSave} problem="Type both times" />);
    await enterIn(screen.getByRole("textbox", { name: "From" }));
    expect(onSave).not.toHaveBeenCalled();
  });

  // Which real sheets have opted in is held by tests/wf-enter-saves-allow-list.test.ts.
  it("does nothing in a pop-up that has not opted in", async () => {
    const onSave = vi.fn();
    render(<SaveDialog onSave={onSave} enterSaves={false} />);
    await enterIn(screen.getByRole("textbox", { name: "From" }));
    expect(onSave).not.toHaveBeenCalled();
  });

  it("leaves a box inside a real form to the form's own submit", () => {
    const panel = document.createElement("div");
    panel.innerHTML = `<form><input id="in-form"></form><button ${SHEET_ENTER_SAVE_ATTRIBUTE}="">Save</button>`;
    document.body.append(panel);
    const click = vi.fn();
    panel.querySelector("button")!.addEventListener("click", click);
    const input = panel.querySelector<HTMLInputElement>("#in-form")!;
    const event = new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true });
    Object.defineProperty(event, "target", { value: input });
    handleEnterSave(event, panel);
    expect(event.defaultPrevented).toBe(false);
    panel.remove();
  });
});

function TypedSheet({ kind }: { kind: "sheet" | "phone" | "dialog" }) {
  const [open, setOpen] = useState(true);
  const body = (
    <label>
      Message <input />
    </label>
  );
  if (kind === "phone")
    return (
      <PhoneSheet open={open} onClose={() => setOpen(false)} title="Typed">
        {body}
      </PhoneSheet>
    );
  if (kind === "dialog")
    return (
      <Dialog open={open} onClose={() => setOpen(false)} title="Typed">
        {body}
      </Dialog>
    );
  return (
    <Sheet open={open} onClose={() => setOpen(false)} title="Typed">
      {body}
    </Sheet>
  );
}

function clickOutside(dialog: HTMLElement) {
  // The backdrop or scrim is the element straight around the panel.
  const outside = dialog.parentElement!;
  fireEvent.pointerDown(outside);
  fireEvent.click(outside);
}

describe("item 166: a stray click does not lose what you typed", () => {
  it.each(["sheet", "phone", "dialog"] as const)(
    "%s: outside click closes when empty, not once typed",
    async (kind) => {
      const first = render(<TypedSheet kind={kind} />);
      clickOutside(screen.getByRole("dialog", { name: "Typed" }));
      await waitFor(() => expect(screen.queryByRole("dialog", { name: "Typed" })).toBeNull());
      first.unmount();

      render(<TypedSheet kind={kind} />);
      const dialog = screen.getByRole("dialog", { name: "Typed" });
      fireEvent.input(screen.getByRole("textbox", { name: "Message" }), { target: { value: "half typed" } });
      clickOutside(dialog);
      expect(screen.getByRole("dialog", { name: "Typed" })).toBeTruthy();
      // Escape still closes.
      fireEvent.keyDown(window, { key: "Escape" });
      await waitFor(() => expect(screen.queryByRole("dialog", { name: "Typed" })).toBeNull());
    },
  );
});

describe("item 164: Back closes a centred dialog as it closes a sheet", () => {
  function sheetTokens(): string[] {
    const tokens = (window.history.state as { wfSheets?: unknown } | null)?.wfSheets;
    return Array.isArray(tokens) ? (tokens as string[]) : [];
  }

  function Host({ closable }: { closable: boolean }) {
    const [open, setOpen] = useState(false);
    return (
      <>
        <button type="button" onClick={() => setOpen(true)}>
          Open
        </button>
        <Dialog
          open={open}
          onClose={() => setOpen(false)}
          title="Box"
          closable={closable}
          secondary={[{ label: "Cancel", onAction: () => setOpen(false) }]}
        />
      </>
    );
  }

  it("a dialog with a close cross gets one Back entry, and Back closes it", async () => {
    const user = userEvent.setup();
    render(<Host closable />);
    await user.click(screen.getByRole("button", { name: "Open" }));
    await waitFor(() => expect(sheetTokens()).toHaveLength(1));
    await act(async () => {
      window.history.back();
      await new Promise((resolve) => setTimeout(resolve, 30));
    });
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Box" })).toBeNull());
  });

  it("a confirmation that needs a choice (no cross) adds no Back entry", async () => {
    const user = userEvent.setup();
    render(<Host closable={false} />);
    await user.click(screen.getByRole("button", { name: "Open" }));
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 10));
    });
    expect(sheetTokens()).toHaveLength(0);
  });
});

describe("item 144: a lazy part inside a sheet does not hide the page", () => {
  it("suspends inside the sheet, so the page's own boundary never shows its fallback", async () => {
    let release: (value: { default: () => ReactElement }) => void = () => {};
    const Lazy = lazy(
      () =>
        new Promise<{ default: () => ReactElement }>((resolve) => {
          release = resolve;
        }),
    );
    function Page() {
      const [open, setOpen] = useState(false);
      return (
        <>
          <p>Page list</p>
          <button type="button" onClick={() => setOpen(true)}>
            Open
          </button>
          <Sheet open={open} onClose={() => setOpen(false)} title="Lazy sheet">
            <Lazy />
          </Sheet>
        </>
      );
    }
    const user = userEvent.setup();
    render(
      <Suspense fallback={<p>Page loading</p>}>
        <Page />
      </Suspense>,
    );
    await user.click(screen.getByRole("button", { name: "Open" }));
    expect(screen.queryByText("Page loading")).toBeNull();
    expect(screen.getByText("Page list")).toBeVisible();
    await act(async () => release({ default: () => <p>Lazy body</p> }));
    expect(await screen.findByText("Lazy body")).toBeTruthy();
  });
});

describe("item 168: focus returns to a redrawn opener", () => {
  function Host() {
    const [open, setOpen] = useState(false);
    const [version, setVersion] = useState(0);
    const panelRef = useRef<HTMLDivElement>(null);
    useModalFocus({ open, onClose: () => setOpen(false), panelRef });
    return (
      <>
        <button key={version} type="button" data-testid="row-opener" onClick={() => setOpen(true)}>
          Open
        </button>
        {open ? (
          <div ref={panelRef} role="dialog" aria-label="Panel" tabIndex={-1}>
            <button type="button" onClick={() => setVersion((v) => v + 1)}>
              Pull the bed
            </button>
            <button type="button" onClick={() => setOpen(false)}>
              X
            </button>
          </div>
        ) : null}
      </>
    );
  }

  it("finds the opener again by its test id after the step inside redrew it", async () => {
    const user = userEvent.setup();
    render(<Host />);
    await user.click(screen.getByRole("button", { name: "Open" }));
    await user.click(screen.getByRole("button", { name: "Pull the bed" }));
    await user.click(screen.getByRole("button", { name: "X" }));
    await waitFor(() => expect(document.activeElement).toBe(screen.getByTestId("row-opener")));
  });
});

describe("item 167: a time box reads back in the screen's am/pm", () => {
  it("shows a stored 24-hour time am/pm", () => {
    expect(timeOnScreen("14:30")).toBe("2:30 pm");
    expect(timeOnScreen("00:05")).toBe("12:05 am");
    expect(timeOnScreen("12:00")).toBe("12:00 pm");
    expect(timeOnScreen("09:00")).toBe("9:00 am");
    expect(timeOnScreen("")).toBe("");
  });
});

describe("item 192: a refresh keeps the open sheet, in this tab only", () => {
  async function loadHook(navigation: "reload" | "navigate") {
    vi.resetModules();
    vi.spyOn(performance, "getEntriesByType").mockReturnValue([{ type: navigation } as unknown as PerformanceEntry]);
    return (await import("@/components/wf/sheet-restore")).useSheetRestore;
  }

  function Host({ hook }: { hook: (key: string, value: string | null, reopen: (value: string) => void) => void }) {
    const [sheet, setSheet] = useState<string | null>(null);
    hook("now", sheet, setSheet);
    return (
      <>
        <p data-testid="open-sheet">{sheet ?? "none"}</p>
        <button type="button" onClick={() => setSheet("transport")}>
          Open
        </button>
        <button type="button" onClick={() => setSheet(null)}>
          Close
        </button>
      </>
    );
  }

  afterEach(() => {
    vi.restoreAllMocks();
    window.sessionStorage.clear();
  });

  it("reopens the sheet that was open after a reload of the same page, never from the address", async () => {
    const hook = await loadHook("reload");
    const first = render(<Host hook={hook} />);
    fireEvent.click(screen.getByRole("button", { name: "Open" }));
    expect(window.location.search).toBe("");
    // A reload runs no clean-up: the page is simply gone.
    const kept = { ...window.sessionStorage };
    first.unmount();
    for (const [key, value] of Object.entries(kept)) window.sessionStorage.setItem(key, value as string);
    const reloaded = await loadHook("reload");
    render(<Host hook={reloaded} />);
    await waitFor(() => expect(screen.getByTestId("open-sheet")).toHaveTextContent("transport"));
  });

  it("forgets the sheet on close, and never reopens on an ordinary visit", async () => {
    const hook = await loadHook("reload");
    const first = render(<Host hook={hook} />);
    fireEvent.click(screen.getByRole("button", { name: "Open" }));
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(window.sessionStorage.length).toBe(0);
    fireEvent.click(screen.getByRole("button", { name: "Open" }));
    const kept = { ...window.sessionStorage };
    first.unmount();
    for (const [key, value] of Object.entries(kept)) window.sessionStorage.setItem(key, value as string);
    const visited = await loadHook("navigate");
    render(<Host hook={visited} />);
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 5));
    });
    expect(screen.getByTestId("open-sheet")).toHaveTextContent("none");
  });
});
