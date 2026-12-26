import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  usePathname: () => "/bedchart/capacity",
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn(), prefetch: vi.fn() }),
}));

import { bedMeetingSheet } from "@/components/ward-management/capacity/bed-meeting-derivations";
import { StepDownRowDetail, useStepDownRefer } from "@/components/ward-management/capacity/step-down-board";
import { travelTimeGap, WardNearHome } from "@/components/ward-management/referrals/ward-near-home";
import { resetWardAccessStoreForTests, setWardAccess } from "@/components/ward-management/shell/ward-access-store";
import { setWardFeatureFlagOnDevice } from "@/components/ward-management/shell/ward-feature-flag-store";
import { DEFAULT_DUE_SOON_THRESHOLDS } from "@/components/ward-management/ward-clock";
import { WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { seedWardFlowState, wardFlowReducer } from "@/components/ward-management/ward-flow-reducer";
import type { Movement } from "@/components/ward-management/ward-model";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import type { StepDownBoardRow } from "@/components/ward-management/ward-step-down";
import { unitHealthService } from "@/components/ward-management/ward-service-scope";
import { ToastProvider } from "@/components/wf";
import { boardWaitingReferrals } from "@/components/ward-management/ward/ward-screen-board-waiting";

const seed = seedWardFlowState();
const movement = seed.movements.find(
  (row) => row.stage === "placement_requested" && !row.closure && ["Female", "Male"].includes(row.gender ?? ""),
)!;
const stay = seed.admissions.find((row) => row.state === "occupied")!;
const fromUnit = seed.units.find((unit) => unit.id === stay.unitId)!;
// A ward the engine takes a plain Refer to for this person.
const ward = seed.units.find((unit) => {
  if (unit.id === stay.unitId || movement.referredUnitIds.includes(unit.id)) return false;
  const after = wardFlowReducer(seed, {
    type: "REFER_TO_UNITS",
    role: "coordinator",
    now: NOW_ANCHOR,
    movementId: movement.id,
    unitIds: [unit.id],
  });
  return after.rejections.length === seed.rejections.length;
})!;

afterEach(() => {
  cleanup();
  act(() => {
    setWardFeatureFlagOnDevice("role-access", null);
    resetWardAccessStoreForTests();
  });
});

function Detail({ transferMovement }: { transferMovement: Movement }) {
  const row = {
    admission: stay,
    fromUnit,
    fromUnitHasFreeBed: false,
    wards: [{ unit: ward, readyBeds: 1 }],
    transferMovement,
    swapCandidates: [],
    placementReview: [],
  } as unknown as StepDownBoardRow;
  return <StepDownRowDetail row={row} kit={useStepDownRefer(NOW_ANCHOR)} />;
}

function show(transferMovement: Movement) {
  act(() => {
    setWardFeatureFlagOnDevice("role-access", true);
    setWardAccess({ role: "coordinator", scope: { kind: "statewide" } });
  });
  render(
    <WardFlowProvider initialNow={NOW_ANCHOR}>
      <ToastProvider>
        <Detail transferMovement={transferMovement} />
      </ToastProvider>
    </WardFlowProvider>,
  );
  return screen.getByRole("button", { name: /^Refer/u });
}

describe("REG-114: the Step down board's Refer", () => {
  it("offers Undo, as every other Refer does", async () => {
    fireEvent.click(show(movement));
    expect(await screen.findByRole("button", { name: /undo/iu })).toBeInTheDocument();
  });

  it("says a gender placement review comes first, before the press", () => {
    const button = show({ ...movement, gender: "Non-binary", genderPlacements: undefined } as Movement);
    expect(button).toHaveAttribute("aria-disabled", "true");
    fireEvent.click(button);
    expect(screen.queryByRole("button", { name: /undo/iu })).toBeNull();
  });
});

describe("REG-131: near home on the step-down ward lists", () => {
  it("marks the local ward only, and says once that travel times are not recorded", () => {
    const home = { region: "Great Southern" } as const;
    render(
      <>
        <p data-testid="near">
          <WardNearHome siteCode="ALB" home={home} />
        </p>
        <p data-testid="far">
          <WardNearHome siteCode="BRM" home={home} />
        </p>
      </>,
    );
    expect(screen.getByTestId("near")).toHaveTextContent("Local");
    expect(screen.getByTestId("far")).not.toHaveTextContent("Local");
    expect(travelTimeGap(["ALB", "BRM"], {})).toBe("Travel time not recorded");
    expect(travelTimeGap([], {})).toBeUndefined();
  });
});

describe("REG-41: a service desk's gap is over its own wards", () => {
  it("counts the beds of the wards given, and names the service", () => {
    const base = {
      units: seed.units,
      movements: seed.movements,
      bedReleases: seed.bedReleases,
      admissions: seed.admissions,
      leaveBeds: seed.leaveBeds,
      now: NOW_ANCHOR,
      thresholds: DEFAULT_DUE_SOON_THRESHOLDS,
      service: null,
      nameOf: (row: { id: string }) => row.id,
    };
    const service = unitHealthService(fromUnit)!;
    const network = bedMeetingSheet(base).short;
    const own = bedMeetingSheet({
      ...base,
      gapUnits: seed.units.filter((unit) => unitHealthService(unit) === service),
      gapScope: service,
    }).short;
    expect(network.scope).toBeUndefined();
    expect(own.scope).toBe(service);
    expect(own.waiting).toBe(network.waiting);
    expect(own.gap).toBeLessThan(network.gap);
  });
});

describe("R2-10-15: who needs a bed", () => {
  it("lists the longest wait first", () => {
    const rows = boardWaitingReferrals({
      inboxEntries: [],
      movements: seed.movements,
      admissions: seed.admissions,
      incoming: seed.movements.slice(0, 8),
      unitId: ward.id,
      units: seed.units,
      now: NOW_ANCHOR,
      resolvePatientIdentity: () => ({ formalName: "Example, Person", umrn: "U1" }) as never,
    });
    const waits = rows.map((row) => row.waitedMinutes);
    expect(waits).toEqual([...waits].sort((a, b) => b - a));
    expect(rows).toHaveLength(8);
  });
});
