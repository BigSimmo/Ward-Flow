import "@testing-library/jest-dom/vitest";
import { render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/link", () => ({
  default: ({ children, href, ...rest }: { children: ReactNode; href: string }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

import { dischargeRowDateFacts } from "@/components/ward-management/discharges/discharge-row-dates";
import { DischargeRowDates } from "@/components/ward-management/discharges/discharge-row-dates";
import type { Movement } from "@/components/ward-management/ward-model";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

/** C13-6 (approved 1 Dec 2026): a Discharges row shows the leave-return and legal review dates. Synthetic seed only. */
describe("Discharges row dates (C13-6)", () => {
  const state = seedWardFlowState();
  const onLeave = state.leaveBeds[0]!;
  const stay = state.admissions.find((admission) => admission.id === onLeave.admissionId)!;

  it("reads the typed leave return for a stay on leave, and nothing for one that is not", () => {
    expect(dischargeRowDateFacts(stay, state, state.leaveBeds)).toEqual({
      leaveReturn: onLeave.expectedReturn,
      review: null,
    });
    expect(dischargeRowDateFacts(stay, state, [])).toEqual({ leaveReturn: null, review: null });
    expect(dischargeRowDateFacts(undefined, state, state.leaveBeds)).toEqual({ leaveReturn: null, review: null });
  });

  it("reads the review by day typed from the form in force, and not once a person recorded it ended", () => {
    const movement = (form: Movement["legalForm"]) =>
      ({ id: "WF-TEST", admissionId: stay.id, patientId: stay.patientId, legalForm: form }) as unknown as Movement;
    const reviewBy = NOW_ANCHOR + 3 * 24 * 60;
    expect(
      dischargeRowDateFacts(stay, { movements: [movement({ code: "6A", reviewBy } as Movement["legalForm"])] }, []),
    ).toEqual({ leaveReturn: null, review: { code: "6A", at: reviewBy } });
    expect(
      dischargeRowDateFacts(
        stay,
        { movements: [movement({ code: "6A", reviewBy, endedBy: "revoked" } as Movement["legalForm"])] },
        [],
      ).review,
    ).toBeNull();
  });

  it("draws the leave tag for the seeded stay on leave", () => {
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <DischargeRowDates admissionId={stay.id} />
      </WardFlowProvider>,
    );
    expect(screen.getByTestId(`ward-discharge-row-dates-${stay.id}`)).toHaveTextContent(/^, ?On leave, back /);
  });

  it("the seed gives that stay a discharge to work, so the Discharges board has a row to show it on", () => {
    expect(state.bedReleases.some((release) => release.admissionId === stay.id && release.state !== "discharged")).toBe(
      true,
    );
  });
});
