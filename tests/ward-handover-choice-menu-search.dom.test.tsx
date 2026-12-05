import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import { HandoverChoiceMenu, type HandoverChoice } from "@/components/ward-management/handover/handover-page-parts";

// Synthetic places: two groups, more than the search threshold.
const choices: HandoverChoice[] = [
  { kind: "heading", id: "h-north", label: "Northern wards" },
  ...Array.from({ length: 8 }, (_, i) => ({ id: `n${i}`, label: `Alder ${i}` })),
  { kind: "heading", id: "h-south", label: "Southern wards" },
  ...Array.from({ length: 8 }, (_, i) => ({ id: `s${i}`, label: `Birch ${i}` })),
];

describe("HandoverChoiceMenu search", () => {
  it("drops a heading left with no places, and does not name the search box as a group", async () => {
    const user = userEvent.setup();
    render(
      <HandoverChoiceMenu label="Show" value="n0" choices={choices} onChange={() => {}} searchLabel="Search places" />,
    );
    await user.click(screen.getByRole("button", { name: /Show/u }));
    const menu = await screen.findByRole("menu");
    expect(within(menu).queryByRole("group", { name: /Search/u })).toBeNull();
    await user.type(screen.getByRole("searchbox", { name: "Search places" }), "alder");
    expect(within(menu).getByText("Northern wards")).toBeInTheDocument();
    expect(within(menu).queryByText("Southern wards")).toBeNull();
  });
});
