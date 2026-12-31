import "@testing-library/jest-dom/vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";

import { validSharedCommand } from "../backend/ward-flow/command-schemas";
import { ArrivalIdentityDialog } from "@/components/ward-management/arrival-identity-dialog";
import { TransportExceptionDialog } from "@/components/ward-management/transport-exception-dialog";
import { formatInstant } from "@/components/ward-management/ward-clock";
import { bothArrivalTimes, CREW_ARRIVAL_ASK_MINUTES } from "@/components/ward-management/ward-crew-arrival-time";
import type { WardFlowEvent } from "@/components/ward-management/ward-flow-events";
import { WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { seedWardFlowState, wardFlowReducer, type WardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { isValidStoredWardFlowState } from "@/components/ward-management/ward-flow-storage-validation";
import { shiftInstants } from "@/components/ward-management/ward-reanchor";
import { patientChronology } from "@/components/ward-management/reports/patient-chronology";
import { TRANSPORT_EXCEPTION_REASONS } from "@/components/ward-management/ward-model";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

vi.mock("next/link", () => ({
  default: ({ children, href, ...rest }: { children: ReactNode; href: string }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

/*
 * R2-7-17 (Josh, 26 Dec 2026): the crew recorded reaching the ward at 14:05 and the ward checks in at
 * 16:20. The ward sees both times and confirms one; the stay starts at the confirmed one. WF-014 is a
 * synthetic seed journey collected and on its way to rph-adult-secure.
 */
const ID = "WF-014";
const WARD = "rph-adult-secure";
const CREW = NOW_ANCHOR + 10;
const NOW = CREW + 135;

const seed = seedWardFlowState();
const journey = (state: WardFlowState) => state.movements.find((movement) => movement.id === ID)!;
const stay = (state: WardFlowState) => {
  const before = new Map(seed.admissions.map((row) => [row.id, row.state]));
  return state.admissions.find((row) => row.state === "occupied" && before.get(row.id) !== "occupied");
};
const delivered = wardFlowReducer(seed, { type: "PATIENT_ARRIVED", role: "officer", now: CREW, movementId: ID });
const checkIn = (extra: Record<string, unknown> = {}, now = NOW) =>
  ({
    type: "PATIENT_ARRIVED",
    role: "ward",
    now,
    movementId: ID,
    actingUnitId: WARD,
    ...extra,
  }) as WardFlowEvent;
const refusal = (from: WardFlowState, event: WardFlowEvent) => {
  const next = wardFlowReducer(from, event);
  expect(journey(next)).toEqual(journey(from));
  return next.rejections.at(-1)?.reason;
};
const withCrewTime = (arrivedAt: number): WardFlowState => ({
  ...delivered,
  movements: delivered.movements.map((movement) =>
    movement.id === ID ? { ...movement, transport: { ...movement.transport!, arrivedAt } } : movement,
  ),
});

describe("R2-7-17: the stay uses the arrival time the ward confirmed", () => {
  it("starts the stay at the crew's time and keeps both times and who confirmed", () => {
    expect(journey(delivered).transport?.arrivedAt).toBe(CREW);
    const next = wardFlowReducer(delivered, checkIn({ arrivalTime: "crew" }));
    expect(stay(next)?.arrivedAt).toBe(CREW);
    expect(journey(next).closure?.at).toBe(CREW);
    expect(journey(next).arrivalTimeCheck).toEqual({ crewArrivedAt: CREW, at: NOW, used: "crew", by: "ward" });
    expect(next.auditEvents.findLast((row) => row.action === "PATIENT_ARRIVED")).toMatchObject({
      at: NOW,
      details: { step: "arrived", timeCheck: { crewArrivedAt: CREW, at: NOW, used: "crew" } },
    });
  });

  it("starts the stay now when the ward chose now, still keeping both times", () => {
    const next = wardFlowReducer(delivered, checkIn({ arrivalTime: "now" }));
    expect(stay(next)?.arrivedAt).toBe(NOW);
    expect(journey(next).transport?.arrivedAt).toBe(CREW);
    expect(journey(next).arrivalTimeCheck).toMatchObject({ crewArrivedAt: CREW, at: NOW, used: "now" });
  });

  it("never applies the crew's time when the ward was not asked", () => {
    const next = wardFlowReducer(delivered, checkIn());
    expect(stay(next)?.arrivedAt).toBe(NOW);
    expect(journey(next)).not.toHaveProperty("arrivalTimeCheck");
    expect(bothArrivalTimes(journey(delivered), NOW)).toBe(
      `Crew recorded arrival ${formatInstant(CREW)}. Checked in ${formatInstant(NOW)}.`,
    );
    expect(bothArrivalTimes(journey(delivered), CREW + CREW_ARRIVAL_ASK_MINUTES)).toBe("");
    expect(bothArrivalTimes(journey(seed), NOW)).toBe("");
  });

  it("refuses times that cannot be right", () => {
    expect(refusal(seed, checkIn({ arrivalTime: "crew" }))).toContain("crew has not recorded an arrival time");
    const collectedAt = journey(seed).transport!.collectedAt!;
    expect(refusal(withCrewTime(collectedAt - 1), checkIn({ arrivalTime: "crew" }))).toContain(
      "cannot be before the last recorded step",
    );
    expect(refusal(withCrewTime(NOW + 5), checkIn({ arrivalTime: "crew" }))).toContain("cannot be");
    expect(refusal(delivered, checkIn({ arrivalTime: "14:05" }))).toContain("must be the crew's time or now");
  });

  it("lets a typed outage time win (D-339 item 3)", () => {
    const down = {
      ...delivered,
      outageWindows: [{ id: "OUT-1", from: CREW, to: NOW - 20, recordedAt: NOW - 10, by: "coordinator" as const }],
    };
    const next = wardFlowReducer(down, checkIn({ happenedAt: CREW + 30, arrivalTime: "crew" }));
    expect(stay(next)?.arrivedAt).toBe(CREW + 30);
    expect(journey(next)).not.toHaveProperty("arrivalTimeCheck");
  });

  it("survives a reload, moves with the demo clock, and is taken back by Undo", () => {
    const next = wardFlowReducer(delivered, checkIn({ arrivalTime: "crew" }));
    expect(isValidStoredWardFlowState(JSON.parse(JSON.stringify(next)))).toBe(true);
    expect(isValidStoredWardFlowState(JSON.parse(JSON.stringify(delivered)))).toBe(true);
    expect(journey(shiftInstants(next, 60)).arrivalTimeCheck).toMatchObject({ crewArrivedAt: CREW + 60, at: NOW + 60 });
    const undone = wardFlowReducer(next, {
      type: "UNDO_TRANSPORT_STEP",
      role: "ward",
      now: NOW + 1,
      movementId: ID,
      actingUnitId: WARD,
    });
    expect(journey(undone).stage).toBe("moving");
    expect(journey(undone)).not.toHaveProperty("arrivalTimeCheck");
    expect(journey(undone).transport?.arrivedAt).toBe(CREW);
  });

  it("lists the crew's delivery and the ward's confirmation apart in the person's history", () => {
    const next = wardFlowReducer(delivered, checkIn({ arrivalTime: "crew" }));
    const rows = patientChronology({
      personId: stay(next)!.patientId,
      patients: next.patients,
      movements: next.movements,
      referrals: next.referrals,
      admissions: next.admissions,
      units: next.units,
      eventLog: [],
      dayZero: new Date("2026-12-26T00:00:00+08:00"),
    } as unknown as Parameters<typeof patientChronology>[0]).rows;
    expect(rows.find((row) => row.action === "Checked in, crew's arrival time confirmed")).toMatchObject({
      recordedAt: NOW,
      after: `Crew recorded arrival ${formatInstant(CREW)}`,
    });
    expect(rows.some((row) => row.action.startsWith("Officer recorded arrival at"))).toBe(true);
  });

  it("is accepted by the shared server, which takes only the two choices", () => {
    expect(validSharedCommand(checkIn({ arrivalTime: "crew" }))).toBe(true);
    expect(validSharedCommand(checkIn({ arrivalTime: "now" }))).toBe(true);
    expect(validSharedCommand(checkIn())).toBe(true);
    expect(validSharedCommand(checkIn({ arrivalTime: "14:05" }))).toBe(false);
  });
});

describe("R2-7-17: the check-in box", () => {
  function box(crewArrivedAt?: number) {
    const onConfirm = vi.fn();
    render(
      <WardFlowProvider initialNow={NOW}>
        <ArrivalIdentityDialog
          open
          identity="Synthetic person"
          wardName="Test ward"
          onClose={() => {}}
          onConfirm={onConfirm}
          crewArrivedAt={crewArrivedAt}
        />
      </WardFlowProvider>,
    );
    return { onConfirm, save: () => fireEvent.click(screen.getByRole("button", { name: "Record check-in" })) };
  }

  it("shows both times, chooses nothing itself and sends the ward's choice", () => {
    const { onConfirm, save } = box(CREW);
    const times = within(screen.getByTestId("ward-arrival-identity-times"));
    const crew = times.getByRole("radio", { name: `Crew recorded arrival ${formatInstant(CREW)}` });
    const now = times.getByRole("radio", { name: `Checking in now ${formatInstant(NOW)}` });
    expect(crew).not.toBeChecked();
    expect(now).not.toBeChecked();
    save();
    expect(onConfirm).not.toHaveBeenCalled();
    expect(screen.getByText("Choose the arrival time.")).toBeInTheDocument();
    fireEvent.click(crew);
    save();
    expect(onConfirm).toHaveBeenLastCalledWith({ arrivalTime: "crew" });
  });

  it.each([undefined, NOW, NOW - CREW_ARRIVAL_ASK_MINUTES])("asks nothing more with a crew time of %s", (at) => {
    const { onConfirm, save } = box(at);
    expect(screen.queryByTestId("ward-arrival-identity-times")).not.toBeInTheDocument();
    save();
    expect(onConfirm).toHaveBeenCalledWith({});
  });
});

describe("R2-7-17: the check-in with a check still open", () => {
  it("asks which time too, and sends the choice with the reason", () => {
    const onConfirm = vi.fn();
    render(
      <WardFlowProvider initialNow={NOW}>
        <TransportExceptionDialog
          open
          who="Synthetic person"
          action="Record check-in"
          gaps={["fit_to_travel_missing"]}
          crewArrivedAt={CREW}
          onClose={() => {}}
          onConfirm={onConfirm}
          testId="box"
        />
      </WardFlowProvider>,
    );
    const save = () => fireEvent.click(screen.getByRole("button", { name: "Record check-in, record reason" }));
    fireEvent.change(screen.getByTestId("box-reason"), { target: { value: TRANSPORT_EXCEPTION_REASONS[0] } });
    save();
    expect(onConfirm).not.toHaveBeenCalled();
    fireEvent.click(
      within(screen.getByTestId("box-times")).getByRole("radio", {
        name: `Crew recorded arrival ${formatInstant(CREW)}`,
      }),
    );
    save();
    expect(onConfirm).toHaveBeenCalledWith(TRANSPORT_EXCEPTION_REASONS[0], { arrivalTime: "crew" });
  });
});
