import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ToastProvider } from "@/components/wf";
import { ReferralMatchView } from "@/components/ward-management/referrals/referral-match";
import { seedWardFlowState, wardFlowReducer, type WardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import type { Movement, Referral, ReferralDestination } from "@/components/ward-management/ward-model";
import { ReleaseCancelControls } from "@/components/ward-management/ward-release-cancel-controls";
import type { WardAccess } from "@/components/ward-management/ward-role-access";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

import { FIXTURE_HISTORY } from "./helpers/ward-referral-history";

/** PJ-22 (Q25, Josh, 26 Dec 2026). Synthetic data only. */
const NOW = NOW_ANCHOR;
const WARD_ID = "scgh-adult-open";
const OTHER_WARD_ID = "rph-adult-open";
const ED_ID = "jhc-ed";
const TEAM = "Midland Community Team";

const desk = vi.hoisted(() => ({ access: undefined as unknown, phone: false }));
vi.mock("@/components/wf", async (original) => ({
  ...(await original<typeof import("@/components/wf")>()),
  useIsPhone: () => desk.phone,
}));
vi.mock("@/components/ward-management/ward-role-gate", async (original) => ({
  ...(await original<typeof import("@/components/ward-management/ward-role-gate")>()),
  useRouteRole: () => (desk.access as WardAccess).role,
}));
vi.mock("@/components/ward-management/shell/ward-access-store", async (original) => ({
  ...(await original<typeof import("@/components/ward-management/shell/ward-access-store")>()),
  useEffectiveWardAccess: () => desk.access,
}));
afterEach(() => {
  cleanup();
  desk.phone = false;
});

const edLine: ReferralDestination = { kind: "emergency_department", edId: ED_ID, purpose: "psychiatric_review" };
const wardLine = (unitId: string): ReferralDestination => ({
  kind: "psychiatric_ward",
  unitId,
  sex: "Female",
  gender: "Female",
  secureBedNeeded: false,
  involuntaryBedNeeded: false,
  highAcuityNursingNeeded: false,
});
function sent(destinations: ReferralDestination[]) {
  const state = wardFlowReducer(seedWardFlowState(), {
    type: "RECEIVE_REFERRAL",
    role: "community",
    now: NOW,
    ageBand: "Adult",
    destinations,
    homeRegion: "Perth Metropolitan",
    suburb: { kind: "named", name: "Armadale" },
    source: "community",
    urgency: 2,
    originSiteCode: "SCGH",
    sendingTeamName: TEAM,
    transportNeeded: false,
    ...FIXTURE_HISTORY,
  });
  expect(state.rejections).toEqual([]);
  return { state, referral: state.referrals.at(-1)! };
}
const withdraw = (state: WardFlowState, referralId: string, role: "community" | "coordinator" = "community") =>
  wardFlowReducer(state, { type: "RECORD_REFERRER_WITHDRAWAL", role, now: NOW + 5, referralId });

describe("PJ-22: the team that sent a referral can cancel it", () => {
  function open(referral: Referral, state: WardFlowState) {
    const dispatch = vi.fn();
    render(<ReferralMatchView referral={referral} units={state.units} now={NOW} dispatch={dispatch} rejections={[]} />);
    return dispatch;
  }

  it.each([false, true])("offers only the cancel control on a review sent to an ED (phone: %s)", (phone) => {
    desk.phone = phone;
    desk.access = { role: "community", scope: { kind: "team", teamName: TEAM } };
    const { state, referral } = sent([edLine]);
    const dispatch = open(referral, state);

    // FE-37 (D-686): Accept and Decline show only to a desk that can use them, so neither is here.
    expect(screen.getByTestId("ward-referral-match-waits-on")).toBeInTheDocument();
    expect(screen.queryByTestId("ward-referral-match-not-your-decision")).toBeNull();
    expect(screen.queryByRole("button", { name: /accept|decline/i })).toBeNull();
    expect(screen.getAllByTestId("ward-referral-match-withdraw")).toHaveLength(1);

    fireEvent.click(screen.getByTestId("ward-referral-match-withdraw"));
    expect(dispatch).not.toHaveBeenCalled();
    fireEvent.click(screen.getByTestId("ward-referral-match-confirm-withdraw"));
    expect(dispatch).toHaveBeenCalledWith({
      type: "RECORD_REFERRER_WITHDRAWAL",
      role: "community",
      now: NOW,
      referralId: referral.id,
    });
  });

  it("does not offer it to a community team that did not send the referral", () => {
    desk.access = { role: "community", scope: { kind: "team", teamName: "Bentley Community Team" } };
    const { state, referral } = sent([edLine]);
    open(referral, state);
    expect(screen.queryByTestId("ward-referral-match-withdraw")).not.toBeInTheDocument();
  });
});

describe("PJ-22: a ward or ED asked directly is told", () => {
  it.each(["community", "coordinator"] as const)("tells each place still to answer, once (recorded by %s)", (role) => {
    const { state, referral } = sent([wardLine(WARD_ID), edLine]);
    const after = withdraw(state, referral.id, role);
    expect(after.rejections).toEqual([]);
    expect(after.notices.slice(state.notices.length)).toEqual([
      expect.objectContaining({
        kind: "ward_request_withdrawn",
        to: { role: "ward", placeId: WARD_ID },
        about: { referralId: referral.id, unitId: WARD_ID },
        sentence: "A referral to your ward was withdrawn before you answered.",
      }),
      expect.objectContaining({
        kind: "ward_request_withdrawn",
        to: { role: "ed", placeId: ED_ID },
        about: { referralId: referral.id },
        sentence: "A referral to your department was withdrawn before you answered.",
      }),
    ]);
  });

  it("does not tell a ward that had already said no", () => {
    const { state, referral } = sent([wardLine(WARD_ID), edLine]);
    const declined = wardFlowReducer(state, {
      type: "DECLINE_REFERRAL",
      role: "coordinator",
      now: NOW + 1,
      referralId: referral.id,
      destinationKind: "psychiatric_ward",
      unitId: WARD_ID,
      reason: "no_suitable_bed",
    });
    expect(declined.rejections).toEqual([]);
    const after = withdraw(declined, referral.id);
    expect(after.notices.slice(declined.notices.length).map((notice) => notice.to)).toEqual([
      { role: "ed", placeId: ED_ID },
    ]);
  });

  it("raises nothing when the withdrawal is refused", () => {
    const { state, referral } = sent([edLine]);
    const once = withdraw(state, referral.id);
    const twice = withdraw(once, referral.id);
    expect(twice.rejections).toHaveLength(1);
    expect(twice.notices).toEqual(once.notices);
  });
});

describe("PJ-22: Cancel transport shows only to a ward that booked it (WLQ-11)", () => {
  function controls(bookedBy: NonNullable<Movement["transport"]>["bookedBy"], unitId: string) {
    desk.access = { role: "ward", scope: { kind: "ward", unitIds: [unitId] } };
    const state = seedWardFlowState();
    const base = state.movements.find((row) => row.stage === "pulled")!;
    const job = state.movements.find(
      (row) => row.transport && !row.transport.cancelledAt && !row.transport.collectedAt && !row.transport.arrivedAt,
    )!.transport!;
    const dispatch = vi.fn(async () => ({ commandId: "x", status: "accepted" as const }));
    render(
      <WardFlowProvider initialNow={NOW}>
        <ToastProvider>
          <ReleaseCancelControls
            movement={{ ...base, acceptedUnitId: WARD_ID, transport: { ...job, bookedBy } }}
            dispatch={dispatch as never}
            rejections={[]}
            now={NOW}
            patientName="Synthetic Patient"
          />
        </ToastProvider>
      </WardFlowProvider>,
    );
    return dispatch;
  }

  it("hides it from the receiving ward when the ED booked the job", () => {
    controls({ role: "ed" }, WARD_ID);
    expect(screen.queryByTestId("ward-cancel-transport-open")).not.toBeInTheDocument();
    expect(screen.getByTestId("ward-release-bed-open")).toBeInTheDocument();
  });

  it("keeps it for the ward that booked the job, and cancels as that ward", () => {
    const dispatch = controls({ role: "ward", unitId: OTHER_WARD_ID }, OTHER_WARD_ID);
    fireEvent.click(screen.getByTestId("ward-cancel-transport-open"));
    fireEvent.click(screen.getByTestId("ward-release-cancel-reasons").querySelector("button")!);
    expect(dispatch).toHaveBeenCalledWith(
      expect.objectContaining({ type: "CANCEL_TRANSPORT", role: "ward", actingUnitId: OTHER_WARD_ID }),
    );
  });
});
