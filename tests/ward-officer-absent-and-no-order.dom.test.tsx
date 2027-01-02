// Synthetic seed only. The officer's job says when the sending ward has the person recorded absent and
// asks before Collected, and says when a collected person's examination made no treatment order.
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/link", () => ({
  default: ({ children, href, ...rest }: { children: ReactNode; href: string }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

import { OfficerScreen, isOfficerJob } from "@/components/ward-management/officer/officer-screen";
import { WardFlowOverride, WardFlowProvider, useWardFlow } from "@/components/ward-management/ward-flow-provider";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import type { Movement } from "@/components/ward-management/ward-model";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

const NOW = NOW_ANCHOR;
const job = seedWardFlowState().movements.find(isOfficerJob)!;
const ABSENT = "Absent from the sending ward";

function Officer({ over, dispatch }: { over: Partial<Movement>; dispatch: ReturnType<typeof vi.fn> }) {
  const world = useWardFlow();
  const movement = { ...job, closure: undefined, ...over };
  return (
    <WardFlowOverride value={{ ...world, movements: [movement], dispatch: dispatch as never }}>
      <OfficerScreen />
    </WardFlowOverride>
  );
}

function open(over: Partial<Movement>) {
  const dispatch = vi.fn();
  render(
    <WardFlowProvider initialNow={NOW}>
      <Officer over={over} dispatch={dispatch} />
    </WardFlowProvider>,
  );
  fireEvent.click(screen.getByTestId(`ward-officer-select-${job.id}`));
  return { dispatch, panel: screen.getByTestId("ward-officer-detail") };
}

const enRoute: Partial<Movement> = {
  stage: "handover_ready",
  medicalClearance: { cleared: true, at: NOW - 30, by: "ed" } as Movement["medicalClearance"],
  legalStatus: "Voluntary",
  legalForm: undefined,
  examination: undefined,
  transport: {
    ...job.transport!,
    acceptedAt: NOW - 10,
    enRouteAt: NOW - 5,
    collectedAt: undefined,
    transportLegalStatus: "voluntary",
  },
};
const collected = () => [screen.getAllByRole("button", { name: /Record collected/u }).at(-1)!][0]!;
const sent = (dispatch: ReturnType<typeof vi.fn>) =>
  dispatch.mock.calls.filter(([event]) => (event as { type: string }).type === "PATIENT_COLLECTED");

afterEach(cleanup);

describe("the officer's job for a person recorded absent", () => {
  it("shows the absence and asks before Collected, then lets it be recorded", async () => {
    const { dispatch, panel } = open({ ...enRoute, absentFromSendingWard: true });
    expect(panel).toHaveTextContent(ABSENT);
    expect(screen.getByTestId(`ward-officer-job-${job.id}`)).toHaveTextContent(/absent from the sending ward/iu);

    fireEvent.click(screen.getByTestId(`ward-officer-identity-check-${job.id}`));
    fireEvent.click(collected());
    const ask = screen.getByTestId("ward-officer-collect-absent");
    expect(ask).toHaveTextContent(
      "The sending ward has recorded them absent. Record collected only if they are with the crew.",
    );
    expect(sent(dispatch)).toHaveLength(0);
    fireEvent.click(screen.getByRole("button", { name: "Not yet" }));
    expect(screen.queryByTestId("ward-officer-collect-absent")).toBeNull();
    expect(sent(dispatch)).toHaveLength(0);

    fireEvent.click(collected());
    fireEvent.click(
      [...screen.getByTestId("ward-officer-collect-absent").querySelectorAll("button")].find(
        (button) => button.textContent === "Record collected",
      )!,
    );
    await waitFor(() => expect(sent(dispatch)).toHaveLength(1));
  });

  it("asks nothing when they are not absent", async () => {
    const { dispatch, panel } = open(enRoute);
    expect(panel).not.toHaveTextContent(ABSENT);
    fireEvent.click(screen.getByTestId(`ward-officer-identity-check-${job.id}`));
    fireEvent.click(collected());
    await waitFor(() => expect(sent(dispatch)).toHaveLength(1));
  });
});

describe("the officer's job after an examination that made no treatment order", () => {
  it("says so once the person is collected", () => {
    const { panel } = open({
      stage: "moving",
      transport: { ...enRoute.transport!, collectedAt: NOW - 2 },
      examination: { at: NOW - 1, outcome: "revoked" },
    });
    expect(panel).toHaveTextContent(
      "The examination made no treatment order and this movement still has a bed pulled.",
    );
  });
});
