import "@testing-library/jest-dom/vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useEffect } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

/* R2-11-2 and R2-11-5 (Josh, 26 Dec 2026): "You see what a colleague saved before replacing it." */
vi.mock("next/navigation", () => ({ usePathname: () => "/bedchart/ward" }));

import { WardDrawerDischargeDate } from "@/components/ward-management/ward/ward-drawer-discharge-date";
import { useBlockerSave } from "@/components/ward-management/ward/ward-bed-blocker-editor";
import { holdUpEntry } from "@/components/ward-management/ward-colleague-entry";
import {
  WardFlowProvider,
  useWardFlow,
  type WardFlowContextValue,
} from "@/components/ward-management/ward-flow-provider";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

afterEach(cleanup);

const seed = seedWardFlowState();
const stay = seed.admissions.find(
  (row) =>
    row.state === "occupied" &&
    row.blockReason === null &&
    !seed.leaveBeds.some((leave) => leave.admissionId === row.id) &&
    !seed.bedReleases.some((release) => release.admissionId === row.id),
)!;
let current: WardFlowContextValue | undefined;
const sent = vi.fn();
function Panel() {
  const flow = useWardFlow();
  useEffect(() => {
    current = flow;
  });
  const row = flow.admissions.find((candidate) => candidate.id === stay.id)!;
  const blocker = useBlockerSave(
    row.id,
    row.id,
    (admissionId, reason) => {
      sent(admissionId, reason);
      return undefined;
    },
    () => {},
    { open: true, entry: holdUpEntry(row), now: flow.now },
  );
  return (
    <>
      <WardDrawerDischargeDate admissionId={row.id} unitId={row.unitId} recordedAt={row.expectedDischargeAt} />
      <button onClick={() => blocker.submit?.("Awaiting transport")}>Pick transport</button>
      {blocker.status}
    </>
  );
}
const open = () =>
  render(
    <WardFlowProvider initialNow={NOW_ANCHOR}>
      <Panel />
    </WardFlowProvider>,
  );
const base = { role: "ward" as const, now: NOW_ANCHOR, admissionId: stay.id, actingUnitId: stay.unitId };

describe("What a colleague saved while a form is open", () => {
  it("shows the date now recorded, when and by whom, and the button reads Replace", async () => {
    open();
    fireEvent.click(screen.getByTestId("ward-drawer-discharge-date-open"));
    expect(screen.queryByTestId("ward-now-recorded")).toBeNull();
    expect(screen.getByRole("button", { name: "Save date" })).toBeInTheDocument();
    act(() => {
      void current!.dispatch({ ...base, type: "UPDATE_EXPECTED_DISCHARGE", expectedDischargeAt: NOW_ANCHOR + 1500 });
    });
    const line = await screen.findByTestId("ward-now-recorded");
    expect(line).toHaveTextContent(/Now recorded: discharge .+\. Nurse in charge, /);
    expect(screen.getByRole("button", { name: "Replace" })).toBeInTheDocument();
  });

  it("counts leave that has just started as a change to the date", async () => {
    open();
    fireEvent.click(screen.getByTestId("ward-drawer-discharge-date-open"));
    act(() => {
      void current!.dispatch({
        ...base,
        type: "RECORD_LEAVE_BED",
        unitId: stay.unitId,
        expectedReturn: NOW_ANCHOR + 300,
        kind: "off_ward",
      } as never);
    });
    expect(await screen.findByTestId("ward-now-recorded")).toHaveTextContent(/on leave until/);
  });

  it("holds a tapped hold-up until Replace once a colleague has recorded one", async () => {
    open();
    act(() => {
      void current!.dispatch({
        ...base,
        type: "RECORD_STAY_DISCHARGE_BLOCKER",
        blocker: "Awaiting accommodation",
      } as never);
    });
    await waitFor(() => expect(screen.getByTestId("ward-now-recorded")).toHaveTextContent("Awaiting accommodation"));
    fireEvent.click(screen.getByText("Pick transport"));
    expect(sent).not.toHaveBeenCalled();
    fireEvent.click(screen.getByTestId("ward-blocker-replace"));
    expect(sent).toHaveBeenCalledWith(stay.id, "Awaiting transport");
  });
});
