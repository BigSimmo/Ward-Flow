import "@testing-library/jest-dom/vitest";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { PatientReleasePullFold } from "@/components/ward-management/patients/patient-release-pull-fold";
import { ReleasePulledBedSheet } from "@/components/ward-management/release-pulled-bed-sheet";
import { useUndoableStep } from "@/components/ward-management/use-undoable-step";
import { releasePullReasonsFor } from "@/components/ward-management/ward-bed-hold";
import { WardFlowProvider, useWardFlow } from "@/components/ward-management/ward-flow-provider";
import { seedWardFlowState, wardFlowReducer, type WardFlowState } from "@/components/ward-management/ward-flow-reducer";
import type { WardFlowRole } from "@/components/ward-management/ward-flow-roles";
import { ReleaseCancelControls } from "@/components/ward-management/ward-release-cancel-controls";
import { setDeskRole } from "@/components/ward-management/ward-role-gate";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import { ToastProvider } from "@/components/wf";

import { undoComparableWorld } from "./helpers/ward-legal-figure-sweep";

/** FE-10 (Q30): "No longer coming" also offers to end the ward's acceptance. Synthetic data only. */
const ID = "WF-004";
const TICK = "Also end this ward's acceptance";
const movementIn = (state: Pick<WardFlowState, "movements">) => state.movements.find((m) => m.id === ID)!;

afterEach(() => cleanup());

async function press(element: HTMLElement) {
  await act(async () => {
    fireEvent.click(element);
    await Promise.resolve();
  });
}

function Facts() {
  const movement = movementIn(useWardFlow());
  return (
    <output data-testid="facts">
      {movement.stage}/{movement.acceptedUnitId ?? "none"}/{movement.unwinds.at(-1)?.kind ?? "none"}
    </output>
  );
}

function Chips() {
  const { dispatch, rejections, now, movements } = useWardFlow();
  return (
    <ReleaseCancelControls
      movement={movementIn({ movements })}
      dispatch={dispatch}
      rejections={rejections}
      now={now}
      patientName="Test Person"
    />
  );
}

function Fold() {
  const { dispatch, rejections, now, movements } = useWardFlow();
  const { run } = useUndoableStep({ dispatch, rejections, now, routeRole: "coordinator" });
  return (
    <PatientReleasePullFold
      movementId={ID}
      reasons={releasePullReasonsFor(movementIn({ movements }), now)}
      routeRole="coordinator"
      acting={{}}
      now={now}
      patientName="Test Person"
      identity="Test Person"
      collected={false}
      jobActive={false}
      canCancelTransport={false}
      runStep={run}
      noteAttempt={() => undefined}
    />
  );
}

function mount(node: React.ReactNode, role: WardFlowRole = "coordinator") {
  setDeskRole(role as "coordinator");
  render(
    <WardFlowProvider initialNow={NOW_ANCHOR}>
      <ToastProvider>
        <Facts />
        {node}
      </ToastProvider>
    </WardFlowProvider>,
  );
}

const sheet = (role: WardFlowRole, actingUnitId?: string) => (
  <ReleasePulledBedSheet
    target={{ movementId: ID, kind: "pull", displayName: "Test Person", context: "Bed pulled." }}
    role={role}
    actingUnitId={actingUnitId}
    onClose={() => undefined}
  />
);
const chooseReason = (value: string) => fireEvent.change(screen.getByRole("combobox"), { target: { value } });

describe("the engine step behind the tick", () => {
  it("releases the bed and ends the acceptance in one save, and one Undo restores both", () => {
    const before = seedWardFlowState();
    const ended = wardFlowReducer(before, {
      type: "WITHDRAW_ACCEPTANCE",
      role: "coordinator",
      now: NOW_ANCHOR,
      movementId: ID,
      reason: "the_patient_situation_changed",
    });
    expect(ended.rejections).toEqual(before.rejections);
    expect(movementIn(ended).acceptedUnitId).toBeUndefined();
    expect(movementIn(ended).admissionId).toBeUndefined();
    const undone = wardFlowReducer(ended, {
      type: "UNDO_RELEASE_STEP",
      role: "coordinator",
      now: NOW_ANCHOR + 1,
      movementId: ID,
    });
    expect(undone.rejections).toEqual(before.rejections);
    expect(undoComparableWorld(undone)).toEqual(undoComparableWorld(before));
  });
});

describe("Release pulled bed sheet", () => {
  it("offers the tick only for No longer coming, unticked", () => {
    mount(sheet("coordinator"));
    chooseReason("pull_made_in_error");
    expect(screen.queryByLabelText(TICK)).toBeNull();
    chooseReason("patient_no_longer_coming");
    expect(screen.getByLabelText(TICK)).not.toBeChecked();
  });

  it("left unticked, releases the bed and keeps the acceptance", async () => {
    mount(sheet("coordinator"));
    chooseReason("patient_no_longer_coming");
    await press(screen.getByRole("button", { name: /^Release pulled bed for/u }));
    expect(screen.getByTestId("facts")).toHaveTextContent(/^accepted_awaiting_bed\/bty-adult-secure\/pull_released$/u);
  });

  it("ticked, needs a reason, then ends both, and Undo brings both back", async () => {
    mount(sheet("coordinator"));
    const start = screen.getByTestId("facts").textContent!;
    chooseReason("patient_no_longer_coming");
    fireEvent.click(screen.getByLabelText(TICK));
    const release = () => screen.getByRole("button", { name: /^Release pulled bed for/u });
    expect(release()).toHaveAttribute("aria-disabled", "true");
    await press(release());
    expect(screen.getByTestId("facts")).toHaveTextContent(start);
    fireEvent.click(screen.getByRole("radio", { name: "The situation changed" }));
    await press(release());
    expect(screen.getByTestId("facts")).toHaveTextContent(/^destination_review\/none\/acceptance_withdrawn$/u);
    expect(screen.getByText(/^Bed released and acceptance ended for Test Person/u)).toBeInTheDocument();
    await press(screen.getByRole("button", { name: "Undo" }));
    expect(screen.getByTestId("facts")).toHaveTextContent(start);
    expect(screen.getByText("Undone: The bed is pulled again and the acceptance stands")).toBeInTheDocument();
  });

  it("never offers it to a ward, which cannot withdraw an acceptance", () => {
    mount(sheet("ward", "bty-adult-secure"), "ward");
    chooseReason("patient_no_longer_coming");
    expect(screen.queryByLabelText(TICK)).toBeNull();
  });
});

describe("Release bed chips (shortlist and patient page)", () => {
  it("No longer coming stays pressed with the tick, and records from its own button", async () => {
    mount(<Chips />);
    const start = screen.getByTestId("facts").textContent!;
    fireEvent.click(screen.getByRole("button", { name: "Release bed" }));
    const chip = within(screen.getByRole("group", { name: "Why the bed is released" })).getByRole("button", {
      name: "No longer coming",
    });
    await press(chip);
    expect(chip).toHaveAttribute("aria-pressed", "true");
    // A second tap puts it back; nothing is recorded.
    await press(chip);
    expect(screen.queryByLabelText(TICK)).toBeNull();
    expect(screen.getByTestId("facts")).toHaveTextContent(start);
    await press(chip);
    fireEvent.click(screen.getByLabelText(TICK));
    fireEvent.click(screen.getByRole("radio", { name: "The decision changed" }));
    await press(screen.getByRole("button", { name: "Release bed for Test Person" }));
    expect(screen.getByTestId("facts")).toHaveTextContent(/^destination_review\/none\/acceptance_withdrawn$/u);
  });
});

describe("Release bed pull on the patient page", () => {
  it("offers the same tick, and Undo brings back the bed and the acceptance", async () => {
    mount(<Fold />);
    const start = screen.getByTestId("facts").textContent!;
    chooseReason("patient_no_longer_coming");
    fireEvent.click(screen.getByLabelText(TICK));
    fireEvent.click(screen.getByRole("radio", { name: "Recorded in error", hidden: true }));
    await press(screen.getByRole("button", { name: "Release pull", hidden: true }));
    expect(screen.getByTestId("facts")).toHaveTextContent(/^destination_review\/none\/acceptance_withdrawn$/u);
    await press(screen.getByRole("button", { name: "Undo" }));
    expect(screen.getByTestId("facts")).toHaveTextContent(start);
  });
});
