import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { WardFlowProvider, useWardFlow } from "@/components/ward-management/ward-flow-provider";
import { WardReferralDrawer } from "@/components/ward-management/referrals/ward-referral-drawer";
import { ReferralBoard } from "@/components/ward-management/referrals/referral-board";
import { WardReferralInbox } from "@/components/ward-management/referrals/ward-referral-inbox";
import {
  discardReferralDraft,
  forgetReferrerContact,
  readLastReferrerContact,
  rememberReferrerContact,
} from "@/components/ward-management/referrals/referral-draft-store";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import { chooseSampleReferralPerson } from "./helpers/referral-drawer-person";
import { typeDate } from "./helpers/type-date-time";
import { ConfirmHost } from "@/components/wf";

/** The age band worked out from a date of birth shows as text with Change; open it to reach the select. */
function openAgeBand() {
  const change = screen.queryByRole("button", { name: "Change age band" });
  if (change) fireEvent.click(change);
  return screen.getByLabelText("Age band");
}

vi.mock("next/link", () => ({
  default: ({ children, href, ...rest }: { children: ReactNode; href: string }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

// The slide-out autosaves its draft to tab memory, and an unmount keeps a pending change, so each
// journey unmounts and then drops the draft to start the next one clean.
afterEach(() => {
  cleanup();
  discardReferralDraft();
});

function Probe() {
  const { referrals, rejections } = useWardFlow();
  return (
    <>
      <output data-testid="submitted-count">{referrals.filter((referral) => referral.intake).length}</output>
      <output data-testid="referral-errors">{rejections.map((rejection) => rejection.reason).join(";")}</output>
    </>
  );
}

function setup(withBoard = false) {
  const view = render(
    <WardFlowProvider initialNow={NOW_ANCHOR}>
      <WardReferralDrawer onClose={vi.fn()} />
      <WardReferralInbox unitId="rph-adult-secure" />
      {withBoard && <ReferralBoard />}
      <Probe />
    </WardFlowProvider>,
  );
  // Opened plainly the sheet starts on nobody (A2-3); these cases walk step 1 for WF-009's person.
  chooseSampleReferralPerson();
  return view;
}
function tab(name: string) {
  fireEvent.click(within(screen.getByRole("group", { name: "Referral sections" })).getByRole("button", { name }));
}
function next(name: string) {
  fireEvent.click(screen.getAllByRole("button", { name }).at(-1)!);
}
/** D-436 item 8: the catchment the address gives is one confirmed line; Change opens its fields. */
function changeCatchment() {
  const line = screen.queryByTestId("ward-referral-catchment-line");
  if (line) fireEvent.click(within(line).getByRole("button", { name: "Change" }));
}
function confirmCatchment() {
  changeCatchment();
  fireEvent.change(screen.getByLabelText("Patient suburb"), { target: { value: "Perth" } });
  fireEvent.change(screen.getByLabelText("Community team"), { target: { value: "Inner City Clinic" } });
  fireEvent.change(screen.getByLabelText("Home region"), { target: { value: "Perth Metropolitan" } });
  fireEvent.change(screen.getByLabelText("Service area"), { target: { value: "East Metro" } });
  fireEvent.click(screen.getByRole("button", { name: "Confirm catchment" }));
}
function answer(label: string, answer: string) {
  fireEvent.click(within(screen.getByRole("group", { name: label })).getByLabelText(answer));
}

describe("approved four-tab referral drawer journey", () => {
  it("warns on an unconfirmed catchment and places the story in Referral, documents in Documentation", () => {
    setup();
    // D-436 item 8 (V3-13): the address on the record gives the catchment on one line. D-446 (Josh,
    // 14 Dec 2026): a suburb matched only through the unchecked clinic map is suggested, not confirmed.
    expect(screen.getByTestId("ward-referral-catchment-line")).toHaveTextContent("· suggested");
    // Change opens the fields and leaves the catchment unconfirmed, which is the case pinned here.
    changeCatchment();
    // v6 (ReferralDrawer.webp): the footer always offers "Next"; it checks the patient step when pressed.
    expect(screen.getByRole("button", { name: "Next" })).toBeInTheDocument();
    tab("Wards");
    fireEvent.click(screen.getByRole("button", { name: "Review and send" }));
    // FORM-REF (Josh, 5 Nov 2026): the catchment warns in Before you send and never stops Send.
    expect(screen.getByRole("alert")).not.toHaveTextContent("catchment");
    expect(screen.getByTestId("ward-referral-send-warnings")).toHaveTextContent("Not recorded: catchment");
    tab("Patient");
    confirmCatchment();
    next("Next");
    // The story sits in the "More clinical detail" fold, closed until something is in it.
    fireEvent.click(within(screen.getByTestId("ward-referral-fold-clinical")).getByText("More clinical detail"));
    expect(screen.getByLabelText(/Patient story/)).toBeVisible();
    expect(screen.queryByRole("heading", { name: "Medical clearance" })).not.toBeInTheDocument();
    expect(screen.queryByText(/Mental State Examination/)).not.toBeInTheDocument();
    tab("Clearance");
    expect(screen.getByRole("group", { name: "Has the patient been medically cleared?" })).toBeVisible();
    expect(screen.queryByRole("textbox", { name: /Patient story/ })).not.toBeInTheDocument();
  });

  it("does not attribute a manually selected catchment to the suburb", () => {
    setup();
    changeCatchment();
    fireEvent.change(screen.getByLabelText("Patient suburb"), { target: { value: "Perth" } });
    fireEvent.change(screen.getByLabelText("Community team"), { target: { value: "Midland" } });
    fireEvent.change(screen.getByLabelText("Home region"), { target: { value: "Perth Metropolitan" } });
    fireEvent.click(screen.getByRole("button", { name: "Confirm catchment" }));

    const summary = screen.getByTestId("ward-referral-suburb-note");
    expect(summary).toHaveTextContent("Catchment: Midland · confirmed");
    expect(summary).not.toHaveTextContent("from Perth");
  });

  it("says a ward's intake note on its row, as the Shortlist does (R2-1-5)", () => {
    setup();
    changeCatchment();
    tab("Wards");
    expect(screen.getAllByTestId(/^ward-intake-note-/u)[0]).toHaveTextContent(/Limiting intake: |Tonight: /u);
  });

  it("marks the wards of the confirmed catchment Local and leaves the order alone (REG-131)", () => {
    setup();
    const names = () =>
      within(screen.getByRole("list", { name: "Destinations" }))
        .getAllByRole("listitem")
        .map((row) => row.querySelector("strong")!.textContent);
    changeCatchment();
    tab("Wards");
    const before = names();
    expect(screen.queryByText("Local")).not.toBeInTheDocument();
    tab("Patient");
    confirmCatchment();
    tab("Wards");
    expect(names()).toEqual(before);
    const rows = within(screen.getByRole("list", { name: "Destinations" })).getAllByRole("listitem");
    const local = rows.filter((row) => within(row).queryByText("Local"));
    expect(local.length).toBeGreaterThan(0);
    for (const row of local) expect(row).not.toHaveTextContent("Outside catchment");
    for (const row of rows) if (!local.includes(row)) expect(row).toHaveTextContent("Outside catchment");
  });

  it("keeps draft text through tabs and clears patient-specific catchment and documentation on switching patient", async () => {
    setup();
    render(<ConfirmHost />);
    confirmCatchment();
    tab("Referral");
    fireEvent.click(screen.getByTestId("ward-referral-no-known-risks"));
    fireEvent.change(screen.getByLabelText(/Patient story/), { target: { value: "Synthetic story retained" } });
    tab("Clearance");
    answer("Has the patient been medically cleared?", "No");
    fireEvent.change(screen.getByLabelText("Contact name"), { target: { value: "Demo Doctor" } });
    tab("Referral");
    expect(screen.getByLabelText(/Patient story/)).toHaveValue("Synthetic story retained");
    tab("Patient");
    fireEvent.click(screen.getByRole("button", { name: "Change patient" }));
    const results = screen.getByRole("listbox");
    fireEvent.click(within(results).getAllByRole("option")[1]);
    const confirmation = await screen.findByRole("alertdialog", { name: "Change patient?" });
    fireEvent.click(within(confirmation).getByRole("button", { name: "Discard and change patient" }));
    await waitFor(() => expect(confirmation).not.toBeInTheDocument());
    // PJ-24: the next person's region comes from their own record with a check note, so the catchment is
    // one line still to accept, never the last person's confirmed one.
    const line = screen.getByTestId("ward-referral-catchment-line");
    expect(line).toHaveTextContent("· suggested");
    expect(line).toHaveTextContent(/Home region .+\. From .+\. Check it\./);
    expect(line).not.toHaveTextContent("Inner City Clinic");
    tab("Referral");
    expect(screen.getByLabelText(/Patient story/)).toHaveValue("");
    tab("Clearance");
    expect(
      within(screen.getByRole("group", { name: "Has the patient been medically cleared?" })).getByLabelText("No"),
    ).not.toBeChecked();
  });

  it("uploads actual charts, opens contact confirmation without dispatching, then sends once to selected inboxes", async () => {
    setup(true);
    confirmCatchment();
    next("Next");
    fireEvent.click(screen.getByRole("button", { name: "Emergency" }));
    fireEvent.change(screen.getByLabelText("Referring emergency department"), { target: { value: "RPH" } });
    fireEvent.click(screen.getByTestId("ward-referral-no-known-risks"));
    fireEvent.change(screen.getByLabelText(/Patient story/), {
      target: { value: "Synthetic patient story for inbox review" },
    });
    next("Next");
    answer("Has the patient been medically cleared?", "No");
    typeDate(screen.getByLabelText("Expected clearance"), "2026-10-07T18:00");
    fireEvent.change(screen.getByLabelText("Contact name"), { target: { value: "Demo Doctor" } });
    fireEvent.change(screen.getByLabelText("Contact phone"), { target: { value: "0412345678" } });
    answer("Triage and RAMP completed", "Yes");
    answer("Anything else to attach?", "No");
    for (const label of ["Medication chart", "Observation chart"]) {
      fireEvent.change(screen.getByLabelText(label, { selector: 'input[type="file"]' }), {
        target: { files: [new File(["%PDF-1.7\nSynthetic demo chart"], `${label}.pdf`, { type: "application/pdf" })] },
      });
    }
    await waitFor(() => expect(screen.getAllByRole("button", { name: "Replace" })).toHaveLength(2), {
      timeout: 10_000,
    });
    next("Next");
    const locations = screen.getByRole("list", { name: "Destinations" });
    const first = within(locations).getByRole("checkbox", { name: /Dabakarn/ });
    fireEvent.click(first);
    // Mock-up R5: the optional arrival fields fold behind one link.
    fireEvent.click(screen.getByTestId("ward-referral-arrival-fields-open"));
    expect(screen.getByLabelText("Arrival, demo time")).toBeVisible();
    // The seeded referrals already carry authored intakes, so count from that baseline.
    const baseline = Number(screen.getByTestId("submitted-count").textContent);
    fireEvent.click(screen.getByRole("button", { name: "Review and send" }));
    expect(screen.getByRole("heading", { name: "Confirm and send" })).toBeVisible();
    expect(screen.getByTestId("submitted-count")).toHaveTextContent(String(baseline));
    // Mock-up R6: a contact that matches the profile is one line; Change opens the five boxes.
    const contactLine = screen.queryByTestId("ward-referral-contact-line");
    if (contactLine) fireEvent.click(within(contactLine).getByRole("button", { name: "Change" }));
    fireEvent.change(screen.getByLabelText("Your name"), { target: { value: "Demo Sender" } });
    fireEvent.change(screen.getByLabelText("Email address"), { target: { value: "sender@example.com" } });
    fireEvent.change(screen.getByLabelText("Phone number"), { target: { value: "0412345678" } });
    fireEvent.change(screen.getByLabelText("Your role"), { target: { value: "Nurse" } });
    fireEvent.change(screen.getByLabelText("Location or service"), { target: { value: "Royal Perth ED" } });
    fireEvent.submit(document.getElementById("referralConfirmForm")!);
    await waitFor(() => expect(screen.getByRole("heading", { name: "Referral sent" })).toBeVisible());
    expect(screen.getByTestId("submitted-count")).toHaveTextContent(String(baseline + 1));
    expect(screen.getByTestId("referral-errors")).toBeEmptyDOMElement();
    // A2-6: the details sent are kept in tab memory for the next referral, never browser storage.
    expect(readLastReferrerContact()).toMatchObject({ name: "Demo Sender", role: "Nurse" });
    forgetReferrerContact();
    expect(JSON.stringify(sessionStorage)).not.toContain("sender@example.com");
    fireEvent.submit(document.getElementById("referralConfirmForm")!);
    expect(screen.getByTestId("submitted-count")).toHaveTextContent(String(baseline + 1));
    const inbox = screen.getByRole("region", { name: "Ward referral inbox" });
    expect(inbox).toHaveTextContent("Synthetic patient story for inbox review");
    fireEvent.click(within(inbox).getByRole("button", { name: "Waiting list" }));
    expect(inbox).toHaveTextContent("On waiting list");
    const board = screen.getByTestId("ward-referral-board-screen");
    // Option A (9 Oct 2026): filters highlight and never hide, so the waitlisted referral is on the queue as it stands.
    // Phone review F-06 (Oct 2026): queue rows read family name first, as the census does.
    expect(board).toHaveTextContent("Wren, Tobias");
    fireEvent.click(within(board).getAllByRole("button", { name: /Wren, Tobias/ })[0]);
    // Drawer review (6 Nov 2026): the chosen referral opens in the kit drawer, outside the board.
    const drawer = screen.getByTestId("ward-referral-detail");
    fireEvent.click(within(drawer).getByRole("tab", { name: "Patient" }));
    expect(drawer).toHaveTextContent("Synthetic patient story for inbox review");
  }, 90_000);
});

describe("a later referral from the same sender (item 27, 30 Nov 2026 rulings)", () => {
  afterEach(() => forgetReferrerContact());

  async function repeatSenderToReview(complete: boolean) {
    // Synthetic sender details, as if an earlier referral in this tab had sent them.
    rememberReferrerContact({
      name: "Demo Sender",
      role: "Nurse",
      phone: "0412345678",
      email: "sender@example.com",
      location: "Royal Perth ED",
    });
    setup(true);
    confirmCatchment();
    next("Next");
    fireEvent.click(screen.getByRole("button", { name: "Emergency" }));
    fireEvent.change(screen.getByLabelText("Referring emergency department"), { target: { value: "RPH" } });
    fireEvent.click(screen.getByTestId("ward-referral-no-known-risks"));
    fireEvent.change(screen.getByLabelText(/Patient story/), {
      target: { value: "Synthetic patient story for a repeat sender" },
    });
    next("Next");
    answer("Has the patient been medically cleared?", "No");
    // Fable SF1: left out, the clearance detail is a send warning, so the confirm screen stays.
    if (complete) {
      typeDate(screen.getByLabelText("Expected clearance"), "2026-10-07T18:00");
      fireEvent.change(screen.getByLabelText("Contact name"), { target: { value: "Demo Doctor" } });
      fireEvent.change(screen.getByLabelText("Contact phone"), { target: { value: "0412345678" } });
    }
    answer("Triage and RAMP completed", "Yes");
    answer("Anything else to attach?", "No");
    for (const label of ["Medication chart", "Observation chart"]) {
      fireEvent.change(screen.getByLabelText(label, { selector: 'input[type="file"]' }), {
        target: { files: [new File(["%PDF-1.7\nSynthetic demo chart"], `${label}.pdf`, { type: "application/pdf" })] },
      });
    }
    await waitFor(() => expect(screen.getAllByRole("button", { name: "Replace" })).toHaveLength(2), {
      timeout: 10_000,
    });
    next("Next");
    fireEvent.click(
      within(screen.getByRole("list", { name: "Destinations" })).getByRole("checkbox", { name: /Dabakarn/ }),
    );
    const baseline = Number(screen.getByTestId("submitted-count").textContent);
    fireEvent.click(screen.getByRole("button", { name: "Review and send" }));
    return baseline;
  }

  it("sends from Review and send without the second Confirm and send screen", async () => {
    const baseline = await repeatSenderToReview(true);
    await waitFor(() => expect(screen.getByRole("heading", { name: "Referral sent" })).toBeVisible());
    expect(screen.queryByRole("heading", { name: "Confirm and send" })).toBeNull();
    expect(screen.getByTestId("submitted-count")).toHaveTextContent(String(baseline + 1));
    expect(screen.getByTestId("referral-errors")).toBeEmptyDOMElement();
  }, 90_000);

  it("Fable SF1: keeps the Confirm and send screen when something is still missing", async () => {
    const baseline = await repeatSenderToReview(false);
    expect(await screen.findByRole("heading", { name: "Confirm and send" })).toBeVisible();
    expect(screen.getByTestId("submitted-count")).toHaveTextContent(String(baseline));
  }, 90_000);
});

describe("errors mark and move to the field at fault (DA-12)", () => {
  // FORM-REF (Josh, 5 Nov 2026): these cases use the legal status, which blocks (LEGAL-REF). PT-005 is a registered person with no legal status here.
  const legal = () => screen.getByLabelText("Legal status");
  const legalError = 'Choose the legal status, or "Not yet recorded"';
  function setupUnanswered() {
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <WardReferralDrawer onClose={vi.fn()} initialPatientId="PT-005" />
        <Probe />
      </WardFlowProvider>,
    );
    fireEvent.change(openAgeBand(), { target: { value: "Adult" } });
    // Gender (WS-01) now sits on the Referral step, with urgency; answer both so the legal status is the one thing left.
    next("Next");
    const source = within(screen.getByRole("group", { name: "Source" }));
    fireEvent.click(source.getByRole("button", { name: "Community" }));
    // A person whose gender is on the record is not asked again (the question sits behind "Change").
    const gender = screen.queryByTestId("ward-referral-gender");
    if (gender) fireEvent.change(gender, { target: { value: "not_recorded" } });
    fireEvent.click(document.querySelector<HTMLInputElement>('input[type="radio"][name$="-urgency"][value="2"]')!);
  }

  it("marks a missing field, names its error and moves focus to it", async () => {
    setupUnanswered();
    expect(legal()).not.toHaveAttribute("aria-invalid");
    // The location and referring service block too when no desk fills them, and are listed in the
    // summary; give them so the legal status is the one thing to fix.
    fireEvent.change(screen.getByLabelText(/Referring (emergency department|service location)/), {
      target: { value: "RPH" },
    });
    const team = screen.queryByLabelText(/Referring community service/);
    if (team) fireEvent.change(team, { target: { value: "Synthetic referring service" } });
    next("Next");

    expect(legal()).toHaveAttribute("aria-invalid", "true");
    expect(legal()).toHaveAccessibleDescription(legalError);
    // Error summary (Josh approved 24 Oct 2026): focus lands on the step's summary; its link reaches the field.
    await waitFor(() =>
      expect(screen.getByRole("heading", { name: "3 things to fix before the next step" })).toHaveFocus(),
    );
    // Item 147: bed security and risk flags are listed in the same summary, not found one Next at a time.
    expect(screen.getByRole("link", { name: "Choose the bed security" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Tick the risks that apply/ })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("link", { name: legalError }));
    expect(legal()).toHaveFocus();

    fireEvent.change(legal(), { target: { value: "Voluntary" } });
    expect(legal()).not.toHaveAttribute("aria-invalid");
  });

  it("marks Risk flags as required", () => {
    setupUnanswered();
    expect(screen.getByText(/Risk flags/, { selector: "legend" }).className).toMatch(/required/);
  });

  it("opens the step at fault when Send finds a problem on an earlier step", async () => {
    setupUnanswered();
    // Josh, 5 Nov 2026 (finding 2): the location and service block when no desk fills them; give them.
    tab("Referral");
    fireEvent.change(screen.getByLabelText(/Referring (emergency department|service location)/), {
      target: { value: "RPH" },
    });
    const team = screen.queryByLabelText("Referring community service");
    if (team) fireEvent.change(team, { target: { value: "Synthetic referring service" } });
    tab("Wards");
    expect(legal()).not.toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Review and send" }));

    expect(screen.getByRole("alert")).toHaveTextContent(legalError);
    expect(legal()).toBeVisible();
    await waitFor(() =>
      expect(screen.getByRole("heading", { name: "3 things to fix before the next step" })).toHaveFocus(),
    );
    fireEvent.click(screen.getByRole("link", { name: legalError }));
    expect(legal()).toHaveFocus();
  });
});

describe("an ED referral's expected arrival time (PR #1474 review)", () => {
  const arrival = () => screen.getByLabelText("Expected arrival, demo time");
  const nextFromReferral = () => fireEvent.click(screen.getAllByRole("button", { name: /^Next$/u }).at(-1)!);

  it("holds the referral while a typed arrival is not a real time, and lets an empty one through", () => {
    setup();
    fireEvent.click(within(screen.getByRole("group", { name: "Refer to" })).getByRole("button", { name: "ED" }));
    confirmCatchment();
    tab("Referral");
    fireEvent.click(screen.getByTestId("ward-referral-no-known-risks"));
    fireEvent.change(arrival(), { target: { value: "13:45pm" } });
    nextFromReferral();
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Type a time, like 2:30 pm or 14:30, for the expected arrival, or clear it.",
    );
    expect(arrival()).toBeVisible();
    expect(arrival()).toHaveAttribute("aria-invalid", "true");
    expect(arrival()).toHaveAccessibleDescription(/Type a time, like 2:30 pm or 14:30/u);

    // Cleared, the time is optional again and the step moves on.
    fireEvent.change(arrival(), { target: { value: "" } });
    nextFromReferral();
    expect(arrival()).not.toBeVisible();
    expect(screen.queryByText(/for the expected arrival, or clear it/u)).not.toBeInTheDocument();
  });

  it("D-332 item 4: the Referral step does not move on until a risk is ticked or No known risks is chosen", () => {
    setup();
    fireEvent.click(within(screen.getByRole("group", { name: "Refer to" })).getByRole("button", { name: "ED" }));
    confirmCatchment();
    tab("Referral");
    nextFromReferral();
    expect(screen.getByRole("alert")).toHaveTextContent('Tick the risks that apply, or choose "No known risks".');
    const none = screen.getByTestId("ward-referral-no-known-risks") as HTMLInputElement;
    const aggression = screen.getByLabelText("Aggression") as HTMLInputElement;
    fireEvent.click(aggression);
    expect(aggression.checked).toBe(true);
    // Mutually exclusive: choosing No known risks clears the tick, and a tick clears it again.
    fireEvent.click(none);
    expect(none.checked).toBe(true);
    expect(aggression.checked).toBe(false);
    fireEvent.click(aggression);
    expect(none.checked).toBe(false);
    nextFromReferral();
    expect(screen.queryByText(/Tick the risks that apply/u)).not.toBeInTheDocument();
  });
});

describe("locked wards when an open bed is chosen (FE-05)", () => {
  it("lists them after the open wards, marked Locked, and none when a locked bed is chosen", () => {
    setup();
    tab("Referral");
    answer("Bed security", "Open");
    tab("Wards");
    const rows = within(screen.getByRole("list", { name: "Destinations" })).getAllByRole("listitem");
    const locked = rows.map((row) => within(row).queryByText("Locked") !== null);
    expect(locked).toContain(true);
    expect(locked).toContain(false);
    // Every open ward comes first.
    expect(locked).toEqual([...locked].sort((a, b) => Number(a) - Number(b)));
    const box = within(rows.at(-1)!).getByRole("checkbox");
    fireEvent.click(box);
    expect(box).toBeChecked();
    tab("Referral");
    answer("Bed security", "Locked");
    tab("Wards");
    expect(within(screen.getByRole("list", { name: "Destinations" })).queryByText("Locked")).toBeNull();
  });
});
