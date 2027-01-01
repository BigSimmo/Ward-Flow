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
import { ArrivalBed } from "@/components/ward-management/ward-arrival-bed";
import { wardFlowReducer } from "@/components/ward-management/ward-flow-reducer";
import { NO_BED_READY_AT_CHECK_IN } from "@/components/ward-management/ward/ward-bed-at-check-in";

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

/*
 * MR-21, D-808 (Josh, 1 Jan 2027): with no bed ready, every check-in route (ward home, Bed board,
 * patient page and Tools all render this one step) says so and sends no bed, and the record then
 * holds no bed until the ward places the person.
 */
describe("check-in with no bed ready (MR-21, D-808)", () => {
  it("says no bed is ready, sends no bed, and the record holds none", () => {
    const seen: Array<{ bed: string | undefined; bedNumber: number | undefined }> = [];
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <ArrivalBed
          movement={movement}
          unit={unit}
          beds={[{ bedNumber: 1, status: "occupied" } as never]}
          onClose={() => {}}
        >
          {(bed, bedNumber) => {
            seen.push({ bed, bedNumber });
            return <p>{bed}</p>;
          }}
        </ArrivalBed>
      </WardFlowProvider>,
    );
    expect(screen.getByText(NO_BED_READY_AT_CHECK_IN)).toBeInTheDocument();
    expect(screen.queryByTestId("ward-pull-then-arrive")).toBeNull();
    expect(seen.at(-1)).toEqual({ bed: NO_BED_READY_AT_CHECK_IN, bedNumber: undefined });

    const seeded = seed.movements.find(
      (candidate) =>
        !candidate.closure &&
        candidate.stage === "moving" &&
        candidate.transport?.collectedAt !== undefined &&
        candidate.admissionId === undefined &&
        candidate.acceptedUnitId !== undefined,
    )!;
    const full = {
      ...seed,
      units: seed.units.map((ward) =>
        ward.id === seeded.acceptedUnitId
          ? {
              ...ward,
              isClosed: false,
              empty: { ...ward.empty, value: 0 },
              allocatable: { ...ward.allocatable, value: 0 },
            }
          : ward,
      ),
    };
    const after = wardFlowReducer(full, {
      type: "PATIENT_ARRIVED",
      role: "ward",
      now: NOW_ANCHOR,
      actingUnitId: seeded.acceptedUnitId!,
      movementId: seeded.id,
    });
    const stay = after.admissions.find((candidate) => candidate.movementId === seeded.id);
    expect(stay?.state).toBe("occupied");
    expect(stay?.bedNumber).toBeUndefined();
  });
});
