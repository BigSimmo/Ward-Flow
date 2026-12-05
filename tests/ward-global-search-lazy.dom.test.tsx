// Repo score follow-up (16 Oct 2026): phones load the header search after the page. These pin the
// hand-over from the plain field the server draws to the real search, and that desktop is unchanged.
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { WardGlobalSearch } from "@/components/ward-management/ward-global-search-lazy";
import { setCharacterShortcutsEnabled } from "@/components/ward-management/shell/ward-character-shortcuts";
import { installMatchMediaStub } from "./setup/jsdom.setup";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn(), back: vi.fn() }),
  usePathname: () => "/bedchart",
  useSearchParams: () => new URLSearchParams(),
}));

afterEach(cleanup);

function renderSearch() {
  return render(<WardGlobalSearch movements={[]} patients={[]} units={[]} placeholder="Search" />);
}

const input = () => screen.getByTestId("ward-global-search-input");

describe("header search on a phone", () => {
  it("hints at the / key only while the / shortcut is on", () => {
    installMatchMediaStub(true);
    try {
      const { unmount } = renderSearch();
      expect(document.body.textContent).toContain("Press / or Ctrl K");
      unmount();
      setCharacterShortcutsEnabled(false);
      renderSearch();
      expect(document.body.textContent).toContain("Press Ctrl K to search from anywhere.");
      expect(document.body.textContent).not.toContain("Press /");
      expect(document.querySelector("[data-ward-search-shortcut]")).toBeNull();
    } finally {
      setCharacterShortcutsEnabled(true);
    }
  });

  it("draws the plain field first, then the real search in its place", async () => {
    installMatchMediaStub(true);
    renderSearch();
    expect(input()).not.toHaveAttribute("aria-haspopup");
    expect(input()).toHaveAttribute("placeholder", "Search");
    await waitFor(() => expect(input()).toHaveAttribute("aria-haspopup", "listbox"));
    expect(screen.getAllByTestId("ward-global-search")).toHaveLength(1);
  });

  it("keeps the typed text and the focus when the real search arrives", async () => {
    installMatchMediaStub(true);
    renderSearch();
    const field = input() as HTMLInputElement;
    act(() => {
      field.focus();
      field.value = "Hal";
    });
    await waitFor(() => expect(input()).toHaveAttribute("aria-haspopup", "listbox"));
    expect(input()).not.toBe(field);
    expect(input()).toHaveValue("Hal");
    expect(input()).toHaveFocus();
  });

  it("keeps the caret where it was", async () => {
    installMatchMediaStub(true);
    renderSearch();
    const field = input() as HTMLInputElement;
    act(() => {
      field.focus();
      field.value = "Hal";
      field.setSelectionRange(1, 2);
    });
    await waitFor(() => expect(input()).toHaveAttribute("aria-haspopup", "listbox"));
    const loaded = input() as HTMLInputElement;
    expect([loaded.selectionStart, loaded.selectionEnd]).toEqual([1, 2]);
  });

  it("answers Esc and the search shortcut while the real search loads", () => {
    installMatchMediaStub(true);
    renderSearch();
    const field = input() as HTMLInputElement;
    expect(field).not.toHaveAttribute("aria-haspopup");
    fireEvent.keyDown(window, { key: "/" });
    expect(field).toHaveFocus();
    fireEvent.change(field, { target: { value: "Hal" } });
    fireEvent.keyDown(field, { key: "Escape" });
    expect(field).toHaveValue("");
  });
});

describe("header search on desktop", () => {
  it("is the real search from the first render", () => {
    installMatchMediaStub(false);
    renderSearch();
    expect(input()).toHaveAttribute("aria-haspopup", "listbox");
  });
});
