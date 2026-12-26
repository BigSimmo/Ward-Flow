// D-436 (Josh, 13 Dec 2026) ward board mock-up: the hero's More pill (item 3, audit V5-6), the bed
// tile's state line (V5-3), and the checks card's rows (V5-7). Synthetic data only.
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { WardHeroMore, wardHeroMoreItems } from "@/components/ward-management/ward/ward-hero-more";
import { tileStateLine } from "@/components/ward-management/ward/ward-home-tab-today";
import { wardCheckRows } from "@/components/ward-management/ward/ward-checks-foot";

afterEach(cleanup);

describe("ward hero More pill (D-436 item 3)", () => {
  it("holds Staff needed, Open on TV and Switch ward in that order, each only when offered", () => {
    const go = vi.fn();
    const all = wardHeroMoreItems(
      { staffNeeded: () => {}, tvHref: "/tv", switchWard: () => {}, unitName: "Ward 1" },
      go,
    );
    expect(all.map((item) => item.id)).toEqual(["staff-needed", "tv", "switch"]);
    all[1]!.onSelect();
    expect(go).toHaveBeenCalledWith("/tv");
    expect(wardHeroMoreItems({ unitName: "Ward 1", switchWard: () => {} }, go).map((item) => item.id)).toEqual([
      "switch",
    ]);
    expect(wardHeroMoreItems({ unitName: "Ward 1" }, go)).toEqual([]);
    // REG-106: Notices, Shift brief and Ward handover follow the ward's own actions, in the one menu.
    const notices = { id: "notices", label: "Notices", onSelect: () => {} };
    expect(wardHeroMoreItems({ unitName: "Ward 1", staffNeeded: () => {}, pages: [notices] }, go)).toEqual([
      expect.objectContaining({ id: "staff-needed" }),
      notices,
    ]);
  });

  it("draws nothing when it would be empty, and a menu named More ward actions otherwise", () => {
    const { container } = render(<WardHeroMore unitName="Ward 1" />);
    expect(container).toBeEmptyDOMElement();
    const staff = vi.fn();
    render(<WardHeroMore unitName="Ward 1" staffNeeded={staff} />);
    fireEvent.click(screen.getByRole("button", { name: "More ward actions" }));
    // DA-085: placing the panel takes no transition, so reduced motion cannot leave it off the screen.
    expect(screen.getByRole("menu").style.transitionProperty).toBe("none");
    fireEvent.click(screen.getByRole("menuitem", { name: "Staff needed" }));
    expect(staff).toHaveBeenCalledTimes(1);
  });
});

describe("bed tile state line (audit V5-3)", () => {
  it("puts the length of stay first, then the note, and leaves out the plain Occupied word", () => {
    expect(tileStateLine("Past date", "130d")).toBe("130d · Past date");
    expect(tileStateLine("Occupied", "210d")).toBe("210d");
    expect(tileStateLine("Place someone", "")).toBe("Place someone");
  });
});

describe("checks card rows (audit V5-7)", () => {
  it("names the legal authority and constant observation staff as rows, intake limits only when set", () => {
    const rows = wardCheckRows({ id: "rph-adult-secure", intakeConstraints: [] }, 2, 1);
    // Clinical sitting 26 Dec 2026, DA-078: the staff row says ward beds, and accepted people get their own row.
    expect(rows.map((row) => row.label)).toEqual([
      "Involuntary admissions",
      "Staff on constant observation, ward beds",
      "People accepted, on constant observation",
    ]);
    expect(rows[1]!.value).toBe("2");
    expect(rows[2]!.value).toBe("1");
    const limited = wardCheckRows({ id: "rph-adult-secure", intakeConstraints: ["infection_control"] }, 0, 0);
    expect(limited.find((row) => row.id === "intake")?.value).toBe("Infection control");
  });
});
