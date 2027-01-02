// Clinical sitting 26 Dec 2026, Q13: Waiting's "Stays until someone closes it". Synthetic seed only.
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { WaitingStaysCard } from "@/components/ward-management/delays/waiting-stays-card";
import {
  ABSCONDED_IN_TRANSIT,
  STOP_TRANSPORT_REASONS,
  TRANSPORT_WHEREABOUTS,
  BACK_AT_SENDING_ED,
} from "@/components/ward-management/ward-change-reasons";
import { WardFlowProvider, useWardFlow } from "@/components/ward-management/ward-flow-provider";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import type { Movement } from "@/components/ward-management/ward-model";
import { resolveSubjectPatient } from "@/components/ward-management/ward-patient-resolver";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

const seed = seedWardFlowState();
const base = seed.movements.find(
  (each) => !each.closure && each.stage === "moving" && each.originEdId && each.transport,
)!;
const lost: Movement = {
  ...base,
  closure: { at: NOW_ANCHOR - 10, by: "officer", reason: "did_not_proceed" } as unknown as Movement["closure"],
  transport: {
    ...base.transport!,
    stoppedAt: NOW_ANCHOR - 10,
    stopReason: ABSCONDED_IN_TRANSIT,
    stoppedWhereabouts: TRANSPORT_WHEREABOUTS.find((place) => place !== BACK_AT_SENDING_ED),
  } as Movement["transport"],
};
function Card({ movements }: { movements: Movement[] }) {
  const { dayZero } = useWardFlow();
  return (
    <WaitingStaysCard
      referrals={[]}
      movements={movements}
      admissions={[]}
      patients={seed.patients}
      dayZero={dayZero}
      now={NOW_ANCHOR}
      sameNames={new Set()}
    />
  );
}
const card = (movements: Movement[]) =>
  render(
    <WardFlowProvider initialNow={NOW_ANCHOR}>
      <Card movements={movements} />
    </WardFlowProvider>,
  );
afterEach(cleanup);

describe("Stays until someone closes it", () => {
  it("names the person, says they were lost on the way, and never prints a wait for them", () => {
    card([lost]);
    const row = within(screen.getByTestId(`waiting-stays-${lost.id}`));
    expect(row.getByText(resolveSubjectPatient(lost, seed).formalName)).toBeInTheDocument();
    expect(row.getByText("Lost on the way")).toBeInTheDocument();
    expect(row.queryByText(/in ED$/u)).toBeNull();
  });

  it("says a trip was stopped or diverted, and where the person was last recorded (fault 4)", () => {
    const transport = { ...lost.transport!, stoppedWhereabouts: "At a general hospital" };
    card([{ ...lost, transport: { ...transport, stopReason: STOP_TRANSPORT_REASONS[2] } }]);
    const row = within(screen.getByTestId(`waiting-stays-${lost.id}`));
    expect(row.getByText("Transport stopped")).toBeInTheDocument();
    expect(row.getByText("At a general hospital")).toBeInTheDocument();
    cleanup();
    const diversion = { at: NOW_ANCHOR - 10, by: "officer" as const, place: "At a general hospital", reason: "x" };
    card([{ ...lost, transport: { ...base.transport!, diversion } }]);
    expect(screen.getByText("Transport diverted")).toBeInTheDocument();
    expect(screen.getByText("At a general hospital")).toBeInTheDocument();
  });

  it("lists a person back in the ED once their journey ended, with the time in ED and their page", () => {
    card([{ ...lost, transport: { ...lost.transport!, stoppedWhereabouts: BACK_AT_SENDING_ED } }]);
    const row = within(screen.getByTestId(`waiting-stays-${lost.id}`));
    expect(row.getByText("Back in ED after transport")).toBeInTheDocument();
    expect(row.getByText(/in ED$/u)).toBeInTheDocument();
    expect(row.queryByRole("button")).toBeNull();
  });

  it("is not drawn when nobody is on it", () => {
    card([]);
    expect(screen.queryByTestId("waiting-stays-card")).toBeNull();
  });
});
