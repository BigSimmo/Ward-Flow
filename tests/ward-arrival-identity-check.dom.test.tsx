import "@testing-library/jest-dom/vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";

import { WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import { WardScreen } from "@/components/ward-management/ward/ward-screen";
import { chooseFirstArrivalBed } from "./helpers/ward-arrival-bed";

vi.mock("next/link", () => ({
  default: ({ children, href, ...rest }: { children: ReactNode; href: string }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

// Walk-through WT-11 (26 Oct 2026): Confirm arrival was one tap with no second identifier. The
// ward now checks the name and UMRN before the arrival is recorded, as a departure does. WF-014 is
// a synthetic seed journey moving to rph-adult-secure with transport collected.
function renderWard() {
  render(
    <WardFlowProvider initialNow={NOW_ANCHOR}>
      <WardScreen unitId="rph-adult-secure" />
    </WardFlowProvider>,
  );
}

describe("Confirm arrival checks who has arrived first (walk-through WT-11)", () => {
  it("asks with the person's name and UMRN before recording the arrival", async () => {
    renderWard();
    fireEvent.click(screen.getByTestId("ward-confirm-arrival-WF-014"));
    const bed = await chooseFirstArrivalBed();
    const check = await screen.findByTestId("ward-arrival-identity");
    // Audit four #45: one question, "Check in at the ward?", with the ward named under it.
    expect(check).toHaveTextContent(/Check the wristband matches before you record the arrival at \S/u);
    // R-MOVE-10 (Josh, 14 Nov 2026): three identifiers in one name order, and
    // where the person came from.
    expect(within(check).getByRole("heading", { name: "Check in at the ward?" })).toBeTruthy();
    const facts = within(check).getByTestId("ward-arrival-identity-check");
    const value = (label: string) =>
      Array.from(facts.querySelectorAll("dt")).find((term) => term.textContent === label)?.nextElementSibling
        ?.textContent ?? "";
    expect(value("Name")).toMatch(/^[A-Z' -]+, [A-Z][a-z]/u);
    expect(value("UMRN")).toMatch(/^UM\d+$/u);
    expect(value("Date of birth")).toMatch(/^\d{2}\/\d{2}\/\d{4} · \d+ y$/u);
    expect(value("Coming from")).not.toBe("");
    expect(value("Bed")).toBe(`Bed ${bed}`);
    expect(facts.textContent).not.toMatch(/not recorded/iu);
    // Nothing is recorded until the check is confirmed.
    expect(screen.getByTestId("ward-confirm-arrival-WF-014")).toBeInTheDocument();
    fireEvent.click(within(check).getByRole("button", { name: "Record check-in" }));
    expect(screen.queryByTestId("ward-confirm-arrival-WF-014")).not.toBeInTheDocument();
  });

  it("records nothing when the check is cancelled", async () => {
    renderWard();
    fireEvent.click(screen.getByTestId("ward-confirm-arrival-WF-014"));
    await chooseFirstArrivalBed();
    fireEvent.click(
      within(await screen.findByTestId("ward-arrival-identity")).getByRole("button", { name: "Not yet" }),
    );
    expect(screen.queryByTestId("ward-arrival-identity")).not.toBeInTheDocument();
    expect(screen.getByTestId("ward-confirm-arrival-WF-014")).toBeInTheDocument();
  });
});
