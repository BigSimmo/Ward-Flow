import "@testing-library/jest-dom/vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { validSharedCommand } from "../backend/ward-flow/command-schemas";
import { referralTimeline } from "@/components/ward-management/referrals/referral-board-parts";
import { ReferralMatchView } from "@/components/ward-management/referrals/referral-match";
import { seedWardFlowState, wardFlowReducer, type WardFlowState } from "@/components/ward-management/ward-flow-reducer";
import type { WardFlowEvent } from "@/components/ward-management/ward-flow-events";
import { AskedWardAnswer } from "@/components/ward-management/patients/patient-asked-ward-answer";
import { journeyEvents } from "@/components/ward-management/patients/patient-journey-timeline";
import { acceptedByPhone } from "@/components/ward-management/ward-rang";
import { allUnits, NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import { STEP_BACK_REASONS } from "@/components/ward-management/ward-model";

/** FE-66 (Josh, 26 Dec 2026): "Ward rang", on an answer the coordinator records for a ward. */
const NOW = NOW_ANCHOR;

function acceptedWith(role: "coordinator" | "ward", wardRang?: true) {
  const state = seedWardFlowState();
  for (const movement of state.movements) {
    for (const unitId of movement.stage === "destination_review" ? movement.referredUnitIds : []) {
      const next = wardFlowReducer(state, {
        type: "ACCEPT_IN_PRINCIPLE",
        role,
        now: NOW,
        movementId: movement.id,
        unitId,
        ...(role === "ward" ? { actingUnitId: unitId } : {}),
        ...(wardRang ? { wardRang } : {}),
      });
      const after = next.movements.find((candidate) => candidate.id === movement.id)!;
      if (after.acceptedUnitId === unitId) return { state: next, movement: after };
    }
  }
  throw new Error("no seeded movement a ward can accept");
}

function answeredReferral(role: "coordinator" | "ward", type: "ACCEPT_REFERRAL" | "DECLINE_REFERRAL") {
  const state = seedWardFlowState();
  for (const referral of state.referrals) {
    for (const unit of state.units) {
      const event = {
        type,
        role,
        now: NOW,
        referralId: referral.id,
        destinationKind: "psychiatric_ward",
        unitId: unit.id,
        wardRang: true,
        ...(role === "ward" ? { actingUnitId: unit.id } : {}),
        ...(type === "DECLINE_REFERRAL" ? { reason: "no_suitable_bed" } : {}),
      } as WardFlowEvent;
      const next: WardFlowState = wardFlowReducer(state, event);
      const after = next.referrals.find((candidate) => candidate.id === referral.id)!;
      const arm = after.destinations.find((candidate) => candidate.destination.kind === "psychiatric_ward");
      if (next.rejections.length === state.rejections.length && arm?.decidedAt === NOW)
        return { state: next, referral: after, arm };
    }
  }
  throw new Error("no seeded referral a ward can answer");
}

describe("the engine keeps Ward rang only from the coordinator", () => {
  it.each(["ACCEPT_REFERRAL", "DECLINE_REFERRAL"] as const)("%s on a referral", (type) => {
    const byDesk = answeredReferral("coordinator", type);
    expect(byDesk.arm.wardRang).toBe(true);
    expect(referralTimeline(byDesk.referral, byDesk.state.units).some((row) => row.text.endsWith("· Ward rang"))).toBe(
      true,
    );
    const byWard = answeredReferral("ward", type);
    expect(byWard.arm.wardRang).toBeUndefined();
    expect(referralTimeline(byWard.referral, byWard.state.units).some((row) => row.text.includes("Ward rang"))).toBe(
      false,
    );
  });

  it("an acceptance on a journey, dropped with that acceptance", () => {
    const { state, movement } = acceptedWith("coordinator", true);
    expect(acceptedByPhone(movement)).toBe(true);
    expect(journeyEvents(movement, () => "Graylands").map((row) => row.text)).toContain(
      "Accepted by Graylands · Ward rang",
    );
    expect(acceptedByPhone(acceptedWith("coordinator").movement)).toBe(false);
    expect(acceptedByPhone(acceptedWith("ward", true).movement)).toBe(false);

    const withdrawn = wardFlowReducer(state, {
      type: "WITHDRAW_ACCEPTANCE",
      role: "coordinator",
      now: NOW + 5,
      movementId: movement.id,
      reason: STEP_BACK_REASONS[0],
    }).movements.find((candidate) => candidate.id === movement.id)!;
    expect(withdrawn.acceptedUnitId).toBeUndefined();
    expect(acceptedByPhone(withdrawn)).toBe(false);
  });

  it("the server takes only true", () => {
    const command = (wardRang: unknown) => ({
      type: "ACCEPT_REFERRAL",
      role: "coordinator",
      now: NOW,
      referralId: "RF-001",
      destinationKind: "psychiatric_ward",
      unitId: "scgh-adult-open",
      wardRang,
    });
    expect(validSharedCommand(command(true))).toBe(true);
    expect(validSharedCommand(command("yes"))).toBe(false);
  });
});

describe("the referral decision box", () => {
  function renderMatch() {
    const base = seedWardFlowState().referrals.find((r) =>
      r.destinations.some((d) => d.destination.kind === "psychiatric_ward"),
    )!;
    const dispatch = vi.fn();
    render(
      <ReferralMatchView
        referral={{
          ...base,
          ageBand: "Adult",
          destinations: [
            {
              destination: {
                kind: "psychiatric_ward",
                sex: "Female",
                gender: "Female",
                secureBedNeeded: false,
                involuntaryBedNeeded: false,
                highAcuityNursingNeeded: false,
              },
              state: "queued",
            },
          ],
        }}
        units={allUnits()}
        now={NOW}
        dispatch={dispatch}
        rejections={[]}
      />,
    );
    return dispatch;
  }
  const chooseWard = (index = 0) =>
    fireEvent.click(
      document.querySelectorAll('button[data-testid^="ward-referral-match-phone-cand-"][data-kind="yes"]')[index]!,
    );

  it("offers Ward rang unticked, sends it when ticked, and never carries it to another ward", () => {
    const dispatch = renderMatch();
    expect(screen.queryByRole("checkbox", { name: "Ward rang" })).toBeNull();
    chooseWard();
    expect(screen.getByRole("checkbox", { name: "Ward rang" })).not.toBeChecked();
    fireEvent.click(screen.getByRole("checkbox", { name: "Ward rang" }));
    chooseWard(1);
    expect(screen.getByRole("checkbox", { name: "Ward rang" })).not.toBeChecked();
    fireEvent.click(screen.getByTestId("ward-referral-match-phone-accept"));
    expect(dispatch.mock.calls[0]![0]).not.toHaveProperty("wardRang");
    fireEvent.click(screen.getByRole("checkbox", { name: "Ward rang" }));
    fireEvent.click(screen.getByTestId("ward-referral-match-phone-accept"));
    expect(dispatch.mock.calls[1]![0]).toMatchObject({ type: "ACCEPT_REFERRAL", wardRang: true });
  });

  it("offers it on Decline too", () => {
    const dispatch = renderMatch();
    fireEvent.click(screen.getByTestId("ward-referral-match-decline-open"));
    fireEvent.click(screen.getByTestId("ward-referral-match-phone-decline-no_suitable_bed"));
    fireEvent.click(screen.getByRole("checkbox", { name: "Ward rang" }));
    fireEvent.click(screen.getByTestId("ward-referral-match-decline"));
    expect(dispatch.mock.calls[0]![0]).toMatchObject({ type: "DECLINE_REFERRAL", wardRang: true });
  });
});

describe("the patient page's asked ward", () => {
  const answer = (props: Partial<Parameters<typeof AskedWardAnswer>[0]>) =>
    render(
      <AskedWardAnswer
        unit={{ id: "gra", name: "Graylands" }}
        role="coordinator"
        fits
        waitsForBed={false}
        gate={{ allowed: true, buttonProps: {}, note: null }}
        wardRang={false}
        onWardRang={vi.fn()}
        onRecord={vi.fn()}
        {...props}
      />,
    );

  it("records the ward's yes in the desk's words (FE-26)", () => {
    const { unmount } = answer({});
    expect(screen.getByRole("button", { name: "Record that Graylands said yes" })).toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: "Ward rang, Graylands" })).not.toBeChecked();
    unmount();
    answer({ fits: false, waitsForBed: true });
    expect(screen.getByRole("button", { name: "Record that Graylands said yes, wait for a bed" })).toBeInTheDocument();
  });

  it("lets a ward answer for itself, with no Ward rang", () => {
    answer({ role: "ward" });
    expect(screen.getByRole("button", { name: "Accept at Graylands" })).toBeInTheDocument();
    expect(screen.queryByRole("checkbox")).toBeNull();
  });
});
