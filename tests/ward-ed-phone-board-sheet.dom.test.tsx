import { fireEvent, render, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const push = vi.fn();
vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/navigation")>()),
  useRouter: () => ({ push, replace: vi.fn(), back: vi.fn(), forward: vi.fn(), refresh: vi.fn(), prefetch: vi.fn() }),
}));

vi.mock("next/link", () => ({
  default: ({ children, href, ...rest }: { children: ReactNode; href: string }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

import { EdScreen } from "@/components/ward-management/ed/ed-screen";
import { WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

/**
 * v10 ED page, phone: the board is a priority list of compact rows (tier, name, one meta line, the
 * wait and the next step). A row opens the person sheet, which pins "Open patient" and the next
 * step, and lists every other action the row offered, so nothing is lost by dropping the row's
 * action strip. The inline forms open inside the sheet. A12-04 (Josh, 13 Nov 2026): "Open patient"
 * opens the patient page, as on All EDs; the department's time record has its own button.
 */

const original = typeof window !== "undefined" ? window.matchMedia : undefined;

beforeEach(() => {
  push.mockClear();
  window.matchMedia = ((query: string) => ({
    matches: query === "(max-width: 46.4375rem)",
    media: query,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    addListener: () => undefined,
    removeListener: () => undefined,
    onchange: null,
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
});

afterEach(() => {
  if (original) window.matchMedia = original;
});

function renderPhoneBoard() {
  render(
    <WardFlowProvider initialNow={NOW_ANCHOR}>
      <EdScreen edId="rph-ed" />
    </WardFlowProvider>,
  );
  return screen.getAllByRole("listitem").filter((row) => row.dataset.testid?.startsWith("ward-ed-patient-"));
}

describe("ED board on phone", () => {
  it("renders compact rows with no action strip", () => {
    const rows = renderPhoneBoard();
    expect(rows.length).toBeGreaterThan(0);
    expect(document.querySelector('[data-testid^="ward-ed-patient-"]')?.tagName).toBe("LI");
    expect(screen.queryByRole("table", { name: /Emergency department board/ })).toBeNull();
    expect(document.querySelector('[data-testid^="ward-ed-unfold-"]')).toBeNull();
    expect(document.querySelector('[data-testid^="ward-ed-expand-"]')).toBeNull();
    for (const row of rows) {
      expect(within(row).getAllByRole("button")).toHaveLength(1);
      // B3 (D-21): no ED bay is recorded, so the row never invents one (the sheet says "bay not recorded").
      expect(row.textContent).not.toMatch(/Bay \d+/);
    }
  });

  it("opens the person sheet with Open patient, the next step and every other action", () => {
    const rows = renderPhoneBoard();
    const row = rows.find((candidate) => /Record exam$/.test(candidate.textContent ?? ""));
    expect(row).toBeDefined();
    const id = row!.dataset.testid!.replace("ward-ed-patient-", "");
    fireEvent.click(within(row!).getByRole("button"));

    const sheet = screen.getByTestId(`ward-ed-phone-sheet-${id}`);
    expect(within(sheet).getByRole("button", { name: "Patient page" })).toBeTruthy();
    expect(sheet.textContent?.toLowerCase()).toContain("bay not recorded");
    const actions = screen.getByTestId(`ward-ed-phone-actions-${id}`);
    // Josh (31 Oct 2026): the sheet's actions take the desktop menu's groups, with the greyed ones
    // folded under "Not available yet", closed until opened. D10 (D-396): the sheet already holds the
    // Presentation and Plan pickers, so its actions draw no Patient record group with a second pair.
    expect(within(actions).queryByRole("group", { name: "Patient record" })).toBeNull();
    for (const name of ["Edit presentation", "Edit plan"]) {
      expect(within(actions).queryByRole("button", { name })).toBeNull();
    }
    const fold = within(actions).queryByRole("button", { name: /^Not available yet \(\d+\)$/ });
    if (fold) {
      expect(fold.getAttribute("aria-expanded")).toBe("false");
      fireEvent.click(fold);
    }
    for (const name of ["Record outcome", "Withdraw referral"]) {
      expect(within(actions).getByRole("button", { name })).toBeTruthy();
    }
    // The sheet is the record, so the group leaves out View patient record (Open patient, in the
    // footer, goes to the patient page; Where their time went opens the department's record).
    expect(within(actions).queryByRole("button", { name: "View patient record" })).toBeNull();
    // Change 2 (D-77): the pinned next step is Record exam, so the list does not offer it again.
    expect(within(actions).queryByRole("button", { name: "Record examination" })).toBeNull();

    // The pinned next step opens the examination outcome popup over the sheet (redesign,
    // pop-record-exam, Josh 31 Oct 2026; it was a form inside the sheet before).
    fireEvent.click(within(sheet).getByRole("button", { name: "Record exam" }));
    const exam = screen.getByRole("dialog", { name: "Examination outcome" });
    expect(within(exam).getByText(/Examination outcome for/)).toBeTruthy();
  });

  it("opens the outcome form from the sheet's action list", () => {
    const rows = renderPhoneBoard();
    const row = rows.find((candidate) => /Record exam$/.test(candidate.textContent ?? ""))!;
    const id = row.dataset.testid!.replace("ward-ed-patient-", "");
    fireEvent.click(within(row).getByRole("button"));
    const actions = screen.getByTestId(`ward-ed-phone-actions-${id}`);
    const outcome = within(actions).getByRole("button", { name: "Record outcome" });
    fireEvent.click(outcome);
    expect(outcome.getAttribute("aria-expanded")).toBe("true");
  });

  it("Open patient closes the sheet and opens the patient page, not the ED record", () => {
    const rows = renderPhoneBoard();
    const id = rows[0].dataset.testid!.replace("ward-ed-patient-", "");
    fireEvent.click(within(rows[0]).getByRole("button"));
    fireEvent.click(
      within(screen.getByTestId(`ward-ed-phone-sheet-${id}`)).getByRole("button", { name: "Patient page" }),
    );
    expect(screen.queryByTestId(`ward-ed-phone-sheet-${id}`)).toBeNull();
    expect(push).toHaveBeenCalledTimes(1);
    expect(push.mock.calls[0][0]).toMatch(/^\/bedchart\/people\/[^/]+$/u);
    expect(screen.queryByRole("button", { name: "Close patient details" })).toBeNull();
  });

  it("Where their time went closes the sheet and opens the ED record", () => {
    const rows = renderPhoneBoard();
    const id = rows[0].dataset.testid!.replace("ward-ed-patient-", "");
    fireEvent.click(within(rows[0]).getByRole("button"));
    fireEvent.click(
      within(screen.getByTestId(`ward-ed-phone-sheet-${id}`)).getByRole("button", { name: "Where their time went" }),
    );
    expect(screen.queryByTestId(`ward-ed-phone-sheet-${id}`)).toBeNull();
    expect(push).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Close patient details", hidden: true })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Where their time went", hidden: true })).toBeTruthy();
  });
});
