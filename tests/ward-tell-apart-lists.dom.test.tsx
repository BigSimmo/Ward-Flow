import "@testing-library/jest-dom/vitest";
import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { CapacityNeedsMe } from "@/components/ward-management/capacity/capacity-needs-me";
import { dischargeSameNames } from "@/components/ward-management/discharges/discharge-tell-apart";
import type { DischargeRecord } from "@/components/ward-management/ward-discharge-records";
import { WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { NOW_ANCHOR as NOW } from "@/components/ward-management/ward-sites";
import { ageSexText, SameNameTag } from "@/components/ward-management/ward-tell-apart";

/** RR-03 and REG-85 (Josh, 26 Dec 2026). Synthetic seed only. */
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
  usePathname: () => "/bedchart/capacity",
  useSearchParams: () => new URLSearchParams(),
}));

const seed = seedWardFlowState();
const DAY_ZERO = new Date(2026, 9, 25);

describe("telling two people apart (RR-03)", () => {
  it("adds the age and sex, and leaves out what is not recorded", () => {
    const person = seed.patients.find((row) => row.dateOfBirth && row.sex)!;
    expect(ageSexText(person, DAY_ZERO, NOW)).toMatch(new RegExp(`^ · \\d+y · ${person.gender ?? person.sex}$`, "u"));
    expect(
      ageSexText({ ...person, dateOfBirth: undefined, sex: undefined, gender: undefined } as never, DAY_ZERO, NOW),
    ).toBe("");
    expect(ageSexText(undefined, DAY_ZERO, NOW)).toBe("");
  });

  it("tags both people on Discharges who share a surname, and nobody else", () => {
    const record = (admissionId: string, familyName: string, umrn: string) =>
      ({
        admissionId,
        identity: { kind: "linked", patient: { id: umrn, umrn, givenName: "Synthetic", familyName } },
      }) as unknown as DischargeRecord;
    expect([
      ...dischargeSameNames([
        record("a", "Examplar", "UM1"),
        record("b", "Examplar", "UM2"),
        record("c", "Other", "UM3"),
      ]),
    ]).toEqual(["a", "b"]);
    render(<SameNameTag show testId="tag" />);
    expect(screen.getByTestId("tag")).toHaveTextContent("Same name");
  });
});

describe("Needs you on Capacity (REG-85)", () => {
  it("puts act-now rows first, and ends an overdue row with how late it is", () => {
    render(
      <WardFlowProvider initialNow={NOW}>
        <CapacityNeedsMe now={NOW} edWaiting={null} />
      </WardFlowProvider>,
    );
    const rows = screen.getAllByTestId("capacity-needs-you-row");
    const urgent = rows.map((row) => row.querySelector('[data-wf-glyph="danger"]') !== null);
    expect(urgent).toEqual([...urgent].sort((a, b) => Number(b) - Number(a)));
    const late = rows.map((row) => within(row).queryByText(/ overdue$/u)?.textContent);
    expect(late.some(Boolean), "the seed holds an overdue job").toBe(true);
    for (const row of rows) expect(row).not.toHaveTextContent(/WF-\d/u);
  });
});
