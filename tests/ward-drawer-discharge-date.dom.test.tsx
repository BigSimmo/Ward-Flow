import { createRef, type ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
vi.mock("next/navigation", () => ({
  usePathname: () => "/bedchart/ward/rph-adult-secure",
  useSearchParams: () => new URLSearchParams(window.location.search),
}));
vi.mock("next/link", () => ({
  default: ({ children, href, ...rest }: { children: ReactNode; href: string }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));
import { WardBedDossierDrawer } from "@/components/ward-management/ward/ward-bed-dossier-drawer";
import { WardFlowProvider, useWardFlow } from "@/components/ward-management/ward-flow-provider";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { setDeskRole } from "@/components/ward-management/ward-role-gate";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import { MINUTES_PER_DAY } from "@/components/ward-management/ward-clock";
import { LEAVING_DESTINATIONS } from "@/components/ward-management/ward-admissions";
import { resetWardAccessStoreForTests, setWardAccess } from "@/components/ward-management/shell/ward-access-store";
import { setWardFeatureFlagOnDevice } from "@/components/ward-management/shell/ward-feature-flag-store";

/**
 * Walk-through WT-16 (26 Oct 2026): Going out read "No date" in the ward bed drawer with no way to
 * set it there. The nurse in charge now sets the date from the drawer, with the time they type.
 * Synthetic seed only.
 */
const state = seedWardFlowState();
const admission = state.admissions.find((row) => row.state === "occupied" && row.patientId)!;
const unit = state.units.find((row) => row.id === admission.unitId)!;

function Probe() {
  const { admissions, rejections } = useWardFlow();
  const stay = admissions.find((row) => row.id === admission.id);
  return (
    <>
      <output data-testid="edd">{String(stay?.expectedDischargeAt ?? "none")}</output>
      <output data-testid="rejections">{rejections.map((entry) => entry.reason).join(" / ")}</output>
    </>
  );
}

afterEach(() => setDeskRole("coordinator"));

describe("the bed drawer shows the clinically ready record's reason, read only (FE-40, D-763)", () => {
  it("names the recorded reason instead of saying nothing holds them up", () => {
    setDeskRole("ward");
    const ready = state.admissions.find(
      (row) =>
        row.state === "occupied" && row.delayedDischargeReason && row.blockReason === null && !row.dischargeBarrier,
    )!;
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <WardBedDossierDrawer
          selectedBed={3}
          bedItem={{
            bedNumber: 3,
            bedLabel: "Bed 03",
            status: "occupied",
            statusText: "Inpatient",
            admissionId: ready.id,
            patientAlias: "Synthetic person",
            pastDate: true,
          }}
          unit={state.units.find((row) => row.id === ready.unitId)!}
          onClose={() => {}}
          drawerLeavingDestination={LEAVING_DESTINATIONS[0].id}
          setDrawerLeavingDestination={() => {}}
          onRecordLeft={() => {}}
          bedDrawerRef={createRef<HTMLElement>()}
          onKeyDown={() => {}}
        />
      </WardFlowProvider>,
    );
    const drawer = screen.getByTestId("bed-telemetry-drawer");
    expect(drawer).toHaveTextContent(`Clinically ready, waiting on ${ready.delayedDischargeReason}.`);
    expect(drawer).not.toHaveTextContent("Nothing is recorded as holding them up");
    fireEvent.click(screen.getByRole("tab", { name: "Leaving" }));
    expect(screen.getByTestId("ward-drawer-hold-up-today")).toHaveTextContent(ready.delayedDischargeReason!);
  });
});

describe("the ward sets the discharge date from the bed drawer (WT-16)", () => {
  it("records tomorrow at the typed time as the ward", () => {
    setDeskRole("ward");
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <Probe />
        <WardBedDossierDrawer
          selectedBed={3}
          bedItem={{
            bedNumber: 3,
            bedLabel: "Bed 03",
            status: "occupied",
            statusText: "Inpatient",
            admissionId: admission.id,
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
      </WardFlowProvider>,
    );
    fireEvent.click(screen.getByRole("tab", { name: "Leaving" }));
    fireEvent.click(screen.getAllByTestId("ward-drawer-discharge-date-open")[0]);
    const form = screen.getByTestId("ward-drawer-discharge-date");
    // Item 7: the day is three quick picks; Tomorrow is one press.
    fireEvent.click(within(form).getByRole("button", { name: /^Tomorrow/ }));
    fireEvent.change(within(form).getByLabelText("Expected discharge time"), { target: { value: "10:00" } });
    fireEvent.click(within(form).getByRole("button", { name: "Save date" }));
    const tomorrowTen = Math.floor(NOW_ANCHOR / MINUTES_PER_DAY) * MINUTES_PER_DAY + MINUTES_PER_DAY + 600;
    expect(screen.getByTestId("rejections").textContent).toBe("");
    expect(screen.getByTestId("edd").textContent).toBe(String(tomorrowTen));
    expect(screen.queryByTestId("ward-drawer-discharge-date")).toBeNull();

    // Form-friction 63: changing a recorded date opens on that day and time, and Save waits for a change.
    fireEvent.click(screen.getAllByTestId("ward-drawer-discharge-date-open")[0]);
    const again = screen.getByTestId("ward-drawer-discharge-date");
    expect(within(again).getByRole("button", { name: /^Tomorrow/ })).toHaveAttribute("aria-pressed", "true");
    expect(within(again).getByRole("button", { name: /^Today/ })).toHaveAttribute("aria-pressed", "false");
    expect(within(again).getByLabelText("Expected discharge time")).toHaveValue("10:00 am");
    // Kit rule: unavailable with a reason (aria-disabled), never a bare native disabled.
    expect(within(again).getByRole("button", { name: "Save date" })).toHaveAttribute("aria-disabled", "true");
    expect(again).toHaveTextContent("Change the day or time to save");
    fireEvent.change(within(again).getByLabelText("Expected discharge time"), { target: { value: "11:00" } });
    fireEvent.click(within(again).getByRole("button", { name: "Save date" }));
    expect(screen.getByTestId("edd").textContent).toBe(String(tomorrowTen + 60));

    // Item 7: a date past +2 days stays reachable through "Later date" (from day 3).
    fireEvent.click(screen.getAllByTestId("ward-drawer-discharge-date-open")[0]);
    const later = screen.getByTestId("ward-drawer-discharge-date");
    fireEvent.click(within(later).getByTestId("ward-drawer-discharge-later"));
    // The stepper is showing, so the Later date button is gone; a quick pick hides the stepper again.
    expect(within(later).queryByTestId("ward-drawer-discharge-later")).toBeNull();
    fireEvent.click(within(later).getByRole("button", { name: /^Tomorrow/ }));
    expect(within(later).getByTestId("ward-drawer-discharge-later")).toBeInTheDocument();
    fireEvent.click(within(later).getByTestId("ward-drawer-discharge-later"));
    fireEvent.change(within(later).getByLabelText("Expected discharge time"), { target: { value: "10:00" } });
    fireEvent.click(within(later).getByRole("button", { name: "Save date" }));
    expect(screen.getByTestId("edd").textContent).toBe(String(tomorrowTen - MINUTES_PER_DAY + 3 * MINUTES_PER_DAY));
  });

  // Form rule (design audit, Josh's card 3, 5 Nov 2026): a past time warns and still saves as typed.
  it("saves a time that has already passed, with a warning", () => {
    setDeskRole("ward");
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <Probe />
        <WardBedDossierDrawer
          selectedBed={3}
          bedItem={{
            bedNumber: 3,
            bedLabel: "Bed 03",
            status: "occupied",
            statusText: "Inpatient",
            admissionId: admission.id,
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
      </WardFlowProvider>,
    );
    fireEvent.click(screen.getByRole("tab", { name: "Leaving" }));
    fireEvent.click(screen.getAllByTestId("ward-drawer-discharge-date-open")[0]);
    const form = screen.getByTestId("ward-drawer-discharge-date");
    fireEvent.change(within(form).getByLabelText("Expected discharge time"), { target: { value: "00:05" } });
    expect(within(form).getByTestId("ward-drawer-discharge-date-hint")).toHaveTextContent("That time has passed.");
    const save = within(form).getByRole("button", { name: "Save date" });
    expect(save).not.toHaveAttribute("aria-disabled");
    fireEvent.click(save);
    const todayFive = Math.floor(NOW_ANCHOR / MINUTES_PER_DAY) * MINUTES_PER_DAY + 5;
    expect(screen.getByTestId("rejections").textContent).toBe("");
    expect(screen.getByTestId("edd").textContent).toBe(String(todayFive));
  });
});

describe("a desk that can never set the date or record leaving is not offered them (Demo-Actions-AC1-3)", () => {
  afterEach(() => {
    setWardFeatureFlagOnDevice("role-access", null);
    resetWardAccessStoreForTests();
  });

  function renderDrawer() {
    return render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <WardBedDossierDrawer
          selectedBed={3}
          bedItem={{
            bedNumber: 3,
            bedLabel: "Bed 03",
            status: "occupied",
            statusText: "Inpatient",
            admissionId: admission.id,
            patientAlias: "Synthetic person",
            dischargeConfirmed: true,
          }}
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
  }

  it("the ward still sees both", () => {
    setDeskRole("ward");
    renderDrawer();
    expect(screen.getAllByRole("button", { name: "Record discharge" }).length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole("tab", { name: "Leaving" }));
    expect(screen.getAllByTestId("ward-drawer-discharge-date-open").length).toBeGreaterThan(0);
    cleanup();
  });

  it("shows the site bed manager neither Set discharge date nor Record discharge", () => {
    setWardFeatureFlagOnDevice("role-access", true);
    setWardAccess({ role: "bed_manager", scope: { kind: "site", siteCode: unit.siteCode } });
    renderDrawer();
    fireEvent.click(screen.getByRole("tab", { name: "Leaving" }));
    expect(screen.queryByTestId("ward-drawer-discharge-date-open")).toBeNull();
    expect(screen.queryByRole("button", { name: "Record discharge" })).toBeNull();
  });
});
