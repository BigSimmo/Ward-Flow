import { render, screen, within } from "@testing-library/react";
import type { ComponentProps } from "react";
import { describe, expect, it, vi } from "vitest";
import { WardDecisionsCockpit } from "@/components/ward-management/ward/ward-decisions-cockpit";
import { WardHomeTab } from "@/components/ward-management/ward/ward-home-tab";
import { WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { NOW_ANCHOR, unitById } from "@/components/ward-management/ward-sites";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import type { Admission } from "@/components/ward-management/ward-admissions";
import type { LeaveBed } from "@/components/ward-management/ward-model";
const unit = unitById("rph-adult-secure")!;
const props: ComponentProps<typeof WardHomeTab> = {
  unit,
  units: [unit],
  capacity: { available: 2, occupied: 18 },
  accepted: [],
  incoming: [],
  withdrawn: [],
  overridesHere: [],
  now: NOW_ANCHOR,
  // WH2 (3 Nov 2026): To do lives in the This shift sheet, open here.
  shiftSheetOpen: true,
  presentation: "overview",
  activeAnswerIndex: 0,
  setAnswerIndex: vi.fn(),
  visibleIncoming: [],
  declineOpenFor: null,
  toggleDecline: vi.fn(),
  declineReason: undefined,
  setDeclineReason: vi.fn(),
  submitDecline: vi.fn(),
  priorRejectionCountRef: { current: 0 },
  rejections: [],
  dispatch: vi.fn(),
  setCheckToken: vi.fn(),
  recentAnswers: [],
  breakdown: { confirmedToday: 0, expectedToday: 0, onLeave: 0 },
  pendingBedReleasesCount: 0,
  unitLeaveBedsCount: 0,
  resolvePatientIdentity: vi.fn(),
  lastActionRejection: null,
  overrideReasonForm: vi.fn(),
  liveFormAlerts: [],
};
describe("ward decision demonstration boundaries", () => {
  it("does not expose fictional clinical actions on the default operational surface", () => {
    const { container } = render(<WardDecisionsCockpit unit={unit} />);
    // D-72: a bare cockpit has nothing it can do, so it renders nothing at all.
    expect(container).toBeEmptyDOMElement();
    expect(screen.queryByText(/Not wired in this prototype/)).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Declare AWOL/ })).not.toBeInTheDocument();
    expect(screen.queryByText(/Aaron K\./)).not.toBeInTheDocument();
  });
  it("does not show the illustrative banner or fictional clinical actions", () => {
    render(<WardDecisionsCockpit unit={unit} demonstration />);
    expect(screen.queryByRole("note")).not.toBeInTheDocument();
    expect(screen.queryByText(/Demonstration only/)).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Declare AWOL/ })).not.toBeInTheDocument();
    expect(screen.queryByText(/Aaron K\./)).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^Staffing, 7:00 am to 9:30 am,/u })).toBeInTheDocument();
    expect(screen.queryByText("Not wired in this prototype.")).not.toBeInTheDocument();
  });
  it("does not invent a named patient or form deadline when the ward has no supplied alerts", () => {
    const view = render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <WardHomeTab {...props} />
      </WardFlowProvider>,
    );
    expect(view.container.textContent).not.toMatch(/Gianna Marrowvale|54 min left|11:42 AWST/);
  });
  it("renders the supplied ward alerts rather than a fixed example", () => {
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <WardHomeTab
          {...props}
          liveFormAlerts={[
            {
              key: "recorded-form",
              title: "Recorded review",
              countdown: "20 min",
              text: "Review time entered by clinician",
              tone: "warning",
            },
          ]}
        />
      </WardFlowProvider>,
    );
    expect(screen.getByText("Recorded review")).toBeVisible();
    expect(screen.getByText("20 min")).toBeVisible();
    expect(screen.getByText("Review time entered by clinician")).toBeVisible();
  });
  it("lists the unsaved reminders in their own group without counting them as to do", () => {
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <WardHomeTab {...props} />
      </WardFlowProvider>,
    );
    const later = screen.getByRole("region", { name: "Later today" });
    expect(within(later).getByRole("heading", { name: "Reminders, not saved" })).toBeInTheDocument();
    expect(within(later).getAllByRole("checkbox")).toHaveLength(3);
    // The column's count leaves the three reminder ticks out.
    const items = later.querySelectorAll("li").length - 3;
    expect(later.querySelector("h3 + span")).toHaveTextContent(new RegExp(`^${items}$`, "u"));
    const actNow = screen.getByRole("region", { name: "Act now" }).querySelectorAll("li").length;
    expect(screen.getByRole("radio", { name: /^To do/u })).toHaveTextContent(`To do${actNow + items}`);
  });
  it("puts this ward's absences on an order in Act now", () => {
    const absence = {
      leaveBed: { id: "LB-test", admissionId: "ADM-test", absentWithoutLeave: { since: NOW_ANCHOR - 30 } },
      admission: { id: "ADM-test" },
    } as unknown as { leaveBed: LeaveBed & { absentWithoutLeave: { since: number } }; admission: Admission };
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <WardHomeTab {...props} absencesOnOrder={[absence as never]} />
      </WardFlowProvider>,
    );
    expect(screen.getAllByText("Absent without leave on an order").length).toBeGreaterThan(0);
  });
  it("shows a lapsed bed hold ahead of a late ETA on the arrival row", () => {
    const base = seedWardFlowState().movements[0]!;
    const movement = {
      ...base,
      id: "WF-late-lapsed",
      stage: "pulled" as const,
      pullExpiresAt: NOW_ANCHOR - 20,
      arrivalDetails: { ...base.arrivalDetails, estimatedArrivalAt: NOW_ANCHOR - 10 },
    } as typeof base;
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <WardHomeTab
          {...props}
          accepted={[movement]}
          flowTab="admissions"
          resolvePatientIdentity={() => ({
            displayName: "Synthetic Person",
            formalName: "Synthetic Person",
            umrn: "UM000000",
            initials: "SP",
          })}
        />
      </WardFlowProvider>,
    );
    // Wave 4 (D-191): the arrival row reads "origin · stage · bed" on one line.
    expect(screen.getAllByText(/(^|· )Pull expired /u).length).toBeGreaterThan(0);
    expect(screen.queryByText(/^Late$/u)).not.toBeInTheDocument();
  });
  it("shows stopped held beds in Act now without mixing closed movements into accepted", () => {
    const base = seedWardFlowState().movements[0]!;
    const stopped = {
      ...base,
      id: "WF-stopped-hold",
      stage: "closed" as const,
      closedReason: "transport_stopped" as const,
      pulledUnitId: unit.id,
      pulledBedReleasedAt: undefined,
    } as unknown as typeof base;
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <WardHomeTab
          {...props}
          heldAfterStop={[stopped]}
          resolvePatientIdentity={() => ({
            displayName: "Synthetic Person",
            formalName: "Synthetic Person",
            umrn: "UM000000",
            initials: "SP",
          })}
        />
      </WardFlowProvider>,
    );
    expect(screen.getAllByText("Stopped transport, bed still pulled").length).toBeGreaterThan(0);
  });
});
