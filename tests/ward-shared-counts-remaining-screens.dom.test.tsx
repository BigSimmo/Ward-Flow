// The last screens to read the shared bed counts, ages and asks (N-17, N-36, R2-4-6, REG-42, REG-117,
// REG-282). Synthetic seed data only.
import "@testing-library/jest-dom/vitest";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  usePathname: () => "/bedchart/hub",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn(), back: vi.fn(), prefetch: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

import { ToastProvider } from "@/components/wf";
import { bedMeetingSheet } from "@/components/ward-management/capacity/bed-meeting-derivations";
import type { CapacityModel } from "@/components/ward-management/capacity/capacity-model";
import { BedMeetingSheetDialog } from "@/components/ward-management/capacity/capacity-meeting-sheet-dialog";
import { OtherSitesCounts } from "@/components/ward-management/capacity/capacity-other-sites";
import { bedMapWards, groupBedMapWardsByService } from "@/components/ward-management/capacity/bed-map";
import { forgetDowntimePack, noteDowntimeSync } from "@/components/ward-management/reports/downtime-pack";
import { NextCapacityGlance } from "@/components/ward-management/shell-next/next-capacity-glance";
import { StatisticsWardScreen } from "@/components/ward-management/statistics/statistics-ward-screen";
import { QUICK_BAR } from "@/components/ward-management/quick-bar/ward-quick-bar-spec";
import { StatisticsScreen } from "@/components/ward-management/statistics/statistics-screen";
import { freshBedCounts } from "@/components/ward-management/ward-bed-count-words";
import { DEFAULT_DUE_SOON_THRESHOLDS, formatInstant } from "@/components/ward-management/ward-clock";
import { readyBedsFor } from "@/components/ward-management/ward-eligibility";
import { WardFlowOverride, WardFlowProvider, useWardFlow } from "@/components/ward-management/ward-flow-provider";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import type { Movement } from "@/components/ward-management/ward-model";
import { wardBedsInUse } from "@/components/ward-management/ward-occupancy";
import { resolveSubjectPatient } from "@/components/ward-management/ward-patient-resolver";
import { sharedReadyLookup } from "@/components/ward-management/ward-shared-ready";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import { WardReferralDetailDrawer } from "@/components/ward-management/ward/ward-referral-detail";
import { WardIndex } from "@/components/ward-management/wards/ward-index";

import { installMatchMediaStub } from "./setup/jsdom.setup";

const seed = seedWardFlowState();
const show = (node: ReactNode) =>
  render(
    <ToastProvider>
      <WardFlowProvider initialNow={NOW_ANCHOR}>{node}</WardFlowProvider>
    </ToastProvider>,
  );

afterEach(() => {
  cleanup();
  forgetDowntimePack();
  installMatchMediaStub(false);
});

/** The seed with one empty bed named, on a ward whose Ready then falls by one. */
function promised() {
  const template = seed.movements.find((row) => !row.closure && row.stage === "destination_review")!;
  const before = sharedReadyLookup(seed);
  for (const unit of seed.units) {
    if (before(unit) !== 1) continue;
    for (let bed = 1; bed <= unit.beds; bed += 1) {
      const held: Movement = {
        ...template,
        id: "WF-990",
        referralId: undefined,
        stage: "accepted_awaiting_bed",
        acceptedUnitId: unit.id,
        heldBedNumber: bed,
      };
      const movements = [...seed.movements, held];
      if (sharedReadyLookup({ ...seed, movements })(unit) === 0) return { unit, movements };
    }
  }
  throw new Error("no bed to name");
}

describe("Find > Wards", () => {
  it("counts confirmed beds in the signed time, as Capacity does (REG-42)", () => {
    show(<WardIndex />);
    const counts = freshBedCounts(seed.units, NOW_ANCHOR);
    expect(screen.getByTestId("ward-index-confirmed")).toHaveTextContent(
      `${counts.confirmed} of ${counts.total} confirmed in the last hour`,
    );
  });

  it("asks a ward once, then says when it was asked (REG-117)", () => {
    show(<WardIndex />);
    const before = screen.getAllByTestId("ward-index-check-ask").length;
    expect(screen.queryByTestId("ward-index-check-asked")).toBeNull();
    act(() => {
      fireEvent.click(screen.getAllByTestId("ward-index-check-ask")[0]!);
    });
    expect(screen.queryAllByTestId("ward-index-check-ask")).toHaveLength(before - 1);
    expect(screen.getByTestId("ward-index-check-asked")).toHaveTextContent(`Asked ${formatInstant(NOW_ANCHOR)}`);
  });
});

describe("Capacity at a glance on a phone", () => {
  it("counts to confirm as Home does: past the signed time (REG-42)", () => {
    installMatchMediaStub(true);
    show(<NextCapacityGlance open onClose={() => {}} returnFocusRef={{ current: null }} />);
    const { outOfDate } = freshBedCounts(seed.units, NOW_ANCHOR);
    expect(screen.getByText("to confirm").nextElementSibling).toHaveTextContent(String(outOfDate.length));
    if (outOfDate[0]) expect(screen.getByRole("region", { name: "Ward to ring" })).toHaveTextContent(outOfDate[0].name);
  });
});

describe("Capacity's other sites (N-17)", () => {
  it("leaves a bed only named for someone out of In use", () => {
    const { unit, movements } = promised();
    const wards = bedMapWards([unit], seed.bedReleases, seed.admissions, seed.leaveBeds, [...movements]);
    // The case is real: the boxes count the named bed, the one In use figure does not.
    const inUse = wardBedsInUse(unit, seed.admissions, seed.bedReleases);
    expect(wards[0]!.occupied + wards[0]!.pulled).toBeGreaterThan(inUse);
    const model = { otherSiteGroups: groupBedMapWardsByService(wards) } as unknown as CapacityModel;
    show(<OtherSitesCounts model={model} />);
    const percent = `${Math.round((inUse / unit.beds) * 100)}%`;
    fireEvent.click(screen.getByRole("button", { name: new RegExp(`${percent} in use`, "u") }));
    expect(within(screen.getByRole("table")).getAllByRole("cell").at(-1)).toHaveTextContent(percent);
  });
});

describe("The bed meeting sheet in an outage (N-36)", () => {
  it("says when the figures were last received, not the time on the clock", () => {
    const sheet = bedMeetingSheet({
      ...seed,
      now: NOW_ANCHOR,
      thresholds: DEFAULT_DUE_SOON_THRESHOLDS,
      service: null,
      nameOf: (movement) => `Person ${movement.id}`,
    });
    function Sheet() {
      const { worldGeneration } = useWardFlow();
      noteDowntimeSync(NOW_ANCHOR - 45, worldGeneration);
      return <BedMeetingSheetDialog open onClose={() => {}} sheet={sheet} now={NOW_ANCHOR} />;
    }
    show(<Sheet />);
    const dialog = screen.getByRole("dialog");
    expect(dialog).toHaveTextContent(`As at ${formatInstant(NOW_ANCHOR - 45)}`);
    expect(dialog).not.toHaveTextContent(`As at ${formatInstant(NOW_ANCHOR)}`);
  });
});

describe("The full referral's ward checks (R2-4-6)", () => {
  it("says no free bed when the ward's only bed is promised", () => {
    const { unit, movements } = promised();
    const movement = seed.movements.find((row) => !row.closure && row.stage === "destination_review")!;
    expect(readyBedsFor(unit)).toBeGreaterThan(0);
    function Detail() {
      const flow = useWardFlow();
      return (
        <WardFlowOverride value={{ ...flow, movements }}>
          <WardReferralDetailDrawer
            movement={movement}
            unit={unit}
            now={NOW_ANCHOR}
            identity={resolveSubjectPatient(movement, seed)}
            onClose={() => {}}
            blocked={undefined}
            onDecline={() => {}}
            onAccept={() => {}}
          />
        </WardFlowOverride>
      );
    }
    show(<Detail />);
    expect(screen.getByTestId(`ward-referral-detail-${movement.id}`)).toHaveTextContent(
      "No free bed now. You can still accept in principle.",
    );
  });
});

describe("Statistics on a phone (REG-282)", () => {
  it("says how old the ready count is", () => {
    installMatchMediaStub(true);
    show(<StatisticsScreen />);
    expect(screen.getByRole("group", { name: "Network at a glance" })).toHaveTextContent(
      /beds? ready\s*Oldest count: confirmed .+ ago/u,
    );
  });
});

describe("One ward's Statistics page (N-14)", () => {
  it("counts no bed being made ready while the ward is closed to admissions", () => {
    const id = seed.bedReleases.find((release) => release.state === "discharged" && release.preparing)!.unitId;
    const unit = seed.units.find((row) => row.id === id)!;
    const pending = (isClosed: boolean) => {
      show(<StatisticsWardScreen unitId={id} units={[{ ...unit, isClosed }]} admissions={seed.admissions} />);
      const text = screen.getByTestId("ward-stat-capacity-pending-preparation").textContent;
      cleanup();
      return Number(text);
    };
    expect(pending(false)).toBeGreaterThan(0);
    expect(pending(true)).toBe(0);
  });
});

describe("Due back's short line (REG-109)", () => {
  it("says the count holds overdue returns as well as today's", () => {
    const lines = Object.values(QUICK_BAR)
      .flat()
      .flatMap((control) => (control.kind === "tool" && control.tool === "leave-due" ? [control.detail] : []));
    expect(lines.length).toBeGreaterThan(0);
    for (const line of lines) expect(line).toBe("Due or overdue");
  });
});
