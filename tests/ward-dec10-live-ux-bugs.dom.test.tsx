import "@testing-library/jest-dom/vitest";
import { act, cleanup, render, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

const testState = vi.hoisted(() => ({ phone: false }));

vi.mock("next/navigation", () => ({
  usePathname: () => "/bedchart/triage/new",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn(), back: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock("next/link", () => ({
  default: ({ children, href, ...rest }: { children: ReactNode; href: string }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

vi.mock("@/components/wf", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/components/wf")>()),
  useIsPhone: () => testState.phone,
}));

import { DowntimePackScreen } from "@/components/ward-management/reports/downtime-pack-screen";
import { ExecutivePreviewExit } from "@/components/ward-management/shell/executive-preview-exit";
import { WardAccessScope } from "@/components/ward-management/shell/ward-access";
import { resetWardAccessStoreForTests, startAccessPreview } from "@/components/ward-management/shell/ward-access-store";
import { setWardFeatureFlagOnDevice } from "@/components/ward-management/shell/ward-feature-flag-store";
import { StatisticsEdScreen } from "@/components/ward-management/statistics/statistics-ed-screen";
import {
  ExecutiveStatisticsLivePreviewProvider,
  useExecutiveStatistics,
  useExecutiveStatisticsControl,
} from "@/components/ward-management/statistics/executive-statistics-context";
import type { ExecutiveReportingFoundation } from "@/components/ward-management/statistics/executive-statistics-contract";
import { projectExecutiveReportingFoundation } from "@/components/ward-management/statistics/executive-statistics-projector";
import { TriageScreen } from "@/components/ward-management/triage/triage-risk-form";
import { wardPlaceLookup } from "@/components/ward-management/ward-access-places";
import { WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import type { Movement } from "@/components/ward-management/ward-model";
import { GENERAL_OBSERVATION } from "@/components/ward-management/ward-observation";
import { allEmergencyDepartments, NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import { ToastProvider } from "@/components/wf";

afterEach(() => {
  cleanup();
  testState.phone = false;
  act(() => setWardFeatureFlagOnDevice("role-access", null));
  resetWardAccessStoreForTests();
});

function sampleMovement(overrides: Partial<Movement> & Pick<Movement, "id" | "originEdId">): Movement {
  return {
    openedAt: NOW_ANCHOR - 600,
    flaggedUrgent: false,
    urgency: 2,
    cohort: "Adult",
    security: "Open",
    sex: "Female",
    observation: GENERAL_OBSERVATION,
    highAcuity: false,
    legalStatus: "Voluntary",
    statusChanges: [],
    urgencyChanges: [],
    overrides: [],
    stage: "placement_requested",
    owner: "Test owner",
    referredUnitIds: [],
    declines: [],
    blocker: "No blocker",
    withdrawnReferrals: [],
    unwinds: [],
    stageChanges: [],
    ...overrides,
  };
}

describe("Dec 10 live UX polish regressions (synthetic data)", () => {
  it("COPY-03: renders ED 24h countdown badge inside a wrap-safe cell with nowrap class", () => {
    const ed = allEmergencyDepartments()[0]!;
    const upcoming = sampleMovement({
      id: "WF-next-24",
      originEdId: ed.id,
      openedAt: NOW_ANCHOR - 694,
    });
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <StatisticsEdScreen edId={ed.id} movements={[upcoming]} />
      </WardFlowProvider>,
    );

    const countdown = screen.getByTestId(`ward-stat-ed-next-${upcoming.id}`);
    expect(countdown).toHaveTextContent(/^24 h in /);
    expect(countdown.className).toContain("nextCountdown");
    const cell = countdown.closest<HTMLElement>('[class*="wardStatusCell"]');
    expect(cell).not.toBeNull();
    expect(within(cell!).getByText("No ward yet").className).toContain("wardStatusLead");
  });

  it("COPY-04: spells out SJGS, SJGM and WACHS on Downtime Pack", () => {
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <WardAccessScope>
          <DowntimePackScreen />
        </WardAccessScope>
      </WardFlowProvider>,
    );

    const abbrs = screen.getAllByTestId("ward-code-peek");
    const titles = abbrs.map((node) => node.getAttribute("title"));
    expect(titles.some((title) => title?.includes("Midland"))).toBe(true);
    expect(titles.some((title) => title?.includes("Subiaco"))).toBe(true);
    expect(titles.some((title) => title === "WA Country Health Service")).toBe(true);
  });

  it("COPY-04: spells out WACHS in phone Downtime Pack group headers", () => {
    testState.phone = true;
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <WardAccessScope>
          <DowntimePackScreen />
        </WardAccessScope>
      </WardFlowProvider>,
    );

    const region = screen.getByRole("region", { name: "WA Country Health Service" });
    expect(screen.queryByRole("region", { name: "WACHS" })).not.toBeInTheDocument();
    expect(within(region).getByTestId("ward-code-peek")).toHaveAttribute("title", "WA Country Health Service");
    expect(
      within(region).getByRole("button", { name: /^Great Southern Acute Psychiatric Unit\b/ }),
    ).toBeInTheDocument();
  });

  it("DESK-06: does not duplicate 'left before signing' in phone Hero eyebrow when phone bar is shown", () => {
    testState.phone = true;
    const originalScrollTo = HTMLElement.prototype.scrollTo;
    HTMLElement.prototype.scrollTo = vi.fn();
    try {
      const patientId = seedWardFlowState().patients[0]!.id;
      render(
        <WardFlowProvider initialNow={NOW_ANCHOR}>
          <ToastProvider>
            <TriageScreen patientId={patientId} />
          </ToastProvider>
        </WardFlowProvider>,
      );

      const bar = screen.getByTestId("triage-phone-bar");
      expect(bar).toHaveTextContent(/left before signing/i);
      const page = screen.getByTestId("triage-risk-page");
      const main = within(page).getByRole("main");
      expect(within(main).getByText("Triage and risk · Synthetic · Not signed")).toBeInTheDocument();
      expect(within(main).queryByText(/left before signing/i)).not.toBeInTheDocument();
    } finally {
      HTMLElement.prototype.scrollTo = originalScrollTo;
    }
  });

  it("CHAL-01: coordinator executive preview exposes Back to coordinator and resolves projection immediately", () => {
    function PreviewProbe() {
      const report = useExecutiveStatistics();
      const control = useExecutiveStatisticsControl();
      return (
        <div>
          <span data-testid="exec-ready">{control.ready ? "ready" : control.loading ? "loading" : "unavailable"}</span>
          <span data-testid="exec-total-beds">{report?.network.beds.total ?? "none"}</span>
        </div>
      );
    }

    act(() => {
      setWardFeatureFlagOnDevice("role-access", true);
      startAccessPreview({ role: "executive", scope: { kind: "statewide" } });
    });

    const seed = seedWardFlowState();
    const report: ExecutiveReportingFoundation = projectExecutiveReportingFoundation(
      seed,
      { role: "executive", scope: { kind: "statewide" } },
      {
        now: NOW_ANCHOR,
        dayZero: "2026-10-26T16:00:00.000Z",
        startedAt: "2026-10-27T02:42:00.000Z",
        places: wardPlaceLookup(seed.units),
      },
    );
    const identity = {};

    render(
      <ExecutiveStatisticsLivePreviewProvider
        enabled
        identity={identity}
        projection={{ identity, data: report }}
        loading={false}
      >
        <ExecutivePreviewExit />
        <PreviewProbe />
      </ExecutiveStatisticsLivePreviewProvider>,
    );

    expect(screen.getByRole("button", { name: "Back to coordinator" })).toBeVisible();
    expect(screen.getByTestId("exec-ready")).toHaveTextContent("ready");
    expect(screen.getByTestId("exec-total-beds")).not.toHaveTextContent("none");
  });
});
