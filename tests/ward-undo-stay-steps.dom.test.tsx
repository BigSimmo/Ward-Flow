// D-411 (Josh, 7 Dec 2026): the screens that record a discharge date or "Escalate to State bed desk"
// now say so on the usual Undo toast, and the toast's Undo puts the record back. Synthetic seed only.
import { createRef, type ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";

const route = vi.hoisted(() => ({ path: "/bedchart" }));
vi.mock("next/navigation", () => ({
  usePathname: () => route.path,
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }),
  useSearchParams: () => new URLSearchParams(window.location.search),
}));
vi.mock("next/link", () => ({
  default: ({ children, href, ...rest }: { children: ReactNode; href: string }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

import { ToastProvider } from "@/components/wf";
import { DelaysScreen } from "@/components/ward-management/delays/delays-screen";
import { WardBedDossierDrawer } from "@/components/ward-management/ward/ward-bed-dossier-drawer";
import { WardFlowProvider, useWardFlow } from "@/components/ward-management/ward-flow-provider";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { isOpen } from "@/components/ward-management/ward-derivations";
import { LEAVING_DESTINATIONS } from "@/components/ward-management/ward-admissions";
import { setDeskRole } from "@/components/ward-management/ward-role-gate";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import { SeclusionScreen } from "@/components/ward-management/restrictive-practice/seclusion-screen";
import { delayPersonDrawer, showEveryDelayRow } from "./helpers/delays-interactions";

afterEach(() => {
  cleanup();
  setDeskRole("coordinator");
});

const undoButton = () => within(screen.getByTestId("toast")).getByRole("button", { name: "Undo" });

describe("Escalate to State bed desk offers Undo", () => {
  it("shows the Undo toast and takes the escalation back", async () => {
    route.path = "/bedchart";
    setDeskRole("coordinator");
    const target = seedWardFlowState().movements.find((entry) => isOpen(entry) && !entry.escalation)!;
    function Probe() {
      const { movements } = useWardFlow();
      return (
        <output data-testid="escalated">
          {String(movements.find((m) => m.id === target.id)?.escalations?.length ?? 0)}
        </output>
      );
    }
    render(
      <ToastProvider>
        <WardFlowProvider initialNow={NOW_ANCHOR}>
          <Probe />
          <DelaysScreen />
        </WardFlowProvider>
      </ToastProvider>,
    );
    showEveryDelayRow();
    delayPersonDrawer(target.id);
    await act(async () => {
      fireEvent.click(screen.getByTestId(`delays-escalate-${target.id}`));
    });
    expect(screen.getByTestId("escalated").textContent).toBe("1");
    expect(screen.getByTestId("toast").textContent).toMatch(/Escalated to .*Undo until/);
    await act(async () => {
      fireEvent.click(undoButton());
    });
    expect(screen.getByTestId("escalated").textContent).toBe("0");
    expect(screen.getAllByTestId("toast").some((toast) => /Undone: Escalation/.test(toast.textContent ?? ""))).toBe(
      true,
    );
  });
});

describe("a discharge date set from the bed drawer offers Undo", () => {
  it("shows the Undo toast and puts the earlier date back", async () => {
    const state = seedWardFlowState();
    const admission = state.admissions.find((row) => row.state === "occupied" && row.patientId)!;
    const unit = state.units.find((row) => row.id === admission.unitId)!;
    route.path = "/bedchart/ward/rph-adult-secure";
    setDeskRole("ward");
    function Probe() {
      const { admissions } = useWardFlow();
      return (
        <output data-testid="edd">
          {String(admissions.find((row) => row.id === admission.id)?.expectedDischargeAt ?? "none")}
        </output>
      );
    }
    render(
      <ToastProvider>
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
        </WardFlowProvider>
      </ToastProvider>,
    );
    const before = screen.getByTestId("edd").textContent;
    fireEvent.click(screen.getByRole("tab", { name: "Leaving" }));
    fireEvent.click(screen.getAllByTestId("ward-drawer-discharge-date-open")[0]);
    const form = screen.getByTestId("ward-drawer-discharge-date");
    fireEvent.click(within(form).getByRole("button", { name: "Increase discharge day" }));
    fireEvent.change(within(form).getByLabelText("Expected discharge time"), { target: { value: "10:00" } });
    await act(async () => {
      fireEvent.click(within(form).getByRole("button", { name: "Save date" }));
    });
    expect(screen.getByTestId("edd").textContent).not.toBe(before);
    expect(screen.getByTestId("toast").textContent).toMatch(/Discharge date saved.*Undo until/);
    await act(async () => {
      fireEvent.click(undoButton());
    });
    expect(screen.getByTestId("edd").textContent).toBe(before);
    expect(screen.getAllByTestId("toast").some((toast) => /Undone: Discharge date/.test(toast.textContent ?? ""))).toBe(
      true,
    );
  });
});

describe("seclusion started by mistake offers Undo", () => {
  it("shows the Undo toast and takes the start back, so nothing stays in use", async () => {
    route.path = "/bedchart";
    render(
      <ToastProvider>
        <WardFlowProvider initialNow={NOW_ANCHOR}>
          <SeclusionScreen />
        </WardFlowProvider>
      </ToastProvider>,
    );
    for (const row of within(screen.getByTestId("seclusion-ward-table")).getAllByTestId(/^seclusion-ward-row-/u)) {
      fireEvent.click(row);
      if (within(screen.getByTestId("seclusion-start-patient")).getAllByRole("option").length > 1) break;
    }
    const patient = screen.getByTestId("seclusion-start-patient");
    fireEvent.change(patient, { target: { value: within(patient).getAllByRole("option")[1]!.getAttribute("value") } });
    fireEvent.change(screen.getByTestId("seclusion-start-practice"), { target: { value: "seclusion" } });
    const minute = (((NOW_ANCHOR - 20) % 1440) + 1440) % 1440;
    const typed = `${String(Math.floor(minute / 60)).padStart(2, "0")}:${String(minute % 60).padStart(2, "0")}`;
    fireEvent.change(screen.getByTestId("seclusion-start-time"), { target: { value: typed } });
    await act(async () => {
      fireEvent.click(screen.getByTestId("seclusion-start"));
    });
    expect(screen.getByTestId("seclusion-episode")).toBeTruthy();
    expect(screen.getByTestId("toast").textContent).toMatch(/Seclusion start recorded.*Undo until/);
    await act(async () => {
      fireEvent.click(undoButton());
    });
    expect(screen.queryByTestId("seclusion-episode")).toBeNull();
    expect(
      screen.getAllByTestId("toast").some((toast) => /Undone: Seclusion start/.test(toast.textContent ?? "")),
    ).toBe(true);
  });
});
