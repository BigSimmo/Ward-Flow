// MR-21: away from the ward's own page, check-in with no bed pulled asks which bed, as the ward does.
// Synthetic seed only.
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { PatientArrivalDialogs } from "@/components/ward-management/patients/patient-arrival-dialogs";
import { wardBedItems } from "@/components/ward-management/ward-bed-list-pack-rows";
import { WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import { arrivalReadyBeds } from "@/components/ward-management/ward/ward-pull-bed-choice-sheet";

afterEach(cleanup);

const seed = seedWardFlowState();
const unit = seed.units.find(
  (candidate) =>
    arrivalReadyBeds(
      wardBedItems({
        ...seed,
        unit: candidate,
        now: NOW_ANCHOR,
        criteriaLedOn: false,
        dayZero: new Date(),
        resolvePatientIdentity: () => ({ formalName: "Test, Person" }) as never,
        wardReferralInbox: () => [],
      }),
    ).length > 0,
)!;
const movement = {
  ...seed.movements[0]!,
  admissionId: undefined,
  heldBedNumber: undefined,
  acceptedUnitId: unit.id,
  stage: "moving" as const,
  closure: undefined,
};

const show = (asking: "identity" | "exception", onRecord: (extra: { bedNumber?: number }) => void) =>
  render(
    <WardFlowProvider initialNow={NOW_ANCHOR}>
      <PatientArrivalDialogs
        asking={asking}
        movement={movement}
        admissions={seed.admissions}
        identity="Test, Person"
        unit={unit}
        onClose={() => {}}
        onRecord={onRecord}
      />
    </WardFlowProvider>,
  );

describe("check-in from the patient page with no bed pulled (MR-21)", () => {
  it.each(["identity", "exception"] as const)("asks for the bed before the %s check", async (asking) => {
    const onRecord = vi.fn();
    show(asking, onRecord);
    const sheet = await screen.findByTestId("ward-pull-then-arrive");
    expect(within(sheet).getAllByText("Choose the bed").length).toBeGreaterThan(0);
    expect(screen.queryByText(/next ready bed is used/u)).toBeNull();
    fireEvent.click(within(sheet).getAllByRole("radio")[0]!);
    fireEvent.submit(sheet.querySelector("form")!);
    const testId = asking === "identity" ? "ward-patient-arrival-identity" : "ward-patient-arrive-check";
    expect(await screen.findByTestId(testId)).toBeInTheDocument();
    if (asking === "identity") {
      expect(screen.getByTestId(testId)).toHaveTextContent(/Bed \d\d/u);
      fireEvent.click(screen.getByRole("button", { name: "Record check-in" }));
      expect(onRecord).toHaveBeenCalledWith(expect.objectContaining({ bedNumber: expect.any(Number) }));
    }
  });
});
