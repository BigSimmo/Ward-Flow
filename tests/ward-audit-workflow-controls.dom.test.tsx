import { createRef, type ReactNode } from "react";
import { fireEvent, render, screen, within, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
vi.mock("next/navigation", () => ({
  usePathname: () => "/bedchart/referrals/new",
  useSearchParams: () => new URLSearchParams(window.location.search),
}));
vi.mock("next/link", () => ({
  default: ({ children, href, ...rest }: { children: ReactNode; href: string }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));
import { ReferralMatchView } from "@/components/ward-management/referrals/referral-match";
import { WardReferralDrawer } from "@/components/ward-management/referrals/ward-referral-drawer";
import type { Referral } from "@/components/ward-management/ward-model";
import { FIXTURE_HISTORY } from "./helpers/ward-referral-history";
import { getBedStep, queryBedStep } from "./helpers/ward-bed-steps";
import { DischargeBoard } from "@/components/ward-management/discharges/discharge-board";
import { WardBoard } from "@/components/ward-management/board/ward-board";
import { WardBedDossierDrawer } from "@/components/ward-management/ward/ward-bed-dossier-drawer";
import { WardFlowProvider, useWardFlow } from "@/components/ward-management/ward-flow-provider";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import { MINUTES_PER_DAY } from "@/components/ward-management/ward-clock";
import { LEAVING_DESTINATIONS } from "@/components/ward-management/ward-admissions";
import { patientHref } from "@/components/ward-management/shell/ward-facade";

function wrap(child: ReactNode) {
  return render(<WardFlowProvider initialNow={NOW_ANCHOR}>{child}</WardFlowProvider>);
}
// Drawer review (6 Nov 2026): the resting panel and its Blocked shortcuts went with the inline detail
// card (it was hidden on screen until a row opened). A held-up row's own button opens the drawer.
function heldUpRowButton() {
  const group = screen.queryByTestId("ward-discharge-group-blocked");
  const row = group?.closest("tbody")?.querySelector<HTMLTableRowElement>("tr[data-release-id]");
  return row ? (within(row).queryAllByRole("button")[0] ?? null) : null;
}

describe("discharge actions stay usable and accessible across filters", () => {
  it("opens a visible blocked release and restores connected focus after close", async () => {
    wrap(<DischargeBoard />);
    const button = heldUpRowButton();
    expect(button).not.toBeNull();
    fireEvent.click(button!);
    expect(screen.getByRole("button", { name: "Close" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    await waitFor(() => expect(document.activeElement).toBe(button));
    expect(document.activeElement!.isConnected).toBe(true);
  });
  it("does not offer release rows in the recorded view", () => {
    wrap(<DischargeBoard />);
    expect(heldUpRowButton()).not.toBeNull();
    // DC2 (Josh, 3 Nov 2026): the in-list Status chips are gone (the hero counts highlight and never
    // hide), so the record view is now the only view without release rows.
    expect(screen.queryByRole("group", { name: "Status" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("tab", { name: /^Recorded/ }));
    expect(heldUpRowButton()).toBeNull();
  });
  it("offers every blocker on Now and announces pipeline counts", () => {
    wrap(<DischargeBoard />);
    const labels = [
      "Any",
      "Accommodation",
      "Transport",
      "Coordination",
      "Clean / prep",
      "Pharmacy",
      "Placement",
      "Family / carer",
      "Funding / plan",
      // Added 9 Oct 2026 (Discharges direction A): the seed's "Awaiting receiving-service
      // acceptance" blockers matched no category, so no filter or barrier bar could reach them.
      "Receiving service",
    ];
    // L26 (Josh, 3 Nov 2026): a kit menu of radio choices, not a browser drop-down.
    expect(screen.queryByRole("combobox", { name: "Held up by" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /^Held up by: Any/u }));
    const menu = screen.getByRole("menu", { name: "Held up by" });
    expect(
      within(menu)
        .getAllByRole("menuitemradio")
        .map((option) => option.textContent),
    ).toEqual(labels);
    fireEvent.click(within(menu).getByRole("menuitemradio", { name: "Pharmacy" }));
    expect(screen.getByRole("button", { name: /^Held up by: Pharmacy/u })).toBeInTheDocument();
    expect(screen.getByTestId("discharge-pipeline-announcement")).toHaveTextContent(/Discharges by bed: \d+ held up/);
    // DC4: Recorded lists people who have left, so it filters by where they went, not by hold-up.
    fireEvent.click(screen.getByRole("tab", { name: /^Recorded/ }));
    expect(screen.queryByRole("button", { name: /^Held up by: /u })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^Going to: /u })).toBeInTheDocument();
  });
});

describe("ready-bed dossier tells the truth", () => {
  it("offers actual referral review without inventing a patient or reservation", () => {
    const unit = seedWardFlowState().units[0];
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <WardBedDossierDrawer
          selectedBed={1}
          bedItem={{ bedNumber: 1, bedLabel: "Bed 01", status: "ready", statusText: "Ready" }}
          unit={unit}
          onClose={() => {}}
          drawerLeavingDestination={LEAVING_DESTINATIONS[0].id}
          setDrawerLeavingDestination={() => {}}
          onRecordLeft={() => {}}
          bedDrawerRef={createRef<HTMLElement>()}
          onKeyDown={() => {}}
        />
      </WardFlowProvider>,
    );
    // Audit two B4: a ready bed names who it is pulled for only when someone is; with nobody, the hero
    // shows no fixed "Nobody" or "None recorded" cell, so no patient or reservation is invented.
    expect(screen.queryByText("None recorded")).toBeNull();
    expect(screen.queryByText("Nobody")).toBeNull();
    expect(screen.getByRole("link", { name: /Review current referrals/ })).toHaveAttribute(
      "href",
      "/bedchart/referrals",
    );
    expect(document.body).not.toHaveTextContent("Medically cleared");
    expect(document.body).not.toHaveTextContent("Bed locked for transit");
    expect(screen.queryByRole("button", { name: /Allocate/ })).toBeNull();
  });
});

describe("bed dossier inbound bed", () => {
  it("offers no blocker or ED action on a bed with no admission yet", () => {
    const unit = seedWardFlowState().units[0];
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <WardBedDossierDrawer
          selectedBed={4}
          bedItem={{ bedNumber: 4, bedLabel: "Bed 04", status: "incoming", statusText: "Inbound" }}
          unit={unit}
          onClose={() => {}}
          drawerLeavingDestination={LEAVING_DESTINATIONS[0].id}
          setDrawerLeavingDestination={() => {}}
          onRecordLeft={() => {}}
          bedDrawerRef={createRef<HTMLElement>()}
          onKeyDown={() => {}}
        />
      </WardFlowProvider>,
    );
    expect(queryBedStep(/Record held-up reason/)).toBeNull();
    expect(queryBedStep(/Mark at an ED/)).toBeNull();
  });

  it("still offers the blocker and ED actions on a bed with an admission", () => {
    const unit = seedWardFlowState().units[0];
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <WardBedDossierDrawer
          selectedBed={5}
          bedItem={{
            bedNumber: 5,
            bedLabel: "Bed 05",
            status: "occupied",
            statusText: "Inpatient",
            admissionId: "synthetic-admission",
            patientAlias: "Synthetic person",
          }}
          unit={unit}
          onClose={() => {}}
          drawerLeavingDestination={LEAVING_DESTINATIONS[0].id}
          setDrawerLeavingDestination={() => {}}
          onRecordLeft={() => {}}
          onUpdateBlocker={() => undefined}
          bedDrawerRef={createRef<HTMLElement>()}
          onKeyDown={() => {}}
        />
      </WardFlowProvider>,
    );
    // Redesign (31 Oct 2026): steps past the first two sit under More, so they are found wherever they are.
    expect(getBedStep(/Record held-up reason/)).toBeInTheDocument();
    expect(getBedStep(/Mark at an ED/)).toBeInTheDocument();
  });
});

describe("bed dossier patient page link", () => {
  it("opens the person's own page, read through the admission, and is absent with no person", () => {
    const state = seedWardFlowState();
    const admission = state.admissions.find((row) => row.patientId);
    expect(admission).toBeDefined();
    const unit = state.units.find((row) => row.id === admission!.unitId)!;
    const drawer = (admissionId: string | undefined) => (
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <WardBedDossierDrawer
          selectedBed={3}
          bedItem={{
            bedNumber: 3,
            bedLabel: "Bed 03",
            status: "occupied",
            statusText: "Inpatient",
            admissionId,
            patientAlias: "Synthetic person",
          }}
          unit={unit}
          onClose={() => {}}
          drawerLeavingDestination={LEAVING_DESTINATIONS[0].id}
          setDrawerLeavingDestination={() => {}}
          onRecordLeft={() => {}}
          bedDrawerRef={createRef<HTMLElement>()}
          onKeyDown={() => {}}
        />
      </WardFlowProvider>
    );
    const view = render(drawer(admission!.id));
    expect(screen.getByRole("link", { name: /Patient page/ })).toHaveAttribute(
      "href",
      patientHref(encodeURIComponent(String(admission!.patientId))),
    );
    view.unmount();
    render(drawer(undefined));
    expect(screen.queryByRole("link", { name: /Patient page/ })).toBeNull();
  });
});

function AdmissionProbe({ id }: { id: string }) {
  const { admissions, leaveBeds } = useWardFlow();
  const admission = admissions.find((row) => row.id === id)!;
  return (
    <output
      data-testid="admission-date-probe"
      data-date={admission.expectedDischargeAt}
      data-state={admission.state}
      data-leave-count={leaveBeds.length}
    />
  );
}
describe("ward board departure correction uses the real admission", () => {
  it("cancels without changes and updates tomorrow without creating a leave bed", () => {
    const seed = seedWardFlowState();
    const admission = seed.admissions.find((row) => row.state === "occupied")!;
    wrap(
      <>
        <WardBoard unitId={admission.unitId} />
        <AdmissionProbe id={admission.id} />
      </>,
    );
    const tileButton = document.getElementById(`ward-board-tile-${admission.id}`)!;
    expect(tileButton).not.toBeNull();
    // The record already opens on the first bed that needs a look (redesign point 16), so press only a closed tile.
    if (tileButton.getAttribute("aria-pressed") !== "true") fireEvent.click(tileButton);
    const probe = screen.getByTestId("admission-date-probe");
    const original = probe.getAttribute("data-date");
    const leaveCount = probe.getAttribute("data-leave-count");
    fireEvent.click(screen.getByRole("button", { name: "Move the date" }));
    fireEvent.change(screen.getByLabelText("Expected discharge time"), { target: { value: "16:45" } });
    fireEvent.click(screen.getByRole("button", { name: "Cancel date change" }));
    expect(probe).toHaveAttribute("data-date", original);
    fireEvent.click(screen.getByRole("button", { name: "Move the date" }));
    fireEvent.change(screen.getByRole("combobox", { name: "Discharge day" }), { target: { value: "tomorrow" } });
    fireEvent.change(screen.getByLabelText("Expected discharge time"), { target: { value: "16:45" } });
    fireEvent.click(screen.getByRole("button", { name: "Save departure date" }));
    expect(probe).toHaveAttribute(
      "data-date",
      String((Math.floor(NOW_ANCHOR / MINUTES_PER_DAY) + 1) * MINUTES_PER_DAY + 16 * 60 + 45),
    );
    expect(probe).toHaveAttribute("data-state", "occupied");
    expect(probe).toHaveAttribute("data-leave-count", leaveCount);
  });
});

describe("referral evidence is visible and honestly qualified", () => {
  it("qualifies a stale but available candidate as unresolved capacity", () => {
    const unit = seedWardFlowState().units.find((unit) => unit.id === "scgh-adult-open")!;
    const stale = {
      ...unit,
      allocatable: { ...unit.allocatable, value: 2, confirmedAt: NOW_ANCHOR - 10000 },
      empty: { ...unit.empty, value: 2, confirmedAt: NOW_ANCHOR - 10000 },
    };
    const referral: Referral = {
      id: "RF-AUDIT-CAPACITY",
      ageBand: "Adult",
      destinations: [
        {
          destination: {
            kind: "psychiatric_ward",
            sex: "Female",
            secureBedNeeded: false,
            involuntaryBedNeeded: false,
            highAcuityNursingNeeded: false,
          },
          state: "queued",
        },
      ],
      homeRegion: "Perth Metropolitan",
      suburb: { kind: "named", name: "Armadale" },
      source: "community",
      raisedAt: NOW_ANCHOR - 10,
      urgency: 2,
      originSiteCode: "RPH",
      transportNeeded: false,
      ...FIXTURE_HISTORY,
    };
    render(
      <ReferralMatchView referral={referral} units={[stale]} now={NOW_ANCHOR} dispatch={() => {}} rejections={[]} />,
    );
    // D-77, then H8 (D-210 (Josh, 14 Nov 2026)): an old count alone is its own state, out of "Fits, no
    // bed now", named on its own row by the count's age.
    expect(screen.queryByRole("radiogroup", { name: "Fits, no bed now" })).toBeNull();
    const unresolved = screen.getByRole("radiogroup", { name: "Fits, bed count old" });
    expect(within(unresolved).getAllByRole("radio")).toHaveLength(1);
    expect(unresolved).toHaveTextContent("Count not current");
    expect(unresolved).toHaveTextContent(/Bed count \d+ (?:min|h|days) old, check with the ward/u);
    expect(document.body).not.toHaveTextContent("blocked, no bed");
  });
});

describe("optional clinician-recorded ATS remains distinct from Ward Flow urgency", () => {
  it("offers ATS on the referral slide-out without changing the selected urgency", () => {
    wrap(<WardReferralDrawer onClose={() => {}} initialPatientId="PT-023" />);
    fireEvent.click(
      within(screen.getByRole("group", { name: "Referral sections" })).getByRole("button", { name: "Referral" }),
    );
    // Audit four: ATS is an optional fold under Urgency; open it to reach the select.
    const fold = within(screen.getByTestId("ward-referral-fold-ats")).queryByRole("button", { name: /ATS category/u });
    if (fold && fold.getAttribute("aria-expanded") !== "true") fireEvent.click(fold);
    const chooser = screen.getByRole("combobox", { name: "ATS category" });
    expect(chooser).toHaveValue("");
    expect(
      within(chooser)
        .getAllByRole("option")
        .map((option) => option.textContent),
    ).toEqual(["ATS not recorded", "ATS 1", "ATS 2", "ATS 3", "ATS 4", "ATS 5"]);
    const urgencyBefore = (
      within(screen.getByRole("group", { name: "Urgency" }))
        .getAllByRole("radio")
        .find((input) => (input as HTMLInputElement).checked) as HTMLInputElement | undefined
    )?.value;
    expect(urgencyBefore).toBeTruthy();
    fireEvent.change(chooser, { target: { value: "5" } });
    expect(chooser).toHaveValue("5");
    const urgencyAfter = (
      within(screen.getByRole("group", { name: "Urgency" }))
        .getAllByRole("radio")
        .find((input) => (input as HTMLInputElement).checked) as HTMLInputElement | undefined
    )?.value;
    expect(urgencyAfter).toBe(urgencyBefore);
  });
});
