import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useState } from "react";

import { ConfirmHost, Dialog, PhoneSheet, Sheet } from "@/components/wf";
import { noteFormSave } from "@/components/wf/sheet-leave";
import { PageFormLeaveGuard } from "@/components/ward-management/page-form-leave-guard";

/** R2-25-05 (card 30, 26 Dec 2026): one rule asks before a half-filled form closes. */
afterEach(async () => {
  cleanup();
  // A close steps Back over the sheet's own entry; let it land before the next test.
  await new Promise((resolve) => setTimeout(resolve, 40));
});

const settle = () => act(async () => void (await new Promise((resolve) => setTimeout(resolve, 5))));
const question = () => screen.queryByTestId("wf-confirm-dialog");

function Form({ kind, onClosed }: { kind: "sheet" | "dialog" | "phone"; onClosed: () => void }) {
  const [open, setOpen] = useState(true);
  const [picked, setPicked] = useState("a");
  const [text, setText] = useState("");
  const Part = kind === "sheet" ? Sheet : kind === "dialog" ? Dialog : PhoneSheet;
  return (
    <>
      <ConfirmHost />
      <Part
        open={open}
        title="Record an incident"
        onClose={() => {
          setOpen(false);
          onClosed();
        }}
      >
        <input aria-label="What happened" value={text} onChange={(event) => setText(event.target.value)} />
        {["a", "b"].map((id) => (
          <button key={id} type="button" aria-pressed={picked === id} onClick={() => setPicked(id)}>
            {`Choice ${id}`}
          </button>
        ))}
        <button
          type="button"
          onClick={() => {
            noteFormSave()();
          }}
        >
          Save here
        </button>
      </Part>
    </>
  );
}

async function show(kind: "sheet" | "dialog" | "phone") {
  const closed = vi.fn();
  render(<Form kind={kind} onClosed={closed} />);
  await settle();
  await settle();
  return closed;
}

describe.each(["sheet", "dialog", "phone"] as const)("a form in a %s", (kind) => {
  it("closes at once on Escape when nothing changed", async () => {
    const closed = await show(kind);
    fireEvent.keyDown(document.activeElement ?? document.body, { key: "Escape" });
    expect(closed).toHaveBeenCalledTimes(1);
    expect(question()).toBeNull();
  });

  it("asks on Escape once something is typed, and keeps the form on Keep editing", async () => {
    const closed = await show(kind);
    fireEvent.change(screen.getByLabelText("What happened"), { target: { value: "Fell" } });
    fireEvent.keyDown(screen.getByLabelText("What happened"), { key: "Escape" });
    await waitFor(() => expect(question()).not.toBeNull());
    expect(closed).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Keep editing" }));
    await settle();
    expect(closed).not.toHaveBeenCalled();
    expect(screen.getByLabelText<HTMLInputElement>("What happened").value).toBe("Fell");
  });

  it("asks on the close button once something is chosen, and closes on the answer", async () => {
    const closed = await show(kind);
    fireEvent.click(screen.getByRole("button", { name: "Choice b" }));
    await settle();
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    await waitFor(() => expect(question()).not.toBeNull());
    fireEvent.click(screen.getByRole("button", { name: "Close without saving" }));
    await waitFor(() => expect(closed).toHaveBeenCalledTimes(1));
  });

  it("does not ask when the entry is put back, or after a save", async () => {
    const closed = await show(kind);
    fireEvent.click(screen.getByRole("button", { name: "Choice b" }));
    await settle();
    fireEvent.click(screen.getByRole("button", { name: "Choice a" }));
    await settle();
    fireEvent.change(screen.getByLabelText("What happened"), { target: { value: "Fell" } });
    fireEvent.click(screen.getByRole("button", { name: "Save here" }));
    await settle();
    fireEvent.keyDown(document.body, { key: "Escape" });
    expect(question()).toBeNull();
    expect(closed).toHaveBeenCalledTimes(1);
  });
});

describe("Back on a half-filled sheet", () => {
  it("asks, and closes only on the answer", async () => {
    const closed = vi.fn();
    function Page() {
      const [open, setOpen] = useState(false);
      return (
        <>
          <ConfirmHost />
          <button type="button" onClick={() => setOpen(true)}>
            Open
          </button>
          <Sheet
            open={open}
            title="Start seclusion"
            onClose={() => {
              setOpen(false);
              closed();
            }}
          >
            <input aria-label="Reason" />
          </Sheet>
        </>
      );
    }
    render(<Page />);
    fireEvent.click(screen.getByRole("button", { name: "Open" }));
    await settle();
    fireEvent.input(screen.getByLabelText("Reason"), { target: { value: "x" } });
    act(() => window.history.back());
    await waitFor(() => expect(question()).not.toBeNull());
    expect(closed).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Close without saving" }));
    await waitFor(() => expect(closed).toHaveBeenCalledTimes(1));
  });
});

describe("a form drawn on the page", () => {
  it("asks before a link leaves it, and not after the form has gone", async () => {
    function Page() {
      const [form, setForm] = useState(true);
      return (
        <main>
          <ConfirmHost />
          <PageFormLeaveGuard />
          <form role="search">
            <input aria-label="Find" />
          </form>
          {form ? (
            <form>
              <input aria-label="Note" />
            </form>
          ) : null}
          <button type="button" onClick={() => setForm(false)}>
            Cancel
          </button>
          <a href="/bedchart/alerts" onClick={(event) => event.preventDefault()}>
            Alerts
          </a>
        </main>
      );
    }
    render(<Page />);
    await settle();
    fireEvent.input(screen.getByLabelText("Find"), { target: { value: "west" } });
    await settle();
    fireEvent.click(screen.getByRole("link", { name: "Alerts" }));
    expect(question()).toBeNull();
    fireEvent.input(screen.getByLabelText("Note"), { target: { value: "x" } });
    await settle();
    fireEvent.click(screen.getByRole("link", { name: "Alerts" }));
    await waitFor(() => expect(question()).not.toBeNull());
    fireEvent.click(screen.getByRole("button", { name: "Keep editing" }));
    await settle();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    await settle();
    fireEvent.click(screen.getByRole("link", { name: "Alerts" }));
    expect(question()).toBeNull();
  });
});

/** A list drawn after the sheet, then changed with no press or key in between (chosen by the browser or a tool). */
function LateList({ onClosed }: { onClosed: () => void }) {
  const [drawn, setDrawn] = useState(false);
  const [reason, setReason] = useState("");
  return (
    <>
      <ConfirmHost />
      <button type="button" data-testid="draw" onFocus={() => setDrawn(true)}>
        Draw
      </button>
      <Sheet open title="Override" onClose={onClosed}>
        {drawn ? (
          <select aria-label="Reason" value={reason} onChange={(event) => setReason(event.target.value)}>
            <option value="">Choose a reason</option>
            <option value="stale">Out of date</option>
          </select>
        ) : null}
      </Sheet>
    </>
  );
}

it("asks when a newly drawn list is changed before any press read it", async () => {
  const closed = vi.fn();
  render(<LateList onClosed={closed} />);
  await settle();
  fireEvent.focus(screen.getByTestId("draw"));
  await settle();
  fireEvent.change(screen.getByLabelText("Reason"), { target: { value: "stale" } });
  await settle();
  fireEvent.click(screen.getByRole("button", { name: "Close" }));
  await waitFor(() => expect(question()).not.toBeNull());
  expect(closed).not.toHaveBeenCalled();
});
