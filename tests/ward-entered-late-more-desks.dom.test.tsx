import "@testing-library/jest-dom/vitest";
import { act, fireEvent, screen, within } from "@testing-library/react";
import { createRef, useLayoutEffect, type ReactNode } from "react";
import { renderWithToasts as render } from "./helpers/with-toasts";
import { expect, it, vi } from "vitest";

vi.mock("next/link", () => ({
  default: ({ children, href, ...rest }: { children: ReactNode; href: string }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

import { WardBoard, boardArrivalAllowed } from "@/components/ward-management/board/ward-board";
import { WardBedDossierDrawer } from "@/components/ward-management/ward/ward-bed-dossier-drawer";
import type { BedItem } from "@/components/ward-management/ward/ward-bed-tone";
import { LEAVING_DESTINATIONS } from "@/components/ward-management/ward-admissions";
import { WARD_ADMISSIONS_ANCHOR, wardAdmissions } from "@/components/ward-management/ward-admissions-seed";
import { formatInstant } from "@/components/ward-management/ward-clock";
import { ENTERED_LATE_FIELD_LABEL, readHappenedAt } from "@/components/ward-management/ward-entered-late";
import type { WardFlowEvent } from "@/components/ward-management/ward-flow-events";
import { useWardFlow, WardFlowOverride, WardFlowProvider } from "@/components/ward-management/ward-flow-provider";

/*
 * D-339 item 3 (Josh, 1 Dec 2026), the desks #1765 left out: the ward board's "Patient arrived" now
 * goes through the one wristband check (audit four #45), and that check and the board's leave
 * confirm offer "It happened earlier (during the outage)" after a recorded outage. The typed time is
 * sent as `happenedAt`; the entry time stays `now`. Synthetic seed only.
 */
const NOW = WARD_ADMISSIONS_ANCHOR;
const OUTAGE = { from: NOW - 120, to: NOW - 30 };
const PAPER_TIME = NOW - 60;

const sent: WardFlowEvent[] = [];

/** A collected arrival on its own accepted ward's board, with the outage recorded or not. */
function BoardForArrival({ outage }: { outage: boolean }) {
  const flow = useWardFlow();
  const moving = flow.movements.find(
    (movement) => movement.stage === "moving" && movement.acceptedUnitId && boardArrivalAllowed(movement),
  );
  const admission = flow.admissions.find((row) => row.state === "pulled");
  if (!moving?.acceptedUnitId || admission?.state !== "pulled")
    throw new Error("The seed must hold a collected arrival.");
  const admissions = [{ ...admission, unitId: moving.acceptedUnitId, movementId: moving.id }];
  const movements = flow.movements.map((movement) =>
    movement.id === moving.id ? { ...movement, admissionId: admission.id } : movement,
  );
  const dispatch = ((event: WardFlowEvent) => {
    sent.push(event);
    return { commandId: "local", status: "accepted" };
  }) as unknown as typeof flow.dispatch;
  return (
    <WardFlowOverride
      value={{
        ...flow,
        movements,
        admissions,
        dispatch,
        outageWindows: outage ? [{ id: "OUT-1", ...OUTAGE, recordedAt: NOW - 20, by: "coordinator" }] : [],
      }}
    >
      <WardBoard unitId={moving.acceptedUnitId} requireConfirmation />
    </WardFlowOverride>
  );
}

function openArrivalCheck(outage: boolean) {
  sent.length = 0;
  render(
    <WardFlowProvider initialNow={NOW}>
      <BoardForArrival outage={outage} />
    </WardFlowProvider>,
  );
  fireEvent.click(screen.getAllByRole("button", { name: "Patient arrived" })[0]);
  return screen.getByTestId("ward-board-arrival-identity");
}

it("sends the typed time of a paper arrival from the board's wristband check", () => {
  const dialog = openArrivalCheck(true);
  expect(within(dialog).getByText(ENTERED_LATE_FIELD_LABEL)).toBeInTheDocument();
  fireEvent.change(within(dialog).getByTestId("ward-board-arrival-identity-happened-at"), {
    target: { value: formatInstant(PAPER_TIME) },
  });
  fireEvent.click(within(dialog).getByRole("button", { name: "Record arrival" }));
  const arrival = sent.find((event) => event.type === "PATIENT_ARRIVED");
  expect(arrival).toMatchObject({ type: "PATIENT_ARRIVED", now: NOW, happenedAt: PAPER_TIME });
});

it("records the board arrival now, with no late time offered, when no outage is recorded", () => {
  const dialog = openArrivalCheck(false);
  expect(within(dialog).queryByText(ENTERED_LATE_FIELD_LABEL)).not.toBeInTheDocument();
  fireEvent.click(within(dialog).getByRole("button", { name: "Record arrival" }));
  const arrival = sent.find((event) => event.type === "PATIENT_ARRIVED");
  expect(arrival).toBeDefined();
  expect(arrival).not.toHaveProperty("happenedAt");
});

type Probe = ReturnType<typeof useWardFlow>;
const probe: { current: Probe | null } = { current: null };
function ProviderProbe() {
  const flow = useWardFlow();
  useLayoutEffect(() => {
    probe.current = flow;
  });
  return null;
}

it("records a board discharge at the typed time of a paper discharge during a recorded outage", () => {
  const due = wardAdmissions.find(
    (a) => a.state === "occupied" && a.expectedDischargeAt !== null && a.expectedDischargeAt <= NOW,
  );
  if (!due) throw new Error("the seed has nobody due to leave today");
  probe.current = null;
  render(
    <WardFlowProvider initialNow={NOW}>
      <ProviderProbe />
      <WardBoard unitId={due.unitId} requireConfirmation />
    </WardFlowProvider>,
  );
  act(() => {
    void probe.current!.dispatch({
      type: "RECORD_OUTAGE_WINDOW",
      role: "coordinator",
      now: NOW,
      ...OUTAGE,
    } as WardFlowEvent);
  });
  expect(probe.current!.outageWindows).toHaveLength(1);
  fireEvent.click(screen.getAllByRole("button", { name: /^They have left(, |$)/ })[0]);
  const dialog = screen.getByTestId("ward-board-confirm-dialog");
  fireEvent.change(within(dialog).getByTestId("ward-board-confirm-destination"), {
    target: { value: "discharged-to-the-community" },
  });
  const transport = within(dialog).queryByTestId("ward-board-confirm-transport");
  if (transport) fireEvent.click(within(transport).getByRole("radio", { name: "Gone with transport" }));
  // A time outside the outage is refused in place, and nothing is recorded.
  const box = within(dialog).getByTestId("ward-board-confirm-happened-at");
  fireEvent.change(box, { target: { value: formatInstant(NOW - 10) } });
  expect(within(dialog).getByRole("button", { name: "Record discharge" })).toHaveAttribute("aria-disabled", "true");
  fireEvent.change(box, { target: { value: formatInstant(PAPER_TIME) } });
  const rejections = probe.current!.rejections.length;
  fireEvent.click(within(dialog).getByRole("button", { name: "Record discharge" }));
  expect(probe.current!.rejections).toHaveLength(rejections);
  expect((probe.current!.eventLog ?? []).some((entry) => readHappenedAt(entry) === PAPER_TIME)).toBe(true);
});

function DrawerWithOutage({ onRecordLeft }: { onRecordLeft: () => void }) {
  const flow = useWardFlow();
  const unit = flow.units[0];
  return (
    <WardFlowOverride
      value={{ ...flow, outageWindows: [{ id: "OUT-1", ...OUTAGE, recordedAt: NOW - 20, by: "coordinator" }] }}
    >
      <WardBedDossierDrawer
        selectedBed={3}
        bedItem={
          {
            bedNumber: 3,
            bedLabel: "Bed 03",
            status: "occupied",
            statusText: "Occupied",
            patientAlias: "Synthetic Person X",
            admissionId: "adm-x",
            stayAdmissionId: "adm-x",
            umrn: "SYN0000",
          } as BedItem
        }
        unit={unit}
        onClose={() => {}}
        drawerLeavingDestination={LEAVING_DESTINATIONS[0].id}
        setDrawerLeavingDestination={() => {}}
        onRecordLeft={onRecordLeft}
        bedDrawerRef={createRef<HTMLElement>()}
        onKeyDown={() => {}}
      />
    </WardFlowOverride>
  );
}

it("sends the typed time of a paper discharge from the ward page's bed drawer", () => {
  const onRecordLeft = vi.fn();
  render(
    <WardFlowProvider initialNow={NOW}>
      <DrawerWithOutage onRecordLeft={onRecordLeft} />
    </WardFlowProvider>,
  );
  fireEvent.click(screen.getByRole("button", { name: "Record discharge" }));
  const dialog = screen.getByTestId("ward-drawer-confirm");
  expect(within(dialog).getByText(ENTERED_LATE_FIELD_LABEL)).toBeInTheDocument();
  fireEvent.change(within(dialog).getByTestId("ward-drawer-confirm-happened-at"), {
    target: { value: formatInstant(PAPER_TIME) },
  });
  fireEvent.click(within(dialog).getByRole("button", { name: "Record discharge" }));
  expect(onRecordLeft).toHaveBeenCalledTimes(1);
  expect(onRecordLeft.mock.calls[0][4]).toBe(PAPER_TIME);
});
