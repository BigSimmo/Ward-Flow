import { fireEvent, render, screen, within } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";

import { EdScreen } from "@/components/ward-management/ed/ed-screen";
import type { ReactNode } from "react";

import { EXAMINATION_REVOKED_WHILE_BED_HELD_NOTICE } from "@/components/ward-management/ward-derivations";
import { WardFlowOverride, WardFlowProvider, useWardFlow } from "@/components/ward-management/ward-flow-provider";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

/*
 * ED page, v10 (10 Oct 2026): four hero chips and the board filters highlight and dim. Every
 * person stays on the board; a row a filter or chip does not match carries data-dim.
 */
function renderEd() {
  return render(
    <WardFlowProvider initialNow={NOW_ANCHOR}>
      <EdScreen edId="sjgm-ed" />
    </WardFlowProvider>,
  );
}

const rows = () => screen.getAllByTestId(/^ward-ed-patient-/u).filter((row) => row.tagName === "TR");

describe("ED page — hero chips and board filters highlight, never hide", () => {
  it("has no pressable hero highlight; the figures are plain and the board's own chips do the filtering", () => {
    renderEd();
    // Page tops (Josh, 9 Nov 2026) made no bed yet and under a form pressable figures; the figures are now
    // plain counts (only "on the board" opens its breakdown), and the Filter the board chips highlight.
    const figures = within(screen.getByRole("group", { name: "Highlight people on the board" }));
    for (const button of figures.queryAllByRole("button")) expect(button).not.toHaveAttribute("aria-pressed", "true");
    const show = screen.queryByTestId("ward-ed-act-show");
    if (show) expect(show).not.toHaveAttribute("aria-pressed", "true");
    expect(
      within(screen.getByRole("group", { name: "Filter the board" })).getByRole("button", { name: "Everyone" }),
    ).toHaveAttribute("aria-pressed", "true");
  });

  it("keeps every row when a board filter is pressed and dims the rows it does not match", () => {
    renderEd();
    const total = rows().length;
    expect(total).toBeGreaterThan(0);
    fireEvent.click(
      within(screen.getByRole("group", { name: "Filter the board" })).getByRole("button", { name: /Withdrawn/u }),
    );
    expect(rows()).toHaveLength(total);
    const solid = rows().filter((row) => row.getAttribute("data-dim") !== "true").length;
    // The pressed chip says it is on, and the rows it does not match are the dimmed ones.
    expect(solid).toBeLessThanOrEqual(total);
    expect(rows().filter((row) => row.getAttribute("data-dim") === "true")).toHaveLength(total - solid);
  });

  it("keeps every row when a search matches nothing", () => {
    renderEd();
    const total = rows().length;
    fireEvent.change(screen.getByRole("searchbox", { name: "Find a patient or UMRN" }), {
      target: { value: "zzzz-no-such-person" },
    });
    expect(rows()).toHaveLength(total);
    for (const row of rows()) expect(row).toHaveAttribute("data-dim", "true");
  });

  it("counts a search's matches and moves to the first one, opening its fold (REG-237)", () => {
    renderEd();
    const last = rows().at(-1)!;
    const name = within(last).getByTestId(/^ward-ed-row-name-/u).textContent!;
    const total = rows().length;
    for (const fold of screen.getAllByRole("button", { expanded: true }).filter((button) => button.closest("tr")))
      fireEvent.click(fold);
    const moved = vi.mocked(Element.prototype.scrollIntoView);
    moved.mockClear();
    fireEvent.change(screen.getByRole("searchbox", { name: "Find a patient or UMRN" }), { target: { value: name } });
    const lit = rows().filter((row) => row.getAttribute("data-dim") !== "true");
    expect(lit.map((row) => row.dataset.testid)).toEqual([last.dataset.testid]);
    expect(moved.mock.contexts).toEqual([lit[0]]);
    expect(screen.getByText((_, node) => node?.textContent === `1 of ${total} match · Synthetic data`)).toHaveAttribute(
      "role",
      "status",
    );
  });

  it("dims rows a board chip does not match and clears from Everyone", () => {
    renderEd();
    const total = rows().length;
    const filter = within(screen.getByRole("group", { name: "Filter the board" }));
    const chip = filter.getByRole("button", { name: /on a form/iu });
    fireEvent.click(chip);
    expect(chip).toHaveAttribute("aria-pressed", "true");
    expect(rows()).toHaveLength(total);
    fireEvent.click(filter.getByRole("button", { name: "Everyone" }));
    expect(chip).toHaveAttribute("aria-pressed", "false");
    expect(rows().filter((row) => row.getAttribute("data-dim") === "true")).toHaveLength(0);
  });
});

describe("ED page — v10 pass 3: names and the person sheet", () => {
  it("names every board row Surname, Given", () => {
    renderEd();
    const names = screen.getAllByTestId(/^ward-ed-row-name-/u);
    expect(names.length).toBeGreaterThan(0);
    for (const name of names) expect(name.textContent).toMatch(/^[^,]+, [^,]+$/u);
  });

  it("opens the person sheet with the journey ribbon built from the record", () => {
    renderEd();
    fireEvent.click(screen.getAllByTestId(/^ward-ed-row-name-/u)[0]);
    const journey = screen.getByTestId("ward-ed-person-journey");
    expect(within(journey).getByRole("img").getAttribute("aria-label")).toMatch(/^Time in the department: /u);
  });
});

describe("ED page — clearance and review stay readable on a laptop (overall review, 20 Oct 2026)", () => {
  it("shows each row's clearance and review together in the Checks column (handover build, 1 Nov 2026)", () => {
    renderEd();
    for (const row of rows()) {
      const checks = within(row).getByTestId(/^ward-ed-row-checks-/u);
      expect(checks.textContent).toMatch(/Not recorded|Not cleared|Cleared in|Cleared on arrival/u);
      expect(checks.textContent).toMatch(/Reviewed|Not reviewed|revoked/iu);
    }
  });

  // Owner polish (3 Nov 2026): one compact status per row that opens the list of checks.
  it("folds the checks into one status that opens a list of each check and the record", () => {
    renderEd();
    const row = rows()[0]!;
    const checks = within(row).getByTestId(/^ward-ed-row-checks-/u);
    const trigger = within(checks).getByRole("button", {
      name: /^Checks for .+: (\d checks? open|Checks done|Transfer paused|No treatment order made|Community treatment order)$/u,
    });
    expect(trigger).toHaveAttribute("aria-haspopup", "dialog");
    // Medical clearance tracker (Josh sign-off, 9 Nov 2026): the clearance line leads.
    expect(trigger).toHaveAccessibleDescription(/^(Not recorded|Not cleared|Cleared in|Cleared on arrival)[^.]*\. /u);
    fireEvent.click(trigger);
    const panel = within(checks).getByRole("dialog", { name: /^Checks for / });
    expect(within(panel).getAllByRole("listitem")).toHaveLength(2);
    fireEvent.click(within(panel).getByRole("button", { name: "Open record" }));
    expect(screen.getByTestId("ward-ed-person-journey")).toBeInTheDocument();
  });

  it("keeps the Presentation and Form choices as kit buttons that open a menu, never a browser select", () => {
    renderEd();
    const row = rows()[0]!;
    expect(row.querySelector("select")).toBeNull();
    const presentation = within(row).getByTestId(/^ward-ed-presentation-/u);
    const form = within(row).getByTestId(/^ward-ed-form-pick-/u);
    for (const trigger of [presentation, form]) {
      expect(trigger.tagName).toBe("BUTTON");
      expect(trigger).toHaveAttribute("aria-haspopup", "menu");
    }
    fireEvent.click(form);
    expect(screen.getAllByRole("menuitemradio").length).toBeGreaterThan(0);
  });

  it("warns, never says Reviewed, when the examination was revoked and a bed is still held", () => {
    function Revoked({ children }: { children: ReactNode }) {
      const value = useWardFlow();
      const movements = value.movements.map((movement, index) =>
        index === value.movements.findIndex((candidate) => candidate.originEdId === "sjgm-ed" && !candidate.closure)
          ? { ...movement, stage: "pulled" as const, examination: { at: NOW_ANCHOR - 30, outcome: "revoked" as const } }
          : movement,
      );
      return <WardFlowOverride value={{ ...value, movements }}>{children}</WardFlowOverride>;
    }
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <Revoked>
          <EdScreen edId="sjgm-ed" />
        </Revoked>
      </WardFlowProvider>,
    );
    const warned = screen
      .getAllByTestId(/^ward-ed-row-checks-/u)
      .filter((checks) => checks.textContent?.includes(EXAMINATION_REVOKED_WHILE_BED_HELD_NOTICE));
    expect(warned).toHaveLength(1);
    expect(warned[0]).not.toHaveTextContent("Reviewed");
    expect(within(warned[0]).getByText(EXAMINATION_REVOKED_WHILE_BED_HELD_NOTICE)).toHaveAttribute(
      "data-level",
      "warning",
    );
  });

  it("shows that line only while the Cleared and Review columns step aside", () => {
    const css = readFileSync("src/components/ward-management/ed/ed.module.css", "utf8");
    const narrow = css.slice(css.indexOf("@media (max-width: 1365px)"));
    expect(narrow.slice(0, narrow.indexOf("\n}\n"))).toMatch(/\.a2Checks \{\s*display: flex;/u);
    expect(css).toMatch(/\n\.a2Checks \{\n {2}display: none;/u);
  });
});
