import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";

import { ToastProvider } from "@/components/wf";
import { WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { createPatientResolver } from "@/components/ward-management/ward-patient-resolver";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import { WardScreen } from "@/components/ward-management/ward/ward-screen";
import { waitingWithNoJourney } from "@/components/ward-management/ward/ward-waiting-no-journey";

const UNIT = "scgh-adult-open";
const STAY = "AD-WAIT-01";

describe("D-704: people waiting for a bed with no journey are named in Coming in", () => {
  const state = seedWardFlowState();
  const identityOf = createPatientResolver(state);
  const ids = (admissions = state.admissions, movements = state.movements) =>
    waitingWithNoJourney(UNIT, admissions, movements, identityOf).map((stay) => stay.id);

  it("finds the waiting stay for its own ward only", () => {
    expect(ids()).toEqual([STAY]);
    expect(waitingWithNoJourney("rph-adult-secure", state.admissions, state.movements, identityOf)).toEqual([]);
  });

  it("leaves out anyone an open journey already lists, however the two are linked", () => {
    const stay = state.admissions.find((row) => row.id === STAY)!;
    const journey = state.movements.find((movement) => !movement.closure)!;
    expect(ids([{ ...stay, movementId: journey.id }])).toEqual([]);
    expect(ids([stay], [{ ...journey, admissionId: stay.id }])).toEqual([]);
    const samePerson = { ...journey, patientId: stay.patientId!, referralId: undefined, admissionId: undefined };
    expect(ids([stay], [samePerson])).toEqual([]);
    expect(ids([stay], [{ ...samePerson, closure: { at: 1, outcome: "did_not_proceed" } as never }])).toEqual([STAY]);
  });

  it("does not list a pulled bed here", () => {
    const stay = state.admissions.find((row) => row.id === STAY)!;
    expect(ids([{ ...stay, state: "pulled" }])).toEqual([]);
  });
});

describe("the ward's All arrivals page", () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
  });

  it("names the person, says the start time is not recorded, and counts every row", async () => {
    render(
      <ToastProvider>
        <WardFlowProvider initialNow={NOW_ANCHOR}>
          <WardScreen unitId={UNIT} />
        </WardFlowProvider>
      </ToastProvider>,
    );
    fireEvent.click(screen.getAllByRole("button", { name: /^All arrivals/u })[0]!);
    const list = await screen.findByRole("region", { name: "Coming in" });
    const row = within(list).getByTestId(`ward-waiting-no-journey-${STAY}`);
    expect(row).toHaveTextContent("Waiting for a bed");
    expect(row).toHaveTextContent("Start time not recorded");
    expect(within(row).queryByRole("button")).toBeNull();
    expect(list).toHaveTextContent(`${within(list).getAllByRole("article").length} coming in`);
  });

  it("offers the Bed placement board there, and not on All discharges (D-705)", async () => {
    render(
      <ToastProvider>
        <WardFlowProvider initialNow={NOW_ANCHOR}>
          <WardScreen unitId={UNIT} />
        </WardFlowProvider>
      </ToastProvider>,
    );
    fireEvent.click(screen.getAllByRole("button", { name: /^All arrivals/u })[0]!);
    const coming = await screen.findByTestId("ward-subview-bar-coming");
    expect(within(coming).getByRole("button", { name: "Bed placement board" })).toBeInTheDocument();
    const out = screen.getByTestId("ward-subview-bar-out");
    expect(within(out).getAllByRole("button", { hidden: true })).toHaveLength(1);
    expect(document.body).not.toHaveTextContent("Place accepted referrals");
  });
});
