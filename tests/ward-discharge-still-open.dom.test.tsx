import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { DischargeBoard } from "@/components/ward-management/discharges/discharge-board";
import { scopeWorkspace } from "@/components/ward-management/ward-access-scope";
import { wardPlaceLookup } from "@/components/ward-management/ward-access-places";
import type { WardAccess } from "@/components/ward-management/ward-role-access";
import { MINUTES_PER_DAY } from "@/components/ward-management/ward-clock";
import { dischargeStillOpen } from "@/components/ward-management/ward-discharge-still-open";
import { useWardFlow, WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { seedWardFlowState, wardFlowReducer, type WardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { isValidStoredWardFlowState } from "@/components/ward-management/ward-flow-storage-validation";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import type { LeavingDestination } from "@/components/ward-management/ward-admissions";
import { giveOnBehalfReason } from "./helpers/ward-on-behalf-reason";

/* R2-3-5 and R2-3-6 (Josh: "A named row stays until a person closes it. No time limit or alert"). */

const seed = seedWardFlowState();
const now = NOW_ANCHOR;
const stay = seed.admissions.find((a) => a.state === "occupied" && a.patientId && a.arrivedAt !== null)!;
const later = now + 30 * MINUTES_PER_DAY;
const leave = (state: WardFlowState, leavingDestination: LeavingDestination) =>
  wardFlowReducer(state, {
    type: "RECORD_LEAVING",
    role: "ward",
    now,
    admissionId: stay.id,
    actingUnitId: stay.unitId,
    leavingDestination,
  });
const of = (state: { admissions: WardFlowState["admissions"] }) => state.admissions.find((a) => a.id === stay.id);
const wardAccess: WardAccess = { role: "ward", scope: { kind: "ward", unitIds: [stay.unitId] } };
const places = wardPlaceLookup(seed.units);
const copyAt = (state: WardFlowState, at: number) => scopeWorkspace(state, wardAccess, { now: at, places });

describe("a named discharge stays until a person closes it", () => {
  it("keeps a person with no follow-up arranged in the ward's copy past 7 days, until it is arranged", () => {
    const left = leave(seed, "discharged-to-the-community");
    expect(dischargeStillOpen(of(left)!, left)).toBe("follow_up");
    expect(of(copyAt(left, later))).toBeDefined();
    const arranged = {
      ...left,
      admissions: left.admissions.map((a) =>
        a.id === stay.id ? { ...a, followUp: { state: "arranged" as const, recordedAt: now, recordedBy: "Ward" } } : a,
      ),
    };
    expect(dischargeStillOpen(of(arranged)!, arranged)).toBeUndefined();
    expect(of(copyAt(arranged, later))).toBeUndefined();
  });

  it("keeps a move with no arrival recorded until the person arrives or the ward clears it", () => {
    const left = leave(seed, "transferred-to-another-psychiatric-ward");
    expect(dischargeStillOpen(of(left)!, left)).toBe("transfer_arrival");
    expect(of(copyAt(left, later))).toBeDefined();

    const clear = {
      type: "CLOSE_TRANSFER_ARRIVAL_CHECK",
      role: "ward",
      now,
      admissionId: stay.id,
      actingUnitId: stay.unitId,
    } as const;
    const cleared = wardFlowReducer(left, clear);
    expect(of(cleared)!.transferArrival).toEqual({ state: "closed", at: now, by: "ward" });
    expect(dischargeStillOpen(of(cleared)!, cleared)).toBeUndefined();
    expect(isValidStoredWardFlowState(JSON.parse(JSON.stringify(cleared)))).toBe(true);
    // Another ward cannot clear it, and there is nothing to clear twice.
    const other = seed.units.find((unit) => unit.id !== stay.unitId)!.id;
    expect(of(wardFlowReducer(left, { ...clear, actingUnitId: other }))!.transferArrival).toBeUndefined();
    expect(wardFlowReducer(cleared, clear).rejections.length).toBe(cleared.rejections.length + 1);

    // Once the movement that left this stay arrives, it closes by itself. The movement leaves the ward's
    // copy after the hand-off window, so the copy says "arrived" and nothing about where.
    const move = {
      ...left.movements[0]!,
      id: "WF-NEXT" as const,
      sourceAdmissionId: stay.id,
      stage: "arrived" as const,
    };
    const arrived = { ...left, movements: [...left.movements, move] };
    expect(dischargeStillOpen(of(arrived)!, arrived)).toBeUndefined();
    const copy = copyAt(arrived, now);
    expect(of(copy)!.transferArrival).toEqual({ state: "arrived" });
    expect(dischargeStillOpen(of(copy)!, { movements: [] })).toBeUndefined();
  });

  it("says No arrival recorded on the Recorded row, and Clear takes it off", () => {
    let flow!: ReturnType<typeof useWardFlow>;
    function Probe() {
      flow = useWardFlow();
      return null;
    }
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <Probe />
        <DischargeBoard />
      </WardFlowProvider>,
    );
    act(() => {
      flow.dispatch({
        type: "RECORD_LEAVING",
        role: "ward",
        now: flow.now,
        admissionId: stay.id,
        actingUnitId: stay.unitId,
        leavingDestination: "transferred-to-another-psychiatric-ward",
      });
    });
    fireEvent.click(screen.getByRole("tab", { name: /^Recorded/ }));
    const list = screen.getByRole("region", { name: "Discharge worklist" });
    const row = list.querySelector<HTMLElement>(`[data-record-key="discharge-${stay.id}"]`)!;
    expect(within(row).getByText("Transferred to another psychiatric ward. No arrival recorded.")).toBeInTheDocument();
    fireEvent.click(within(row).getByRole("button"));
    giveOnBehalfReason();
    fireEvent.click(screen.getByRole("button", { name: "Clear" }));
    expect(within(row).queryByText(/No arrival recorded/)).toBeNull();
  });
});
