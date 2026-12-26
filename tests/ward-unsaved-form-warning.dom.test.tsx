// FR-24: closing the tab asks first when a form is half-filled or a refused save has not been seen.
import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, beforeEach, expect, it } from "vitest";

import { watchUnsavedForms } from "@/components/ward-management/unsaved-form-warning";
import { SAVE_REFUSED_EVENT } from "@/components/ward-management/ward-save-failure";

let stop: () => void;
beforeEach(() => {
  stop = watchUnsavedForms();
});
afterEach(() => stop());

const asks = () => !window.dispatchEvent(new Event("beforeunload", { cancelable: true }));

function type(field: HTMLElement, value: string) {
  fireEvent.focusIn(field);
  fireEvent.change(field, { target: { value } });
}

function NoteForm({ keep = false, wrong = false }: { keep?: boolean; wrong?: boolean }) {
  const [text, setText] = useState("");
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        if (!keep) setText("");
      }}
    >
      <input aria-label="Note" value={text} onChange={(event) => setText(event.target.value)} />
      <button type="submit">Save</button>
      {wrong ? <p role="alert">Choose a time.</p> : null}
    </form>
  );
}

it("asks for a half-filled form, and not once it is put back, saved or closed", () => {
  const { unmount } = render(<NoteForm />);
  const note = screen.getByRole("textbox", { name: "Note" });
  expect(asks()).toBe(false);
  type(note, "Synthetic note");
  expect(asks()).toBe(true);
  type(note, "");
  expect(asks()).toBe(false);
  type(note, "Synthetic note");
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
  expect(asks()).toBe(false);
  type(note, "Another synthetic note");
  unmount();
  expect(asks()).toBe(false);
});

it("asks for a sheet that is not a form, but not for its filters", () => {
  render(
    <>
      <div role="dialog" aria-label="Release bed">
        <select aria-label="Reason" defaultValue="">
          <option value="">Choose a reason</option>
          <option value="a">Ward withdrew the bed</option>
        </select>
      </div>
      <div role="dialog" aria-label="Filters">
        <select aria-label="Ward" defaultValue="">
          <option value="">All</option>
          <option value="a">Ward A</option>
        </select>
      </div>
    </>,
  );
  type(screen.getByRole("combobox", { name: "Ward" }), "a");
  expect(asks()).toBe(false);
  type(screen.getByRole("combobox", { name: "Reason" }), "a");
  expect(asks()).toBe(true);
});

it("does not ask for a search, a password or a field outside a form", () => {
  render(
    <>
      <form>
        <input type="search" aria-label="Find" />
        <input type="password" aria-label="Password" />
      </form>
      <form role="search">
        <input aria-label="Ward name" />
      </form>
      <input aria-label="Loose" />
    </>,
  );
  for (const name of ["Find", "Password", "Ward name", "Loose"]) type(screen.getByLabelText(name), "x");
  expect(asks()).toBe(false);
});

it("leaves a sent form alone unless it says something is wrong", () => {
  const { rerender } = render(<NoteForm keep />);
  type(screen.getByRole("textbox", { name: "Note" }), "Synthetic note");
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
  expect(asks()).toBe(false);
  rerender(<NoteForm keep wrong />);
  expect(asks()).toBe(true);
});

it("asks after a refused save until it has been seen, and for a form it left open", () => {
  window.dispatchEvent(new Event(SAVE_REFUSED_EVENT));
  expect(asks()).toBe(true);
  fireEvent.pointerDown(document.body);
  expect(asks()).toBe(false);

  render(<NoteForm keep />);
  type(screen.getByRole("textbox", { name: "Note" }), "Synthetic note");
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
  window.dispatchEvent(new Event(SAVE_REFUSED_EVENT));
  fireEvent.pointerDown(document.body);
  expect(asks()).toBe(true);
});
