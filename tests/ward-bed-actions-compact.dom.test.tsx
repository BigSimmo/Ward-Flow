// D-442 (V5-14): the phone bed sheet's foot is one row, the main step and More.
import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { BedActions, type BedAction } from "@/components/ward-management/ward/ward-bed-dossier-bits";

const actions: BedAction[] = [
  { id: "leave", label: "Record discharge", onAction: vi.fn() },
  { id: "blocker", label: "Record why not leaving", onAction: vi.fn() },
  { id: "ed", label: "Mark at an ED", onAction: vi.fn() },
];

describe("BedActions compact", () => {
  it("shows the main step and More only, with every other step and Patient page inside More", () => {
    render(
      <BedActions
        band
        compact
        actions={actions}
        mainId="leave"
        linkItem={{ label: "Patient page", href: "/bedchart/person/x" }}
      />,
    );
    const bar = screen.getByTestId("bed-record-actions");
    expect(
      within(bar)
        .getAllByRole("button")
        .map((b) => b.textContent),
    ).toEqual(["Record discharge", "More"]);
    fireEvent.click(within(bar).getByRole("button", { name: "More" }));
    const items = within(bar)
      .getAllByRole("menuitem")
      .map((i) => i.textContent);
    expect(items).toEqual(expect.arrayContaining(["Record why not leaving", "Mark at an ED", "Patient page"]));
  });

  it("leads with the first step when none is marked for the stay", () => {
    render(<BedActions band compact actions={actions} mainId={null} />);
    expect(screen.getAllByRole("button").map((b) => b.textContent)).toEqual(["Record discharge", "More"]);
  });

  it("with none marked, skips a disabled or link step and leads with the first enabled button step", () => {
    const list: BedAction[] = [
      { id: "ed", label: "Disabled step", onAction: vi.fn(), disabledReason: "Not now" },
      { id: "blocker", label: "Link step", href: "/somewhere" },
      { id: "leave", label: "Record discharge", onAction: vi.fn() },
    ];
    render(<BedActions band compact actions={list} mainId={null} />);
    expect(screen.getAllByRole("button")[0].textContent).toBe("Record discharge");
  });
});
