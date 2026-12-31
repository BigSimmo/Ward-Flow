import "@testing-library/jest-dom/vitest";
import { CurrentBookingPull } from "./helpers/ward-current-pull";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/link", () => ({
  default: ({ children, href, ...rest }: { children: ReactNode; href: string }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

vi.mock("next/navigation", () => ({
  usePathname: () => "/bedchart/people/WF-009",
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    back: vi.fn(),
    prefetch: vi.fn(),
  }),
}));

import { PatientNowScreen } from "@/components/ward-management/patients/patient-now-screen";
import { useWardFlow, WardFlowProvider, WardFlowOverride } from "@/components/ward-management/ward-flow-provider";
import { wardMovements } from "@/components/ward-management/ward-movements";
import { clock } from "@/components/ward-management/patients/patient-now-records";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import { formatInstantWithDay } from "@/components/ward-management/ward-clock";
import { escortNotAnsweredOnWardMove } from "@/components/ward-management/ward-transport-checks";
import { CAD_TO_FOLLOW, cadNumberToFollow } from "@/components/ward-management/ward-cad-number";

import type { WardFlowEvent } from "@/components/ward-management/ward-flow-events";

import type { WardCommandOutcome } from "@/components/ward-management/ward-shared-client";
import { chooseTransportLegal } from "./helpers/transport-legal-choice";

function ControlledCommands({
  children,
  control,
}: {
  children: ReactNode;
  control: { deferred?: boolean; uncertain?: boolean; refuse?: boolean; calls: WardFlowEvent[]; finish?: () => void };
}) {
  const flow = useWardFlow();
  const dispatch = (event: WardFlowEvent) => {
    if (event.type !== "BOOK_TRANSPORT" && event.type !== "RECORD_MOVEMENT_MEDICAL_CLEARANCE")
      return flow.dispatch(event);
    control.calls.push(event);
    const record = () => flow.dispatch(control.refuse ? { ...event, movementId: "WF-SYNTHETIC-MISSING" } : event);
    if (!control.deferred) return record();
    const confirmation = new Promise<WardCommandOutcome>((resolve) => {
      control.finish = () => {
        void Promise.resolve(record()).then((outcome) => {
          if (outcome) resolve(outcome);
        });
      };
    });
    return control.uncertain
      ? {
          commandId: "recovered-patient",
          status: "failed" as const,
          confirmation: confirmation.then((answer) => ({ ...answer, commandId: "recovered-patient" })),
        }
      : confirmation;
  };
  return <WardFlowOverride value={{ ...flow, dispatch }}>{children}</WardFlowOverride>;
}

function answerBookingFacts(form: HTMLElement) {
  fireEvent.change(within(form).getByTestId("ward-patient-select-provider"), {
    target: { value: "Patient transport service" },
  });
  fireEvent.click(within(form).getByTestId("ward-patient-escort-no"));
  answerLegalStatus(form);
  answerFitToTravelReason(form);
}

/** D-187 item 10: WF-004 has no medical clearance recorded, so booking asks for a reason. */
function answerFitToTravelReason(form: HTMLElement) {
  fireEvent.change(within(form).getByTestId("ward-patient-legal-reason"), { target: { value: "paper_sighted" } });
}

/** Josh, 31 Oct 2026: the legal answer starts unticked. WF-004's Legal now is involuntary. */
function answerLegalStatus(form: HTMLElement) {
  chooseTransportLegal("ward-patient-legal-involuntary", form);
}

/** A34: the one booking form takes a clock time; the +30m quick time fills it. Returns the time it filled. */
function pickEta(form: HTMLElement) {
  fireEvent.click(
    within(within(form).getByTestId("ward-patient-eta-presets")).getByRole("button", { name: "+30 min" }),
  );
  return (within(form).getByTestId("ward-patient-input-eta") as HTMLInputElement).value;
}

function pressSave(form: HTMLElement) {
  fireEvent.click(within(form).getByTestId("ward-patient-confirm-transport-btn"));
}

function RecordTransportFixture({ estimatedAt = NOW_ANCHOR + 30 }: { estimatedAt?: number }) {
  const { dispatch } = useWardFlow();
  return (
    <button
      onClick={() =>
        dispatch({
          type: "BOOK_TRANSPORT",
          role: "ed",
          now: NOW_ANCHOR,
          movementId: "WF-004",
          provider: "Ambulance service",
          escortRequired: false,
          cadNumber: "CAD-84920",
          transportLegalStatus: "involuntary",
          estimatedAt,
        })
      }
    >
      Record synthetic transport booking
    </button>
  );
}

// Device audit 11 Oct 2026 (owner pick A): transport dispatch and the arrival plan left the Now tab
// and open as the Transport sheet from the Transport row, so each case opens that sheet first.
function openTransportSheet() {
  fireEvent.click(screen.getByTestId("ward-patient-transport-row"));
}

describe("Patient Transport & Transfer Coordination section", () => {
  it("shows absence without placement or booking claims for a patient-only record", () => {
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <PatientNowScreen patientId="PT-005" />
      </WardFlowProvider>,
    );
    const nowPanel = document.getElementById("pnpane-now")!;
    expect(nowPanel).toHaveTextContent("No open referral, placement or ward stay.");
    expect(nowPanel).not.toHaveTextContent("Placement request active across network wards.");
    expect(screen.getByRole("region", { name: "Patient record" })).toBeInTheDocument();
    expect(screen.queryByTestId("ward-patient-transport-section")).not.toBeInTheDocument();
    expect(screen.queryByTestId("ward-patient-book-transport-btn")).not.toBeInTheDocument();
    expect(screen.queryByTestId("ward-patient-transport-form")).not.toBeInTheDocument();
  });

  it("hides an open booking form when navigating to a patient-only record", () => {
    const { rerender } = render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <CurrentBookingPull movementId={"WF-004"} />
        <PatientNowScreen movementId="WF-004" />
      </WardFlowProvider>,
    );
    openTransportSheet();
    fireEvent.click(screen.getByTestId("ward-patient-book-transport-btn"));
    expect(screen.getByTestId("ward-patient-transport-form")).toBeInTheDocument();
    rerender(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <PatientNowScreen patientId="PT-005" />
      </WardFlowProvider>,
    );
    expect(screen.getByRole("region", { name: "Patient record" })).toBeInTheDocument();
    expect(screen.queryByTestId("ward-patient-transport-section")).not.toBeInTheDocument();
    expect(screen.queryByTestId("ward-patient-transport-form")).not.toBeInTheDocument();
    expect(screen.queryByTestId("ward-patient-book-transport-btn")).not.toBeInTheDocument();
  });

  it("displays the recorded transport, CAD number, provider and quoted ETA for WF-004", () => {
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <CurrentBookingPull movementId={"WF-004"} />
        <RecordTransportFixture />
        <PatientNowScreen initialExampleId="WF-004" />
      </WardFlowProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Record synthetic transport booking" }));
    openTransportSheet();
    const section = screen.getByTestId("ward-patient-transport-section");
    expect(section).toBeInTheDocument();

    const badge = within(section).getByTestId("ward-patient-transport-badge");
    expect(badge).toHaveAttribute("data-booked", "true");
    expect(badge).toHaveTextContent(/transport booked/i);

    const cadNumber = within(section).getByTestId("ward-patient-cad-number");
    expect(cadNumber).toHaveTextContent("CAD-84920");

    const eta = within(section).getByTestId("ward-patient-transport-eta");
    expect(eta).toHaveTextContent(`${clock(NOW_ANCHOR + 30)} demo time`);

    const provider = within(section).getByTestId("ward-patient-transport-provider");
    expect(provider).toHaveTextContent("Ambulance service");
  });

  it("does not invent a booking for WF-004 when no transport is recorded", () => {
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <PatientNowScreen initialExampleId="WF-004" />
      </WardFlowProvider>,
    );
    openTransportSheet();
    const section = screen.getByTestId("ward-patient-transport-section");
    expect(within(section).getByTestId("ward-patient-transport-badge")).toHaveAttribute("data-booked", "false");
    expect(within(section).queryByTestId("ward-patient-cad-number")).not.toBeInTheDocument();
    expect(within(section).queryByTestId("ward-patient-transport-eta")).not.toBeInTheDocument();
  });

  it("displays only the live movement booking details", () => {
    const movement = wardMovements.find((item) => item.transport)!;
    expect(movement).toBeDefined();
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <PatientNowScreen movementId={movement.id} />
      </WardFlowProvider>,
    );

    openTransportSheet();
    const section = screen.getByTestId("ward-patient-transport-section");
    expect(section).toBeInTheDocument();

    const badge = within(section).getByTestId("ward-patient-transport-badge");
    expect(badge).toHaveAttribute("data-booked", "true");
    expect(badge).toHaveTextContent(/transport booked/i);

    const cadNumber = within(section).getByTestId("ward-patient-cad-number");
    // CAD to follow (Josh, 27 Oct 2026): a dispatched job booked without a CAD says so.
    expect(cadNumber).toHaveTextContent(
      movement.transport!.cadNumber ?? (cadNumberToFollow(movement.transport!) ? CAD_TO_FOLLOW : "Not recorded"),
    );

    const eta = within(section).getByTestId("ward-patient-transport-eta");
    expect(eta).toHaveTextContent(
      movement.transport!.estimatedAt !== undefined
        ? `${clock(movement.transport!.estimatedAt)} demo time`
        : "Not recorded",
    );

    const provider = within(section).getByTestId("ward-patient-transport-provider");
    expect(provider).toHaveTextContent(movement.transport!.provider);
  });

  it("offers the CAD number and ETA change in place, and names cancel and rebook for the rest (FLOW-15, D-441)", () => {
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <CurrentBookingPull movementId={"WF-004"} />
        <RecordTransportFixture />
        <PatientNowScreen initialExampleId="WF-004" />
      </WardFlowProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Record synthetic transport booking" }));
    openTransportSheet();
    const section = screen.getByTestId("ward-patient-transport-section");
    expect(within(section).queryByRole("button", { name: "Update Booking Details" })).not.toBeInTheDocument();
    expect(within(section).queryByTestId("ward-patient-book-transport-btn")).not.toBeInTheDocument();
    // FLOW-15 (D-441 item 4): the CAD number and ETA change here; the rest stays cancel and rebook.
    expect(section).toHaveTextContent("The provider, CAD number and ETA can be changed here.");
    // A9-12 (Audit 9, 13 Nov 2026): the coordinator's page names its own Cancel transport control.
    expect(section).toHaveTextContent("For anything else, cancel transport under Destination, then book again.");
    expect(within(section).getByTestId("ward-patient-cad-number")).toHaveTextContent("CAD-84920");
  });

  it("changes the booked CAD number in place and lists the change on the record (FLOW-15, D-441)", async () => {
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <CurrentBookingPull movementId={"WF-004"} />
        <RecordTransportFixture />
        <PatientNowScreen initialExampleId="WF-004" />
      </WardFlowProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Record synthetic transport booking" }));
    openTransportSheet();
    const section = screen.getByTestId("ward-patient-transport-section");
    fireEvent.click(await within(section).findByTestId("ward-patient-transport-amend-open"));
    const cad = within(section).getByTestId("ward-patient-transport-amend-cad");
    expect(cad).toHaveValue("CAD-84920");
    fireEvent.change(cad, { target: { value: "CAD-84921" } });
    await act(async () => {
      fireEvent.click(within(section).getByTestId("ward-patient-transport-amend-save"));
    });
    expect(within(section).getByTestId("ward-patient-cad-number")).toHaveTextContent("CAD-84921");
    expect(within(section).getByTestId("ward-patient-transport-changes")).toHaveTextContent(
      "CAD number changed from CAD-84920 to CAD-84921",
    );
  });

  it("requires explicit provider and escort answers for a new booking", () => {
    const control = { calls: [] as WardFlowEvent[] };
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <CurrentBookingPull movementId={"WF-004"} />
        <ControlledCommands control={control}>
          <PatientNowScreen movementId="WF-004" />
        </ControlledCommands>
      </WardFlowProvider>,
    );
    openTransportSheet();
    fireEvent.click(screen.getByTestId("ward-patient-book-transport-btn"));
    const form = screen.getByTestId("ward-patient-transport-form");
    expect(within(form).getByTestId("ward-patient-select-provider")).toHaveValue("");
    expect(within(form).getByTestId("ward-patient-escort-nurse")).not.toBeChecked();
    expect(within(form).getByTestId("ward-patient-escort-no")).not.toBeChecked();
    // D-436 item 4 (FLOW-14): the legal answer starts from Legal now, one line with Change.
    expect(within(form).getByTestId("ward-patient-legal-from-record")).toHaveTextContent("From Legal now");
    fireEvent.change(within(form).getByTestId("ward-patient-input-cad"), { target: { value: "CAD-SYNTHETIC-7" } });
    pickEta(form);
    pressSave(form);
    // D-187 item 10 and D-189 item 9(e): no medical clearance is recorded, so the fit to travel reason
    // is asked, but it is not an answer left: the booking may save without one.
    expect(within(form).getByTestId("ward-patient-book-transport-left")).toHaveTextContent(
      "2 answers left: provider, escort answer",
    );
    answerLegalStatus(form);
    answerFitToTravelReason(form);
    expect(control.calls).toHaveLength(0);
    fireEvent.change(within(form).getByTestId("ward-patient-select-provider"), {
      target: { value: "Patient transport service" },
    });
    pressSave(form);
    expect(control.calls).toHaveLength(0);
    fireEvent.click(within(form).getByTestId("ward-patient-escort-no"));
    pressSave(form);
    expect(control.calls).toEqual([
      expect.objectContaining({ provider: "Patient transport service", escortRequired: false }),
    ]);
    expect(screen.queryByTestId("ward-patient-transport-form")).not.toBeInTheDocument();
  });

  it.each([false, true].flatMap((refuse) => [false, true].map((uncertain) => ({ refuse, uncertain }))))(
    "keeps the transport draft through recovery ($refuse, $uncertain)",
    async ({ refuse, uncertain }) => {
      const control = {
        calls: [] as WardFlowEvent[],
        deferred: true,
        uncertain,
        refuse,
        finish: undefined as (() => void) | undefined,
      };
      render(
        <WardFlowProvider initialNow={NOW_ANCHOR}>
          <CurrentBookingPull movementId={"WF-004"} />
          <ControlledCommands control={control}>
            <PatientNowScreen movementId="WF-004" />
          </ControlledCommands>
        </WardFlowProvider>,
      );
      openTransportSheet();
      fireEvent.click(screen.getByTestId("ward-patient-book-transport-btn"));
      const form = screen.getByTestId("ward-patient-transport-form");
      answerBookingFacts(form);
      fireEvent.change(within(form).getByTestId("ward-patient-input-cad"), { target: { value: "CAD-SYNTHETIC-7" } });
      const eta = pickEta(form);
      pressSave(form);
      pressSave(form);
      expect(control.calls).toHaveLength(1);
      await act(async () => {
        await Promise.resolve();
      });
      expect(form).toHaveAttribute("aria-busy", "true");
      expect(within(form).getByTestId("ward-patient-confirm-transport-btn")).toHaveAttribute("aria-disabled", "true");
      // The answers-left line at the top is a status too (redesign, Josh 31 Oct 2026), so the saving
      // line is found by its words and checked for its role.
      if (!uncertain)
        expect(
          within(screen.getByTestId("ward-patient-transport-section")).getByText(/Saving transport booking/),
        ).toHaveAttribute("role", "status");
      await act(async () => {
        control.finish!();
      });
      if (refuse) {
        expect(form).toBeInTheDocument();
        expect(within(form).getByTestId("ward-patient-input-cad")).toHaveValue("CAD-SYNTHETIC-7");
        expect(within(form).getByTestId("ward-patient-input-eta")).toHaveValue(eta);
        expect(within(form).getByTestId("ward-patient-select-provider")).toHaveValue("Patient transport service");
        expect(within(form).getByTestId("ward-patient-escort-no")).toBeChecked();
        expect(screen.getByRole("alert")).toHaveTextContent("no movement found");
        expect(within(form).getByTestId("ward-patient-confirm-transport-btn")).not.toHaveAttribute("aria-disabled");
      } else {
        expect(screen.queryByTestId("ward-patient-transport-form")).not.toBeInTheDocument();
        expect(screen.getByTestId("ward-patient-cad-number")).toHaveTextContent("CAD-SYNTHETIC-7");
      }
    },
  );

  it.each([false, true].flatMap((refuse) => [false, true].map((uncertain) => ({ refuse, uncertain }))))(
    "keeps the clearance draft through recovery ($refuse, $uncertain)",
    async ({ refuse, uncertain }) => {
      const control = {
        calls: [] as WardFlowEvent[],
        deferred: true,
        uncertain,
        refuse,
        finish: undefined as (() => void) | undefined,
      };
      render(
        <WardFlowProvider initialNow={NOW_ANCHOR}>
          <ControlledCommands control={control}>
            <PatientNowScreen movementId="WF-004" />
          </ControlledCommands>
        </WardFlowProvider>,
      );
      fireEvent.click(
        within(screen.getByTestId("ward-patient-gate-clearance")).getByRole("button", { name: /clearance/i }),
      );
      const dialog = screen.getByRole("dialog", { name: "Record treating-team medical clearance" });
      fireEvent.click(within(dialog).getByRole("radio", { name: "Medical clearance provided" }));
      fireEvent.click(within(dialog).getByRole("checkbox"));
      const save = within(dialog).getByRole("button", { name: "Save clearance outcome" });
      fireEvent.click(save);
      fireEvent.click(save);
      expect(control.calls).toHaveLength(1);
      await act(async () => {
        await Promise.resolve();
      });
      expect(save).toHaveAttribute("aria-disabled", "true");
      if (!uncertain) expect(within(dialog).getByRole("status")).toHaveTextContent("Saving clearance outcome");
      await act(async () => {
        control.finish!();
      });
      if (refuse) {
        expect(dialog).toBeInTheDocument();
        expect(within(dialog).getByRole("radio", { name: "Medical clearance provided" })).toBeChecked();
        expect(within(dialog).getByRole("checkbox")).toBeChecked();
        expect(within(dialog).getByRole("alert")).toHaveTextContent("Clearance was not recorded");
        expect(save).not.toHaveAttribute("aria-disabled", "true");
      } else
        expect(
          screen.queryByRole("dialog", { name: "Record treating-team medical clearance" }),
        ).not.toBeInTheDocument();
    },
  );

  it("names the day on a quoted ETA that falls on another day", () => {
    // A bare clock face would read as today, and past midnight it showed an hour above 23.
    const tomorrow = NOW_ANCHOR + 1440 + 30;
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <CurrentBookingPull movementId={"WF-004"} />
        <RecordTransportFixture estimatedAt={tomorrow} />
        <PatientNowScreen initialExampleId="WF-004" />
      </WardFlowProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Record synthetic transport booking" }));
    openTransportSheet();
    const eta = within(screen.getByTestId("ward-patient-transport-section")).getByTestId("ward-patient-transport-eta");
    expect(eta).toHaveTextContent(`${formatInstantWithDay(tomorrow, NOW_ANCHOR)} demo time`);
    expect(eta).toHaveTextContent(/ tomorrow demo time/);
  });

  it("does not offer a booking before a bed is accepted, so no booking can appear to succeed", () => {
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <PatientNowScreen initialExampleId="WF-009" />
      </WardFlowProvider>,
    );

    // Gate board: while a bed is still being found, transport says why. UX review 24 Oct 2026: Log
    // booking is greyed with its reason rather than repeating the Bed cell's Ask wards, and the
    // booking record is still not on Now at all.
    const gate = screen.getByTestId("ward-patient-gate-transport");
    expect(gate).toHaveTextContent("Not booked");
    expect(gate).toHaveTextContent("Needs an accepted bed");
    expect(within(gate).queryByRole("button", { name: /^Ask wards/ })).not.toBeInTheDocument();
    const logBooking = within(gate).getByRole("button", { name: "Record booking" });
    expect(logBooking).toHaveAttribute("aria-disabled", "true");
    fireEvent.click(logBooking);
    expect(screen.queryByRole("dialog", { name: "Destination and placement" })).not.toBeInTheDocument();
    expect(screen.queryByTestId("ward-patient-transport-section")).not.toBeInTheDocument();
    expect(screen.queryByTestId("ward-patient-transport-form")).not.toBeInTheDocument();
    expect(screen.queryByTestId("ward-patient-cad-number")).not.toBeInTheDocument();
  });
});

describe("37c: ward-to-ward escort not answered (a warning, never a block)", () => {
  const base = { sourceAdmissionId: "ADM-X", legalStatus: "Involuntary", transport: undefined } as const;

  it("warns for a not-voluntary ward-to-ward move with no live booking, or a booking with no answer", () => {
    expect(escortNotAnsweredOnWardMove(base as never)).toBe(true);
    expect(escortNotAnsweredOnWardMove({ ...base, transport: { cancelledAt: 5, escortRequired: true } } as never)).toBe(
      true,
    );
    expect(escortNotAnsweredOnWardMove({ ...base, transport: {} } as never)).toBe(true);
  });

  it("is silent when answered (including None), voluntary, not ward-to-ward, or legal status not recorded", () => {
    expect(escortNotAnsweredOnWardMove({ ...base, transport: { escortRequired: false } } as never)).toBe(false);
    expect(escortNotAnsweredOnWardMove({ ...base, transport: { escortRequired: true } } as never)).toBe(false);
    expect(escortNotAnsweredOnWardMove({ ...base, legalStatus: "Voluntary" } as never)).toBe(false);
    expect(escortNotAnsweredOnWardMove({ ...base, legalStatus: undefined } as never)).toBe(false);
    expect(escortNotAnsweredOnWardMove({ ...base, sourceAdmissionId: undefined } as never)).toBe(false);
  });

  it("shows the amber line on the patient page and still offers Record booking", () => {
    function WardMove({ children }: { children: ReactNode }) {
      const flow = useWardFlow();
      const movements = flow.movements.map((movement) =>
        movement.id === "WF-004"
          ? { ...movement, sourceAdmissionId: "ADM-SYNTHETIC", legalStatus: "Involuntary inpatient" as const }
          : movement,
      );
      return <WardFlowOverride value={{ ...flow, movements }}>{children}</WardFlowOverride>;
    }
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <WardMove>
          <PatientNowScreen initialExampleId="WF-004" />
        </WardMove>
      </WardFlowProvider>,
    );
    openTransportSheet();
    const section = screen.getByTestId("ward-patient-transport-section");
    expect(within(section).getByTestId("ward-patient-escort-not-answered")).toHaveTextContent("Escort not answered");
    expect(within(section).getByTestId("ward-patient-book-transport-btn")).toBeEnabled();
  });
});
