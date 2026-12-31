import "@testing-library/jest-dom/vitest";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  BLANK_TRANSPORT_BOOKING,
  TransportBookingForm,
  etaPresetAnswers,
  transportBookingSubmission,
  transportBookingTestId,
  type TransportBookingSubmission,
} from "@/components/ward-management/transport/transport-booking-form";
import { MINUTES_PER_DAY } from "@/components/ward-management/ward-clock";
import type { Movement, TransportExceptionReason } from "@/components/ward-management/ward-model";
import type { TransportBookingAnswers } from "@/components/ward-management/ward-transport-checks";
import { setDeskRole } from "@/components/ward-management/ward-role-gate";
import { chooseTransportLegal } from "./helpers/transport-legal-choice";

/*
 * A34 (26 Oct 2026): one transport booking form for the ED, community, patient page and transit
 * deck. These pin the rules every screen now shares, on synthetic records only.
 *
 * Josh, 31 Oct 2026 (yes): the form starts with nothing chosen, neither Today nor Tomorrow.
 * D-436 item 4 (FLOW-14, Josh 13 Dec 2026): the legal answer starts from Legal now, one line with
 * Change; with no status on record neither legal answer is chosen.
 */

afterEach(cleanup);

const NOW = 3 * MINUTES_PER_DAY + 10 * 60 + 42;
// D-187 item 10: cleared, so these tests pin the other answers; an uncleared booking asks for a
// reason (tests/ward-clinical-d189-transport-legal-fit-to-travel.dom.test.tsx).
const INVOLUNTARY: Pick<Movement, "legalStatus" | "legalForm" | "pullExpiresAt" | "medicalClearance"> = {
  legalStatus: "Involuntary inpatient",
  legalForm: undefined,
  pullExpiresAt: NOW + 60,
  medicalClearance: { cleared: true, at: NOW - 30 },
};

function Harness({
  record,
  onSubmit,
  now = NOW,
}: {
  record: Pick<Movement, "legalStatus" | "legalForm" | "pullExpiresAt" | "medicalClearance"> | undefined;
  onSubmit: (booking: TransportBookingSubmission) => void;
  now?: number;
}) {
  const [answers, setAnswers] = useState<TransportBookingAnswers>(BLANK_TRANSPORT_BOOKING);
  const [reason, setReason] = useState<TransportExceptionReason | "">("");
  return (
    <TransportBookingForm
      answers={answers}
      onAnswers={setAnswers}
      legalReason={reason}
      onLegalReason={setReason}
      record={record}
      patientName="Synthetic Person"
      now={now}
      testIds={{ prefix: "t", suffix: "WF-1" }}
      onSubmit={onSubmit}
    />
  );
}

const id = (part: Parameters<typeof transportBookingTestId>[1], option?: string) =>
  transportBookingTestId({ prefix: "t", suffix: "WF-1" }, part, option);

function answerTheCall() {
  fireEvent.change(screen.getByTestId(id("provider")), { target: { value: "Ambulance (St John)" } });
  fireEvent.click(screen.getByTestId(id("escort", "no")));
  fireEvent.change(screen.getByTestId(id("cad")), { target: { value: "CAD-48213" } });
  fireEvent.change(screen.getByTestId(id("time")), { target: { value: "11:15" } });
  chooseTransportLegal(id("legal", "involuntary"));
}

describe("the one transport booking form", () => {
  it("starts with nothing chosen but the legal answer, which reads from Legal now with Change", () => {
    render(<Harness record={INVOLUNTARY} onSubmit={vi.fn()} />);
    expect(screen.getByTestId(id("legal", "from-record"))).toHaveTextContent(
      "InvoluntaryFrom Legal now: Involuntary inpatient.Change",
    );
    expect(screen.queryByTestId(id("legal", "involuntary"))).toBeNull();
    // Item 44 (30 Nov 2026 rulings): the day is worked out from the time, so nothing is asked yet.
    expect(screen.queryByTestId(id("day", "today"))).toBeNull();
    expect(screen.getByTestId(id("day", "worked-out"))).toHaveTextContent("Worked out from the time");
    for (const preset of within(screen.getByTestId(id("presets"))).getAllByRole("button")) {
      expect(preset).toHaveAttribute("aria-pressed", "false");
    }
    expect(screen.getByTestId(id("escort", "nurse"))).not.toBeChecked();
    expect(screen.getByTestId(id("escort", "no"))).not.toBeChecked();
    expect(screen.getByTestId(id("provider"))).toHaveValue("");
    expect(screen.getByTestId(id("cad"))).toHaveValue("");
    expect(screen.getByTestId(id("time"))).toHaveValue("");
    // The answers left sit at the top of the form, announced as they change.
    const left = screen.getByTestId(id("left"));
    expect(left).toHaveAttribute("role", "status");
    // W32 (Josh's card 3, 5 Nov 2026): a blank estimated time warns and never blocks, so it is not
    // one of the answers left; the day is asked once a time is typed.
    expect(left).toHaveTextContent("2 answers left: provider, escort answer");
    expect(left.parentElement?.firstElementChild).toBe(left);
    // Audit three #37: one status line at a time, so the estimated-time warning waits until the
    // required answers are given (it is asserted after answering in the cases below).
    expect(screen.queryByTestId(`${id("left")}-warnings`)).not.toBeInTheDocument();
    expect(screen.getByTestId(id("confirm"))).toHaveAccessibleDescription(/choose who is collecting the patient/i);
  });

  it("says the transfer is paused, not 'Check them, then save', when not medically cleared (16 Nov walk)", () => {
    const onSubmit = vi.fn();
    render(
      <Harness record={{ ...INVOLUNTARY, medicalClearance: { cleared: false, at: NOW - 30 } }} onSubmit={onSubmit} />,
    );
    fireEvent.change(screen.getByTestId(id("provider")), { target: { value: "Ambulance (St John)" } });
    fireEvent.click(screen.getByTestId(id("escort", "no")));
    chooseTransportLegal(id("legal", "involuntary"));
    const left = screen.getByTestId(id("left"));
    expect(left).toHaveTextContent("Transfer paused: not medically cleared. Booking waits for re-clearance.");
    expect(left).not.toHaveTextContent("Check them, then save");
    fireEvent.click(screen.getByTestId(id("confirm")));
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("saves with a blank estimated time, with the warning in view (W32)", () => {
    const onSubmit = vi.fn();
    render(<Harness record={INVOLUNTARY} onSubmit={onSubmit} />);
    fireEvent.change(screen.getByTestId(id("provider")), { target: { value: "Ambulance (St John)" } });
    fireEvent.click(screen.getByTestId(id("escort", "no")));
    chooseTransportLegal(id("legal", "involuntary"));
    expect(screen.getByTestId(id("time"))).toHaveValue("");
    expect(screen.getByTestId(id("left"))).toHaveTextContent("Every required answer given. Check them, then save.");
    expect(screen.getByTestId(`${id("left")}-warnings`)).toHaveTextContent("Not recorded: estimated arrival.");
    fireEvent.click(screen.getByTestId(id("confirm")));
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit.mock.calls[0]![0]).not.toHaveProperty("estimatedAt");
  });

  // Item 44 (30 Nov 2026 rulings): a time still to come today is today, with nothing asked.
  it("works the day out as Today for a time still to come, and books it today", () => {
    const onSubmit = vi.fn();
    render(<Harness record={INVOLUNTARY} onSubmit={onSubmit} />);
    answerTheCall();
    expect(screen.queryByTestId(id("day", "today"))).toBeNull();
    expect(screen.getByTestId(id("day", "worked-out"))).toHaveTextContent("Today");
    expect(screen.getByTestId(id("left"))).toHaveTextContent("Every required answer given. Check them, then save.");
    fireEvent.click(screen.getByTestId(id("confirm")));
    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ estimatedAt: 3 * MINUTES_PER_DAY + 11 * 60 + 15 }));
  });

  it("asks for the day only once the time has passed today, with nothing chosen, and its link moves to Today", () => {
    render(<Harness record={INVOLUNTARY} onSubmit={vi.fn()} />);
    fireEvent.change(screen.getByTestId(id("provider")), { target: { value: "Ward escort" } });
    fireEvent.change(screen.getByTestId(id("time")), { target: { value: "09:15" } });
    expect(screen.getByTestId(id("day", "today"))).not.toBeChecked();
    expect(screen.getByTestId(id("day", "tomorrow"))).not.toBeChecked();
    const left = screen.getByTestId(id("left"));
    expect(left).toHaveTextContent("2 answers left: today or tomorrow, escort answer");
    fireEvent.click(within(left).getByRole("button", { name: "Go to today or tomorrow" }));
    expect(screen.getByTestId(id("day", "today"))).toHaveFocus();
  });

  it("keeps the Go to link out of the Tab run so the provider is the first stop (K5)", () => {
    render(<Harness record={INVOLUNTARY} onSubmit={vi.fn()} />);
    const goTo = within(screen.getByTestId(id("left"))).getByRole("button", { name: /^Go to / });
    expect(goTo).toHaveAttribute("tabindex", "-1");
  });

  it("names the person once around it, says Escort, and puts Cancel before Save", () => {
    const onCancel = vi.fn();
    render(
      <TransportBookingForm
        answers={BLANK_TRANSPORT_BOOKING}
        onAnswers={vi.fn()}
        legalReason=""
        onLegalReason={vi.fn()}
        record={INVOLUNTARY}
        patientName="PERSON, Synthetic"
        now={NOW}
        testIds={{ prefix: "t", suffix: "WF-1" }}
        onSubmit={vi.fn()}
        onCancel={onCancel}
      />,
    );
    expect(screen.getByLabelText("Who is collecting")).toBe(screen.getByTestId(id("provider")));
    const escort = within(screen.getByTestId(id("escort"))).getByText("Escort", { exact: false });
    expect(escort.textContent).toBe("Escort For PERSON, Synthetic.");
    const cancel = screen.getByTestId(id("cancel"));
    const save = screen.getByTestId(id("confirm"));
    expect(cancel.compareDocumentPosition(save) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    fireEvent.click(cancel);
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it("opens the two legal choices on Change, with Legal now's answer ticked and focused (D-436 item 4)", async () => {
    const onAnswers = vi.fn();
    render(
      <TransportBookingForm
        answers={BLANK_TRANSPORT_BOOKING}
        onAnswers={onAnswers}
        legalReason=""
        onLegalReason={vi.fn()}
        record={INVOLUNTARY}
        patientName="Synthetic Person"
        now={NOW}
        testIds={{ prefix: "t", suffix: "WF-1" }}
        onSubmit={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByTestId(id("legal", "change")));
    expect(screen.queryByTestId(id("legal", "from-record"))).toBeNull();
    expect(screen.getByTestId(id("legal", "involuntary"))).toBeChecked();
    expect(screen.getByTestId(id("legal"))).toHaveTextContent("Legal now: Involuntary inpatient.");
    await new Promise((resolve) => window.requestAnimationFrame(resolve));
    expect(screen.getByTestId(id("legal", "involuntary"))).toHaveFocus();
    // Worked out, never written into the host's draft, so an untouched booking is not unsaved work.
    expect(onAnswers).not.toHaveBeenCalled();
  });

  it("leaves legal status blank when the record holds none", () => {
    // Older records can arrive without a status, which is what `legalNowTransportStatus` guards.
    const noStatus = { legalForm: undefined } as unknown as Pick<Movement, "legalStatus" | "legalForm">;
    render(<Harness record={noStatus} onSubmit={vi.fn()} />);
    expect(screen.getByTestId(id("legal", "involuntary"))).not.toBeChecked();
    expect(screen.getByTestId(id("legal", "voluntary"))).not.toBeChecked();
    expect(screen.getByTestId(id("left"))).toHaveTextContent("legal status");
  });

  it("books once every answer is in, with exactly the fields BOOK_TRANSPORT takes", () => {
    const onSubmit = vi.fn();
    render(<Harness record={INVOLUNTARY} onSubmit={onSubmit} />);
    fireEvent.click(screen.getByTestId(id("confirm")));
    expect(onSubmit).not.toHaveBeenCalled();
    answerTheCall();
    fireEvent.click(screen.getByTestId(id("confirm")));
    expect(onSubmit).toHaveBeenCalledWith({
      provider: "Ambulance (St John)",
      escortRequired: false,
      cadNumber: "CAD-48213",
      transportLegalStatus: "involuntary",
      estimatedAt: 3 * MINUTES_PER_DAY + 11 * 60 + 15,
    });
  });

  it("asks why when the status differs from Legal now, and records the reason as the exception", () => {
    const onSubmit = vi.fn();
    render(<Harness record={INVOLUNTARY} onSubmit={onSubmit} />);
    answerTheCall();
    chooseTransportLegal(id("legal", "voluntary"));
    fireEvent.click(screen.getByTestId(id("confirm")));
    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByTestId(id("left"))).toHaveTextContent("1 answer left: reason it differs");
    expect(screen.getByTestId(id("legal-reason"))).toHaveFocus();
    fireEvent.change(screen.getByTestId(id("legal-reason")), { target: { value: "paper_sighted" } });
    fireEvent.click(screen.getByTestId(id("confirm")));
    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({
        transportLegalStatus: "voluntary",
        exception: { gaps: ["legal_status_differs"], reason: "paper_sighted" },
      }),
    );
  });

  it("refuses a placeholder CAD number beside the field", () => {
    const onSubmit = vi.fn();
    render(<Harness record={INVOLUNTARY} onSubmit={onSubmit} />);
    answerTheCall();
    fireEvent.change(screen.getByTestId(id("cad")), { target: { value: "TBC" } });
    expect(screen.getByTestId(id("cad-problem"))).toHaveTextContent(/placeholder/);
    fireEvent.click(screen.getByTestId(id("confirm")));
    expect(onSubmit).not.toHaveBeenCalled();
  });

  // Untested-537 INV-A11-029: an impossible typed time says so under the box, like the form dates.
  it("says under the box when the typed estimated time is not a real time", () => {
    const onSubmit = vi.fn();
    render(<Harness record={INVOLUNTARY} onSubmit={onSubmit} />);
    answerTheCall();
    expect(screen.queryByTestId(id("time-problem"))).toBeNull();
    fireEvent.change(screen.getByTestId(id("time")), { target: { value: "99:99" } });
    expect(screen.getByTestId(id("time-problem"))).toHaveTextContent(
      "99:99 is not a clock time. Type it like 2:40 pm or 14:40.",
    );
    expect(screen.getByTestId(id("time"))).toHaveAttribute("aria-invalid", "true");
    fireEvent.click(screen.getByTestId(id("confirm")));
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("does not submit on Enter from inside a field", () => {
    const onSubmit = vi.fn();
    render(<Harness record={INVOLUNTARY} onSubmit={onSubmit} />);
    answerTheCall();
    fireEvent.keyDown(screen.getByTestId(id("cad")), { key: "Enter" });
    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByTestId(id("cad")).closest("form")).toBeNull();
  });

  it("quick times fill the time and the day, and warn when the bed hold ends first", () => {
    render(<Harness record={INVOLUNTARY} onSubmit={vi.fn()} />);
    fireEvent.click(within(screen.getByTestId(id("presets"))).getByRole("button", { name: "+1 h" }));
    expect(screen.getByTestId(id("time"))).toHaveValue("11:42");
    expect(screen.getByTestId(id("day", "worked-out"))).toHaveTextContent("Today");
    expect(screen.queryByTestId(id("hold"))).toBeNull();
    fireEvent.change(screen.getByTestId(id("time")), { target: { value: "12:30" } });
    expect(screen.getByTestId(id("hold"))).toHaveTextContent("Arrives after the pull time limit ends at 11:42");
  });

  it("tells a desk that may extend the pull to, and tells the ED who can (FE-32)", () => {
    render(<Harness record={INVOLUNTARY} onSubmit={vi.fn()} />);
    fireEvent.change(screen.getByTestId(id("time")), { target: { value: "12:30" } });
    expect(screen.getByTestId(id("hold"))).toHaveTextContent(/Extend the pull or rebook\.$/);
    act(() => setDeskRole("ed", ""));
    try {
      expect(screen.getByTestId(id("hold"))).toHaveTextContent(
        /Ask the ward or bed coordinator to extend the pull, or rebook\.$/,
      );
    } finally {
      act(() => setDeskRole("coordinator", ""));
    }
  });

  it("asks for the arrival at the ward, so a pick-up time is not typed (FE-04)", () => {
    render(<Harness record={INVOLUNTARY} onSubmit={vi.fn()} />);
    expect(screen.getByLabelText(/^Estimated arrival at the ward/)).toBe(screen.getByTestId(id("time")));
  });

  it("a quick time past midnight is tomorrow", () => {
    const lateNow = 3 * MINUTES_PER_DAY + 23 * 60 + 50;
    expect(etaPresetAnswers(lateNow, 30)).toEqual({ estimatedTime: "00:20", estimatedDay: "tomorrow" });
    expect(etaPresetAnswers(lateNow, 0)).toEqual({ estimatedTime: "23:50", estimatedDay: "today" });
  });

  it("advises only above 90 minutes and still submits the recorded ETA", () => {
    const onSubmit = vi.fn();
    render(<Harness record={INVOLUNTARY} onSubmit={onSubmit} />);
    answerTheCall();
    const time = screen.getByTestId(id("time"));
    const advisory = /Estimated arrival is more than 90 minutes away/i;
    fireEvent.change(time, { target: { value: "12:12" } });
    expect(screen.queryByText(advisory)).toBeNull();
    fireEvent.change(time, { target: { value: "12:13" } });
    expect(screen.getByText(advisory)).toBeVisible();
    fireEvent.click(screen.getByTestId(id("confirm")));
    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ estimatedAt: NOW + 91 }));
  });

  it("the submission rule matches the form", () => {
    const answers: TransportBookingAnswers = {
      provider: "Patient transport service",
      escortRequired: true,
      cadNumber: " CAD-1 ",
      transportLegalStatus: "voluntary",
      estimatedTime: "0930",
      estimatedDay: "tomorrow",
    };
    expect(transportBookingSubmission(answers, "", INVOLUNTARY, NOW)).toBeUndefined();
    expect(transportBookingSubmission(answers, "urgent_to_follow", INVOLUNTARY, NOW)).toMatchObject({
      cadNumber: "CAD-1",
      estimatedAt: 4 * MINUTES_PER_DAY + 9 * 60 + 30,
      exception: { reason: "urgent_to_follow" },
    });
  });

  it("keeps the CAD box for a ward escort or a family member, but books without one", () => {
    const onSubmit = vi.fn();
    render(<Harness record={INVOLUNTARY} onSubmit={onSubmit} />);
    fireEvent.change(screen.getByTestId(id("provider")), { target: { value: "Ward escort" } });
    expect(screen.getByTestId(id("cad"))).toHaveValue("");
    fireEvent.click(screen.getByTestId(id("escort", "nurse")));
    fireEvent.change(screen.getByTestId(id("time")), { target: { value: "11:15" } });
    chooseTransportLegal(id("legal", "involuntary"));
    expect(screen.getByTestId(id("left"))).toHaveTextContent("Every required answer given. Check them, then save.");
    fireEvent.click(screen.getByTestId(id("confirm")));
    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ provider: "Ward escort", cadNumber: "" }));
  });

  it("books St John with a blank CAD as CAD to follow, with the warning in view", () => {
    // CAD to follow (Josh, 27 Oct 2026): the CAD box stays, warns, and never blocks Save.
    const onSubmit = vi.fn();
    render(<Harness record={INVOLUNTARY} onSubmit={onSubmit} />);
    fireEvent.change(screen.getByTestId(id("provider")), { target: { value: "Ambulance (St John)" } });
    fireEvent.click(screen.getByTestId(id("escort", "nurse")));
    fireEvent.change(screen.getByTestId(id("time")), { target: { value: "11:15" } });
    chooseTransportLegal(id("legal", "involuntary"));
    expect(screen.getByTestId(id("cad"))).toHaveValue("");
    expect(screen.getByTestId(id("cad-to-follow"))).toHaveTextContent("CAD to follow");
    expect(screen.getByTestId(id("left"))).toHaveTextContent("Every required answer given. Check them, then save.");
    fireEvent.click(screen.getByTestId(id("confirm")));
    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ provider: "Ambulance (St John)", cadNumber: "" }));
  });

  it("keeps a CAD number typed for a family member, and still refuses a placeholder", () => {
    const onSubmit = vi.fn();
    render(<Harness record={INVOLUNTARY} onSubmit={onSubmit} />);
    fireEvent.change(screen.getByTestId(id("provider")), { target: { value: "Family or carer" } });
    fireEvent.click(screen.getByTestId(id("escort", "no")));
    fireEvent.change(screen.getByTestId(id("time")), { target: { value: "11:15" } });
    chooseTransportLegal(id("legal", "involuntary"));
    fireEvent.change(screen.getByTestId(id("cad")), { target: { value: "TBC" } });
    fireEvent.click(screen.getByTestId(id("confirm")));
    expect(onSubmit).not.toHaveBeenCalled();
    fireEvent.change(screen.getByTestId(id("cad")), { target: { value: " CAD-77 " } });
    fireEvent.click(screen.getByTestId(id("confirm")));
    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({ provider: "Family or carer", cadNumber: "CAD-77" }),
    );
  });

  it("Save pressed early moves to the first answer still to give", () => {
    const onSubmit = vi.fn();
    render(<Harness record={INVOLUNTARY} onSubmit={onSubmit} />);
    fireEvent.click(screen.getByTestId(id("confirm")));
    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByTestId(id("provider"))).toHaveFocus();
  });
});

describe("a lapsed pull (Josh, 5 Dec 2026)", () => {
  const LAPSED = { ...INVOLUNTARY, pullExpiresAt: NOW - 30 };

  it("asks for a bed-still-held tick before recording, then books with that confirmation", () => {
    const onSubmit = vi.fn();
    render(<Harness record={LAPSED} onSubmit={onSubmit} />);
    answerTheCall();
    expect(screen.getByTestId(id("hold-confirm"))).toHaveTextContent("The pull time limit has passed");
    fireEvent.click(screen.getByTestId(id("confirm")));
    expect(onSubmit).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("checkbox", { name: /bed is still held/ }));
    fireEvent.click(screen.getByTestId(id("confirm")));
    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ bedStillHeldConfirmed: true }));
  });

  it("shows no tick and sends no confirmation while the pull is current", () => {
    const onSubmit = vi.fn();
    render(<Harness record={INVOLUNTARY} onSubmit={onSubmit} />);
    answerTheCall();
    expect(screen.queryByTestId(id("hold-confirm"))).toBeNull();
    fireEvent.click(screen.getByTestId(id("confirm")));
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit.mock.calls[0]![0]).not.toHaveProperty("bedStillHeldConfirmed");
  });
});

describe("D-332 item 7: a security escort ticked on the referral shows beside the escort question", () => {
  const escort = () => within(screen.getByTestId(id("escort", "no")).closest("fieldset")!);

  it("says so in words, and chooses no answer", () => {
    const flagged = { ...INVOLUNTARY, collectionRiskFlags: ["securityEscort"] };
    render(<Harness record={flagged} onSubmit={vi.fn()} />);
    expect(escort().getByTestId(id("escort", "flag"))).toHaveTextContent(
      /security escort \(ticked on the referral\)$/iu,
    );
    for (const answer of escort().getAllByRole("radio")) expect(answer).not.toBeChecked();
  });

  it("says nothing when it was not ticked", () => {
    render(<Harness record={INVOLUNTARY} onSubmit={vi.fn()} />);
    expect(screen.queryByTestId(id("escort", "flag"))).toBeNull();
  });
});
