import "@testing-library/jest-dom/vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { PatientNowScreen } from "@/components/ward-management/patients/patient-now-screen";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import { OVERRIDE_REASONS } from "@/components/ward-management/ward-change-reasons";
import { noWardFitsLine } from "@/components/ward-management/referrals/find-a-ward";

vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`NEXT_REDIRECT ${url}`);
  },
  usePathname: () => "/bedchart/people/WF-308",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
}));

// U5 (friction review, 30 Nov 2026): when no ward fits, say why once and leave a way forward.
describe("noWardFitsLine", () => {
  const review = { fit: false };
  it("says nothing while any ward fits", () => {
    expect(noWardFitsLine([{ fit: true }, review], { needed: true, anyFree: false })).toBeUndefined();
    expect(noWardFitsLine([], { needed: false, anyFree: false })).toBeUndefined();
  });
  it("names the missing locked bed and the recorded-reason path", () => {
    expect(noWardFitsLine([review, review], { needed: true, anyFree: false })).toBe(
      "Needs a locked bed, and none of these 2 wards has one free. Tick a ward to ask it with a recorded reason, or find a bed elsewhere.",
    );
  });
  it("offers only a bed elsewhere when no reason can place the person", () => {
    expect(noWardFitsLine([{ fit: false, unsuitable: true }], { needed: false, anyFree: false })).toBe(
      "The one ward here does not fit every check. Find a bed elsewhere.",
    );
  });
  it("keeps the negative meaning for one ward with no locked bed and for several unfit wards", () => {
    expect(noWardFitsLine([review], { needed: true, anyFree: false })).toBe(
      "Needs a locked bed, and the one ward here has none free. Tick a ward to ask it with a recorded reason, or find a bed elsewhere.",
    );
    expect(noWardFitsLine([review, review], { needed: false, anyFree: false })).toBe(
      "None of these 2 wards fits every check. Tick a ward to ask it with a recorded reason, or find a bed elsewhere.",
    );
  });
});

describe("Ask wards when no ward fits", () => {
  it("shows one plain line, lets a reason ward be ticked and asks it with a recorded reason", () => {
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <PatientNowScreen movementId="WF-308" />
      </WardFlowProvider>,
    );
    const gate = screen.queryByTestId("ward-patient-gate-bed");
    if (gate) fireEvent.click(within(gate).getByRole("button"));
    const region = screen.getByRole("region", { name: "Ask wards" });
    expect(within(region).getByTestId("ward-ask-none-fit").textContent).toMatch(/^Needs a locked bed/u);
    expect(within(region).getByTestId("ward-ask-find-elsewhere")).toHaveTextContent("Find a bed elsewhere");
    // The designation repeat is gone from each row.
    expect(region.textContent ?? "").not.toContain("(All open)");

    const boxes = within(region)
      .getAllByRole("checkbox")
      .filter((box) => !box.hasAttribute("disabled"));
    expect(boxes.length, "no ward can be asked with a reason").toBeGreaterThan(0);
    fireEvent.click(boxes[0]!);
    const ask = within(region).getByRole("button", { name: /^Ask 1 ward with a reason/u });
    expect(ask).toHaveAttribute("aria-disabled", "true");
    fireEvent.click(within(region).getByTestId("ward-ask-reason"));
    const option = document.querySelector(`[role="option"][data-value="${OVERRIDE_REASONS[0]}"]`);
    if (!option) throw new Error("no reason option");
    fireEvent.click(option);
    expect(ask).not.toHaveAttribute("aria-disabled");
    fireEvent.click(ask);

    const after = screen.getByRole("region", { name: "Ask wards" });
    expect(within(after).getByRole("list", { name: /^Asked/u }).children).toHaveLength(1);
  });
});
