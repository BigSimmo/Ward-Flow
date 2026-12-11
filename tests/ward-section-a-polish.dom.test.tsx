import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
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
import { WardFlowProvider, useWardFlowSelect } from "@/components/ward-management/ward-flow-provider";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { homeReferralPlacement } from "@/components/ward-management/coordinator/home-referral-placement-state";
import type { Movement, Referral } from "@/components/ward-management/ward-model";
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

function TestPlacement({ referral, onPullAccepted }: { referral: Referral; onPullAccepted?: () => void }) {
  return (
    <HomePlacementDrawer
      subject={{ kind: "referral", referral }}
      now={NOW_ANCHOR}
      onClose={() => undefined}
      selectedUnitId={undefined}
      onSelectUnit={() => undefined}
      onRefer={() => undefined}
      onPullAccepted={onPullAccepted}
    />
  );
}

function LiveTestPlacement({ referralId }: { referralId: string }) {
  const { referrals } = useWardFlowSelect("referrals");
  const referral = referrals.find((entry) => entry.id === referralId);
  return referral ? <TestPlacement referral={referral} onPullAccepted={() => undefined} /> : null;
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

  it("keeps the same Home drawer, offers Undo and restores focus when a queued ward referral is accepted", async () => {
    route.pathname = "/bedchart";
    const referralId = "RF-005"; // A synthetic ward request that can accept and start an ED journey.
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <ToastProvider>
          <LiveTestPlacement referralId={referralId} />
        </ToastProvider>
      </WardFlowProvider>,
    );
    const status = screen.getByTestId("ward-referral-placement-status");
    expect(status).toHaveTextContent("Awaiting a decision");
    fireEvent.click(await screen.findByTestId("ward-referral-match-phone-cand-rph-older-adult"));
    const accept = screen.getByTestId("ward-referral-match-phone-accept");
    expect(accept).toHaveTextContent(/^Accept at/u);
    accept.focus();
    fireEvent.click(accept);
    await waitFor(() => expect(status).toHaveTextContent("Accepted at"));
    expect(screen.getByTestId("ward-referral-placement-status")).toBe(status);
    expect(status).toHaveFocus();
    expect(screen.getByTestId("ward-referral-placement-pull")).toHaveTextContent("Pull the bed");
    fireEvent.click(await screen.findByRole("button", { name: "Undo" }));
    await waitFor(() => expect(status).toHaveTextContent("Awaiting a decision"));
    expect(screen.queryByTestId("ward-referral-placement-pull")).not.toBeInTheDocument();
  });

  it("keeps accepted/held and linked transfers separate from pending decisions", () => {
    const seeded = seedWardFlowState();
    const [entry] = acceptedReferralsAwaitingPull(seeded.referrals, seeded.units, seeded.movements);
    expect(entry).toBeDefined();
    const referral: Referral = {
      ...entry!.referral,
      destinations: entry!.referral.destinations.map((arm) =>
        arm.state === "accepted" && arm.destination.kind === "psychiatric_ward" ? { ...arm, heldBedNumber: 1 } : arm,
      ),
    };
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <ToastProvider>
          <TestPlacement referral={referral} />
        </ToastProvider>
      </WardFlowProvider>,
    );
    const status = screen.getByTestId("ward-referral-placement-status");
    expect(status).toHaveTextContent(`Accepted at ${entry!.unitName}`);
    expect(screen.getByText(/A bed is already held/u)).toBeInTheDocument();
    expect(screen.getByTestId("ward-referral-placement-pull")).toHaveAttribute(
      "href",
      expect.stringContaining("?tab=board"),
    );
    expect(screen.queryByTestId("ward-referral-placement-decide")).not.toBeInTheDocument();
    const transfer: Movement = {
      ...seeded.movements[0]!,
      referralId: referral.id,
      closure: undefined,
      stage: "pulled",
    };
    expect(homeReferralPlacement(referral, seeded.units, [transfer])).toMatchObject({
      kind: "transfer",
      movementId: transfer.id,
    });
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
