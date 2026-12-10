import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import "@testing-library/jest-dom/vitest";

const route = { pathname: "/bedchart/hub" };
vi.mock("next/link", () => ({
  default: ({ children, href, ...rest }: { children: ReactNode; href: string }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));
vi.mock("next/navigation", () => ({
  usePathname: () => route.pathname,
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn(), back: vi.fn(), prefetch: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

import { EventTable } from "@/components/ward-management/governance-event-detail";
import { HomePlacementDrawer } from "@/components/ward-management/coordinator/home-placement-drawer";
import { acceptedReferralsAwaitingPull } from "@/components/ward-management/referrals/accepted-ward-referral";
import { useReportFindTab } from "@/components/ward-management/hub/find-active-tab";
import { WeeklyReportScreen } from "@/components/ward-management/reports/weekly-report-screen";
import { NextBar as WardBar } from "@/components/ward-management/shell-next/next-bar";
import { CompactBedMap } from "@/components/ward-management/statistics/statistics-ward-compact-bed-map";
import type { AuditEvent } from "@/components/ward-management/ward-audit";
import { perthMidnight } from "@/components/ward-management/ward-clock";
import { WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import type { Referral } from "@/components/ward-management/ward-model";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import { ToastProvider } from "@/components/wf";

afterEach(() => {
  cleanup();
  route.pathname = "/bedchart/hub";
});

function FindTabBarHost({ tab }: { tab: string }) {
  useReportFindTab(tab);
  return <WardBar primaryAction={{ kind: "none" }} />;
}

describe("Section A polish fixes", () => {
  it("renders Break Glass rows with warning (amber) glyph instead of green success tick", () => {
    const breakGlassEvent: AuditEvent = {
      id: "bg-review-1",
      sequence: 1,
      generation: 1,
      at: NOW_ANCHOR - 10,
      actor: { role: "coordinator", actingUnitId: null, attribution: "declared-prototype-role" },
      subject: { kind: "unresolved" },
      outcome: "accepted",
      reasonCode: "none",
      origin: "break-glass-opening",
      category: "record-access",
      action: "BREAK_GLASS",
      details: {
        record: null,
        reason: "bed-search",
        until: NOW_ANCHOR + 50,
        desk: "coordinator",
        place: "Statewide",
        deskCount: 1,
      },
    };
    render(
      <EventTable
        label="Captured events"
        rows={[breakGlassEvent]}
        selected={null}
        now={NOW_ANCHOR}
        patientOf={() => ({
          displayName: "Not recorded",
          formalName: "Not recorded",
          umrn: "UMRN not recorded",
          initials: "",
        })}
        reviewState={() => "unreviewed"}
        onChoose={() => undefined}
        onKey={() => undefined}
        empty={<p>Empty</p>}
      />,
    );
    const row = screen.getByRole("button", { name: /Opened 60 min/i });
    const glyphs = Array.from(row.querySelectorAll("[data-wf-glyph]")).map((el) => el.getAttribute("data-wf-glyph"));
    expect(glyphs).toContain("warning");
    expect(glyphs).not.toContain("success");
  });

  it("includes Discharge blocked with its count in the CompactBedMap legend", () => {
    const { container } = render(
      <CompactBedMap
        wardName="Test Ward"
        map={{
          cells: [
            { kind: "occupied", admissionId: "AD-1", stayDays: 4, longStay: false, blocked: true },
            { kind: "ready", admissionId: null, stayDays: null, longStay: false, blocked: false },
          ],
          counts: { occupied: 1, leave: 0, pulled: 0, ready: 1, prep: 0, closed: 0 },
          unplacedRecords: 0,
        }}
      />,
    );
    const legend = container.querySelector("ul[aria-hidden='true']");
    expect(legend).not.toBeNull();
    expect(legend).toHaveTextContent(/Discharge blocked\s*1/);
  });

  it.each(["people", "teams", "suburbs"])(
    "keeps global Search BedChart visible on /bedchart/hub when Find tab '%s' is active",
    (tab) => {
      route.pathname = "/bedchart/hub";
      render(
        <WardFlowProvider initialNow={NOW_ANCHOR}>
          <FindTabBarHost tab={tab} />
        </WardFlowProvider>,
      );
      expect(screen.getByTestId("ward-global-search")).toBeInTheDocument();
    },
  );

  it("shows Accepted status and working Pull the bed action when opening an accepted referral without a movement", () => {
    const seeded = seedWardFlowState();
    const seededAccepted = acceptedReferralsAwaitingPull(seeded.referrals, seeded.units, seeded.movements).find(
      (entry) => entry.startsJourney,
    );
    const targetUnit =
      (seededAccepted ? seeded.units.find((unit) => unit.id === seededAccepted.unitId) : undefined) ??
      seeded.units.find((unit) => unit.id === "fsh-adult-secure") ??
      seeded.units[0]!;
    const baseReferral = seeded.referrals[0]!;
    const fallbackReferral: Referral = {
      ...baseReferral,
      id: "RF-ACCEPTED-TEST",
      source: "ed_medical",
      originSiteCode: "fsh",
      destinations: [
        {
          destination: {
            kind: "psychiatric_ward",
            unitId: targetUnit.id,
            sex: "Male",
            secureBedNeeded: true,
            involuntaryBedNeeded: false,
            highAcuityNursingNeeded: false,
          },
          referredAt: NOW_ANCHOR - 120,
          state: "accepted",
          decidedAt: NOW_ANCHOR - 30,
        },
      ],
    };
    const acceptedReferral: Referral = seededAccepted?.referral ?? fallbackReferral;
    const onPullAccepted = vi.fn();
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <ToastProvider>
          <HomePlacementDrawer
            subject={{ kind: "referral", referral: acceptedReferral }}
            now={NOW_ANCHOR}
            onClose={() => undefined}
            selectedUnitId={undefined}
            onSelectUnit={() => undefined}
            onRefer={() => undefined}
            onPullAccepted={onPullAccepted}
          />
        </ToastProvider>
      </WardFlowProvider>,
    );
    const drawerRegion = screen.getByTestId("home-placement-drawer");
    expect(drawerRegion).toHaveTextContent("Placement");
    expect(drawerRegion).not.toHaveTextContent("Decide referral");
    const panel = screen.getByTestId(`ward-referral-placement-${acceptedReferral.id}`);
    expect(panel).toHaveTextContent(`Accepted at ${targetUnit.name}`);
    expect(panel).not.toHaveTextContent("Awaiting a decision");
    expect(screen.queryByTestId("ward-referral-match-decline-open")).not.toBeInTheDocument();
    expect(screen.queryByTestId("ward-referral-placement-decide")).not.toBeInTheDocument();
    const pullBtn = screen.getByTestId("ward-referral-placement-pull");
    expect(pullBtn).toHaveTextContent("Pull the bed");
    fireEvent.click(pullBtn);
    expect(onPullAccepted).toHaveBeenCalledTimes(1);
    expect(onPullAccepted.mock.calls[0]?.[0]?.unitId).toBe(targetUnit.id);
  });

  it("renders Pilot measures in sequential 1, 2, 3, 4 order on Weekly reports", () => {
    route.pathname = "/bedchart/statistics/weekly";
    render(
      <ToastProvider>
        <WardFlowProvider initialNow={NOW_ANCHOR} initialDayZero={perthMidnight(2026, 9, 23).getTime()}>
          <WeeklyReportScreen />
        </WardFlowProvider>
      </ToastProvider>,
    );
    const strip = screen.getByTestId("ward-pilot-measures");
    const titles = within(strip)
      .getAllByRole("heading", { level: 3 })
      .map((heading) => heading.textContent?.trim() ?? "");
    expect(titles[0]).toMatch(/^1Referral to arrival/);
    expect(titles[1]).toMatch(/^2Calls per placed referral/);
    expect(titles[2]).toMatch(/^3Bed figures on time/);
    expect(titles[3]).toMatch(/^4Wrong-patient and lost changes/);
  });
});
