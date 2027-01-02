import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { WardReferralDrawer } from "@/components/ward-management/referrals/ward-referral-drawer";
import {
  REFERRAL_DRAFT_AUTOSAVE_MS,
  discardReferralDraft,
  readKeptReferralDraft,
  referralDraftAgeText,
} from "@/components/ward-management/referrals/referral-draft-store";
import { UseMyDetailsButton } from "@/components/ward-management/referrals/referral-flow-panels";
import { SETTINGS_DEMO_PROFILE, profileForChromeRole } from "@/components/ward-management/settings/settings-profile";
import { referralIsbarText, referralLetterText } from "@/components/ward-management/referrals/referral-letter";
import { referralIntakeError } from "@/components/ward-management/referrals/referral-submission";
import { allUnits, NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import { TRAVEL_MODES } from "@/components/ward-management/ward-model";

/** The age band worked out from a date of birth shows as text with Change; open it to reach the select. */
function openAgeBand() {
  const change = screen.queryByRole("button", { name: "Change age band" });
  if (change) fireEvent.click(change);
  return screen.getByLabelText("Age band");
}

/*
 * Option B of the referral slide-out (Josh, 8 Oct 2026): Refer to first, steps named by the
 * destination, a Ready to send rail, a close guard with a kept draft, a letter preview, Refer
 * links that arrive prefilled, and new patients registered inside the sheet. The full-page form
 * these replace was retired in the same change.
 */

vi.mock("next/link", () => ({
  default: ({ children, href, ...rest }: { children: ReactNode; href: string }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

// Unmount first: an unmount with a pending change keeps it (autosave), so discarding before
// Testing Library's own cleanup would let one test's draft reach the next.
afterEach(() => {
  cleanup();
  discardReferralDraft();
});

/** D-436 item 8: a catchment the address gives is one line; Change opens its fields. */
function openCatchmentFields() {
  const line = screen.queryByTestId("ward-referral-catchment-line");
  if (line) fireEvent.click(within(line).getByRole("button", { name: "Change" }));
}

function renderDrawer(props: Partial<Parameters<typeof WardReferralDrawer>[0]> = {}) {
  const onClose = vi.fn();
  const view = render(
    <WardFlowProvider initialNow={NOW_ANCHOR}>
      <WardReferralDrawer
        onClose={onClose}
        // A2-3: the sheet no longer opens on a demo person; these tests name WF-009's person.
        {...(props.initialCategory ? {} : { initialPatientId: "PT-023" })}
        {...props}
      />
    </WardFlowProvider>,
  );
  return { onClose, ...view };
}

const referTo = () => within(screen.getByRole("group", { name: "Refer to" }));
const steps = () => within(screen.getByRole("group", { name: "Referral sections" }));

describe("referral slide-out, option B", () => {
  it("asks where the referral goes first and names the steps from it", () => {
    renderDrawer();
    expect(referTo().getByRole("button", { name: "Ward" })).toHaveAttribute("aria-pressed", "true");
    expect(steps().getByRole("button", { name: "Clearance" })).toBeInTheDocument();
    expect(steps().getByRole("button", { name: "Wards" })).toBeInTheDocument();

    // D-77 short form: a community referral has three steps and no Documents step.
    fireEvent.click(referTo().getByRole("button", { name: "Community" }));
    expect(steps().queryByRole("button", { name: "Documents" })).not.toBeInTheDocument();
    expect(steps().getByRole("button", { name: "Team" })).toBeInTheDocument();

    fireEvent.click(referTo().getByRole("button", { name: "ED" }));
    expect(steps().getByRole("button", { name: "EDs" })).toBeInTheDocument();
    expect(referTo().queryByRole("button", { name: /police/i })).not.toBeInTheDocument();
  });

  it("clears Catchment not known when the referral moves to Community, which hides it", () => {
    renderDrawer();
    // D-436 item 8 (V3-13): the address gives this person's catchment, one confirmed line; Change
    // opens the fields and the tick.
    openCatchmentFields();
    const chip = () => within(screen.getByTestId("ward-referral-catchment-not-known")).getByRole("checkbox");
    fireEvent.click(chip());
    expect(chip()).toBeChecked();
    fireEvent.click(referTo().getByRole("button", { name: "Community" }));
    expect(screen.queryByTestId("ward-referral-catchment-not-known")).not.toBeInTheDocument();
    fireEvent.click(referTo().getByRole("button", { name: "Ward" }));
    expect(chip()).not.toBeChecked();
  });

  it("allows the ward referral to reach its details with an unticked catchment and an unanswered source", () => {
    const opened = renderDrawer({ initialPatientId: "PT-002" });
    openCatchmentFields();
    const unknown = within(screen.getByTestId("ward-referral-catchment-not-known")).getByRole("checkbox");
    expect(unknown).not.toBeChecked();
    fireEvent.change(openAgeBand(), { target: { value: "Adult" } });
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    const source = within(screen.getByRole("group", { name: "Source" }));
    expect(source.getByRole("button", { name: "Community" })).toHaveAttribute("aria-pressed", "false");
    expect(source.getByRole("button", { name: "Emergency" })).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByLabelText("Referring service location")).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    // The box at the top lists it, and the question carries its own error.
    expect(screen.getByRole("link", { name: "Choose the referral source" })).toBeVisible();
    expect(screen.getAllByText("Choose the referral source", { exact: true })).toHaveLength(2);
    fireEvent.click(screen.getByRole("button", { name: "Close referral side drawer" }));
    fireEvent.click(screen.getByRole("button", { name: "Keep draft and close" }));
    opened.unmount();

    renderDrawer({ initialPatientId: "PT-002" });
    const restoredSource = within(screen.getByRole("group", { name: "Source" }));
    expect(screen.getByTestId("ward-referral-draft-restored")).toBeVisible();
    expect(restoredSource.getByRole("button", { name: "Community" })).toHaveAttribute("aria-pressed", "false");
    expect(restoredSource.getByRole("button", { name: "Emergency" })).toHaveAttribute("aria-pressed", "false");
    fireEvent.click(restoredSource.getByRole("button", { name: "Emergency" }));
    expect(screen.getByLabelText("Referring emergency department")).toBeEnabled();
  });

  it("opens on the destination a link asks for", () => {
    renderDrawer({ initialDestination: "community" });
    expect(referTo().getByRole("button", { name: "Community" })).toHaveAttribute("aria-pressed", "true");
  });

  it("offers the one shared travel list, with nothing chosen (WT-13)", () => {
    renderDrawer();
    fireEvent.click(steps().getByRole("button", { name: "Wards" }));
    fireEvent.click(screen.getAllByRole("checkbox")[0]!);
    // Mock-up R5: the arrival fields fold behind one link until used.
    fireEvent.click(screen.getByTestId("ward-referral-arrival-fields-open"));
    const transport = screen.getByLabelText("Transport") as HTMLSelectElement;
    expect(transport.value).toBe("");
    expect([...transport.options].slice(1).map((option) => option.value)).toEqual([...TRAVEL_MODES]);
  });

  it("shows a Before you send summary beside the form", () => {
    renderDrawer();
    const rail = screen.getByTestId("ward-referral-summary-rail");
    expect(within(rail).getByRole("heading", { name: "Before you send" })).toBeInTheDocument();
    // Mock-up U35: an answered row (Refer to starts as a ward bed) leaves the rail; it lists what is open.
    expect(within(rail).queryByText("Refer to")).not.toBeInTheDocument();
    // L1 (review 12 Oct 2026): one count. Audit three #40: while items are needed the steps say how
    // many and the footer names only who it goes to, so there is no second "of" count to compare.
    expect(document.body.textContent ?? "").not.toMatch(/\d+ of \d+ items still needed/u);
    // Each step's "N needed", read once from the steps group (the step buttons share one parent).
    const stepNeeds = [
      ...(screen.getByRole("group", { name: "Referral sections" }).textContent ?? "").matchAll(/(\d+) needed/gu),
    ]
      .map((match) => Number(match[1]))
      .reduce((sum, n) => sum + n, 0);
    expect(stepNeeds).toBeGreaterThan(0);
    // Form rule (design audit FORM-REF, 5 Nov 2026, replacing A2-9): the contact details warn and are
    // not counted, so the steps' needs are the whole count.
    expect(rail).not.toHaveTextContent("to fill at Send");
  });

  it("closes straight away when nothing was entered", () => {
    const { onClose } = renderDrawer();
    fireEvent.click(screen.getByRole("button", { name: "Close referral side drawer" }));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId("ward-referral-close-guard")).not.toBeInTheDocument();
  });

  it("asks before closing a draft, and Keep editing stays open", () => {
    const { onClose } = renderDrawer();
    fireEvent.click(steps().getByRole("button", { name: "Referral" }));
    fireEvent.change(screen.getByLabelText(/Reason for referral/), { target: { value: "Synthetic reason" } });
    fireEvent.click(screen.getByRole("button", { name: "Close referral side drawer" }));
    const guard = screen.getByRole("alertdialog", { name: "Keep this referral as a draft?" });
    fireEvent.click(within(guard).getByRole("button", { name: "Keep editing" }));
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByLabelText(/Reason for referral/)).toHaveValue("Synthetic reason");
  });

  it("keeps an opted-in synthetic draft in session storage and reopens it", () => {
    const setItem = vi.spyOn(Storage.prototype, "setItem");
    const first = renderDrawer();
    fireEvent.click(steps().getByRole("button", { name: "Referral" }));
    fireEvent.change(screen.getByLabelText(/Reason for referral/), { target: { value: "Kept synthetic reason" } });
    fireEvent.click(screen.getByRole("button", { name: "Close referral side drawer" }));
    fireEvent.click(screen.getByRole("button", { name: "Keep draft and close" }));
    expect(first.onClose).toHaveBeenCalledTimes(1);
    expect(setItem.mock.instances.every((storage) => storage === window.sessionStorage)).toBe(true);
    first.unmount();

    renderDrawer();
    expect(screen.getByLabelText(/Reason for referral/)).toHaveValue("Kept synthetic reason");
    const restored = screen.getByTestId("ward-referral-draft-restored");
    expect(restored).toHaveTextContent("Carrying on with your unsent referral");
    expect(within(restored).getByRole("button", { name: "Start a new referral" })).toBeInTheDocument();
    setItem.mockRestore();
  });

  it("opens on the destination and site a link asks for, even over a kept draft", () => {
    const first = renderDrawer();
    fireEvent.click(steps().getByRole("button", { name: "Referral" }));
    fireEvent.change(screen.getByLabelText(/Reason for referral/), { target: { value: "Kept reason" } });
    fireEvent.click(screen.getByRole("button", { name: "Close referral side drawer" }));
    fireEvent.click(screen.getByRole("button", { name: "Keep draft and close" }));
    first.unmount();

    renderDrawer({ initialDestination: "ed", initialCategory: "ed", initialOriginSiteCode: "RPH" });
    expect(referTo().getByRole("button", { name: "ED" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByLabelText(/Reason for referral/)).toHaveValue("Kept reason");
    const source = within(screen.getByRole("group", { name: "Source" }));
    expect(source.getByRole("button", { name: "Emergency" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByLabelText("Referring emergency department")).toHaveValue("RPH");
  });

  it("does not call a referral open once the person is in the bed it asked for (F2)", () => {
    renderDrawer({ initialPatientId: "PT-003" });
    expect(screen.queryByTestId("ward-referral-already-open")).toBeNull();
  });

  it("asks before Where this case is leaves a draft with answers", () => {
    const { onClose } = renderDrawer({ initialPatientId: "PT-079" });
    const note = screen.getByTestId("ward-referral-already-open");
    fireEvent.click(steps().getByRole("button", { name: "Referral" }));
    fireEvent.change(screen.getByLabelText(/Reason for referral/), { target: { value: "Typed reason" } });
    fireEvent.click(steps().getByRole("button", { name: "Patient" }));
    fireEvent.click(within(note).getByRole("link", { name: "Where this case is" }));
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByRole("alertdialog", { name: "Keep this referral as a draft?" })).toBeInTheDocument();
  });

  it("Discard drops the draft", () => {
    const first = renderDrawer();
    fireEvent.click(steps().getByRole("button", { name: "Referral" }));
    fireEvent.change(screen.getByLabelText(/Reason for referral/), { target: { value: "Dropped reason" } });
    fireEvent.click(screen.getByRole("button", { name: "Close referral side drawer" }));
    fireEvent.click(screen.getByRole("button", { name: "Discard" }));
    expect(first.onClose).toHaveBeenCalledTimes(1);
    first.unmount();
    renderDrawer();
    fireEvent.click(steps().getByRole("button", { name: "Referral" }));
    expect(screen.getByLabelText(/Reason for referral/)).toHaveValue("");
  });

  it("previews the letter and copies it as text", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    renderDrawer();
    fireEvent.click(screen.getByRole("button", { name: "Preview letter" }));
    const preview = screen.getByTestId("ward-referral-letter-preview");
    expect(preview).toHaveTextContent("Mental health referral to a ward");
    fireEvent.click(within(preview).getByRole("button", { name: "Copy text" }));
    await waitFor(() => expect(writeText).toHaveBeenCalledTimes(1));
    expect(writeText.mock.calls[0]![0]).toContain("MENTAL HEALTH REFERRAL TO A WARD");
    expect(await screen.findByRole("status")).toHaveTextContent("Letter copied");
  });

  it("arrives with the person a Refer link names, even without an open movement", () => {
    renderDrawer({ initialPatientId: "PT-002" });
    expect(document.body.textContent).toMatch(/Hallowin/);
    // No movement holds this person's age band, so the sheet asks for it.
    expect(openAgeBand()).toBeInTheDocument();
  });

  it("ignores a Refer link naming nobody in the record", () => {
    renderDrawer({ initialPatientId: "PT-999", initialCategory: "ed" });
    expect(screen.queryByLabelText("Age band")).not.toBeInTheDocument();
  });

  it("prefills the referring site from the link", () => {
    renderDrawer({ initialCategory: "ed", initialOriginSiteCode: "RPH" });
    expect(screen.getByTestId("ward-referral-from")).toHaveTextContent("From");
    fireEvent.click(steps().getByRole("button", { name: "Referral" }));
    expect(screen.getByLabelText("Referring emergency department")).toHaveValue("RPH");
  });

  // General audit fault 59: Add patient hid itself and dropped focus to the page.
  it("moves focus into the new patient form, and back to Add patient on close", async () => {
    renderDrawer();
    const toggle = screen.getByTestId("ward-referral-new-patient-toggle");
    toggle.focus();
    fireEvent.click(toggle);
    await waitFor(() => expect(screen.getByLabelText(/Family name/u)).toHaveFocus());
    fireEvent.click(screen.getByRole("button", { name: "Close new patient" }));
    await waitFor(() => expect(toggle).toHaveFocus());
  });

  it("registers a new patient inside the sheet and selects them", async () => {
    renderDrawer();
    fireEvent.click(screen.getByRole("button", { name: "Add patient" }));
    const form = screen.getByTestId("ward-referral-new-patient");
    // RF3 (3 Nov 2026): the card becomes Add patient (one word, design audit 2), the search hides, and the form has its own close.
    expect(screen.getByRole("heading", { name: "Add patient" })).toBeInTheDocument();
    expect(screen.queryByLabelText("Find a patient")).not.toBeInTheDocument();
    expect(within(form).getByRole("button", { name: "Close new patient" })).toBeInTheDocument();
    expect(within(form).getByRole("button", { name: "Back to search" })).toBeInTheDocument();
    expect(within(form).getByRole("radiogroup", { name: "Gender" })).toBeInTheDocument();
    fireEvent.click(within(form).getByRole("button", { name: "Add and use for this referral" }));
    expect(within(form).getByRole("alert")).toHaveTextContent("Enter the family and given names.");
    fireEvent.change(within(form).getByLabelText("Family name"), { target: { value: "Synthetica" } });
    fireEvent.change(within(form).getByLabelText("Given name"), { target: { value: "Demo" } });
    fireEvent.change(within(form).getByLabelText("Date of birth"), { target: { value: "02/01/1990" } });
    fireEvent.change(within(form).getByLabelText("UMRN"), { target: { value: "UM999901" } });
    await act(async () => {
      fireEvent.click(within(form).getByRole("button", { name: "Add and use for this referral" }));
    });
    await waitFor(() => expect(document.body.textContent).toMatch(/Synthetica, Demo/));
    // Finding 36: the band opens on the one the date of birth gives, still editable.
    expect(openAgeBand()).toHaveValue("Adult");
    expect(screen.queryByTestId("ward-referral-age-band-note")).toBeNull();
  });

  const twentyOneYearsAgo = () => {
    const when = new Date();
    when.setFullYear(when.getFullYear() - 21);
    when.setDate(when.getDate() - 35);
    const two = (n: number) => String(n).padStart(2, "0");
    return `${two(when.getDate())}/${two(when.getMonth() + 1)}/${when.getFullYear()}`;
  };
  it("prefills Adult for a 20 year old with the soft youth note, and the band stays editable", async () => {
    renderDrawer();
    fireEvent.click(screen.getByRole("button", { name: "Add patient" }));
    const form = screen.getByTestId("ward-referral-new-patient");
    fireEvent.change(within(form).getByLabelText("Family name"), { target: { value: "Synthetica" } });
    fireEvent.change(within(form).getByLabelText("Given name"), { target: { value: "Young" } });
    fireEvent.change(within(form).getByLabelText("Date of birth"), {
      // 21 years and about a month ago, so the age is 21 on every day of the year (it read 20 on 1 January).
      target: { value: twentyOneYearsAgo() },
    });
    fireEvent.change(within(form).getByLabelText("UMRN"), { target: { value: "UM999902" } });
    await act(async () => {
      fireEvent.click(within(form).getByRole("button", { name: "Add and use for this referral" }));
    });
    await waitFor(() => expect(document.body.textContent).toMatch(/Synthetica, Young/));
    // Item 148: the band worked out from the date of birth reads as text with Change, and the patient
    // just added is not offered "Add patient" again.
    expect(screen.getByTestId("ward-referral-age-band-derived")).toHaveTextContent(/Adult, age 21/);
    expect(screen.queryByRole("button", { name: "Add patient" })).toBeNull();
    const band = openAgeBand();
    expect(band).toHaveValue("Adult");
    expect(screen.getByTestId("ward-referral-age-band-note")).toHaveTextContent("Youth service may accept up to 24");
    // 24d: the age shows beside the band, and a band the date of birth does not give is flagged.
    expect(screen.getByTestId("ward-referral-age-band-check")).toHaveTextContent(/^Age 2\d from the date of birth\.$/);
    fireEvent.change(band, { target: { value: "Youth" } });
    expect(band).toHaveValue("Youth");
    expect(screen.queryByTestId("ward-referral-age-band-note")).toBeNull();
    expect(screen.getByTestId("ward-referral-age-band-check")).toHaveTextContent("is the Adult band. Check the band.");
  });
});

describe("one ready count (audit A2-9)", () => {
  it("fills the contact from the desk's profile, so Send does not ask for it again (WS-07)", () => {
    // WS-07 (H-0972): opened plainly, the referrer's profile still fills the contact in. Before,
    // only an entry point did, and an ED clinician typed five fields at the first Send.
    renderDrawer({ initialCategory: "ward" });
    // Audit three #40: the steps carry the count ("N needed"); the rail no longer repeats it.
    const left = [
      ...(screen.getByRole("group", { name: "Referral sections" }).textContent ?? "").matchAll(/(\d+) needed/gu),
    ]
      .map((match) => Number(match[1]))
      .reduce((sum, n) => sum + n, 0);
    const rail = screen.getByTestId("ward-referral-summary-rail");
    expect(rail).not.toHaveTextContent(/\d+ of \d+ ready/u);
    // Mock-up U35: the filled contact is answered, so the rail no longer repeats it.
    expect(rail).not.toHaveTextContent(SETTINGS_DEMO_PROFILE.name);
    expect(rail).not.toHaveTextContent("to fill at Send");
    expect(left).toBeGreaterThanOrEqual(1);
  });

  it("marks the clearance checklist optional, because its six items are not in the count", () => {
    renderDrawer();
    fireEvent.click(steps().getByRole("button", { name: "Clearance" }));
    const checklist = screen.getByTestId("ward-referral-clearance-checklist");
    expect(checklist).toHaveTextContent("Optional");
  });
});

describe("needs cards and the clearance checklist", () => {
  it("lists six clearance items for a ward referral and counts those done", () => {
    renderDrawer();
    fireEvent.click(steps().getByRole("button", { name: "Clearance" }));
    const checklist = screen.getByTestId("ward-referral-clearance-checklist");
    // Mock-up U9: the checklist folds under the required question until opened.
    expect(within(checklist).queryAllByRole("group")).toHaveLength(0);
    fireEvent.click(within(checklist).getByRole("button", { name: /Add checklist detail/ }));
    expect(within(checklist).getAllByRole("group")).toHaveLength(6);
    expect(checklist).toHaveTextContent("0 of 6 done");
    fireEvent.click(within(within(checklist).getByRole("group", { name: "ECG" })).getByLabelText("Done"));
    fireEvent.click(within(within(checklist).getByRole("group", { name: "Bloods" })).getByLabelText("To follow"));
    expect(checklist).toHaveTextContent("1 of 6 done");
    fireEvent.click(screen.getByRole("button", { name: "Preview letter" }));
    expect(screen.getByTestId("ward-referral-letter-preview")).toHaveTextContent(
      /Clearance checklist\s*Bloods to follow, ECG done/,
    );
  });

  it("asks a community team's follow-up needs and puts them in the letter", () => {
    renderDrawer({ initialDestination: "community" });
    fireEvent.click(steps().getByRole("button", { name: "Referral" }));
    const needs = screen.getByTestId("ward-referral-needs");
    expect(needs).toHaveTextContent("Follow-up");
    expect(needs).toHaveTextContent("First contact required");
    fireEvent.click(
      within(within(needs).getByRole("group", { name: "First contact within" })).getByLabelText("72 hours"),
    );
    fireEvent.click(within(within(needs).getByRole("group", { name: "Interpreter" })).getByLabelText("Yes"));
    expect(screen.queryByTestId("ward-referral-clearance-checklist")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Preview letter" }));
    expect(screen.getByTestId("ward-referral-letter-preview")).toHaveTextContent(
      /Needs\s*First contact within 72 hours, Interpreter needed/,
    );
  });

  it("asks whether a community referral is for follow-up or to assess for admission (D-74)", () => {
    renderDrawer({ initialDestination: "community" });
    fireEvent.click(steps().getByRole("button", { name: "Referral" }));
    const purpose = within(screen.getByTestId("ward-referral-community-purpose")).getByRole("group", {
      name: "What is this referral for?",
    });
    expect(within(purpose).getByLabelText("Community follow-up")).not.toBeChecked();
    fireEvent.click(within(purpose).getByLabelText("Assess for admission"));
    expect(within(purpose).getByLabelText("Assess for admission")).toBeChecked();
  });

  // D-77 short form (mock-up approved 21 Oct 2026, clearance and urgency choices 23 Oct 2026).
  it("asks a short community form: purpose and first contact first, one clearance question, no bed or urgency", () => {
    renderDrawer({ initialDestination: "community" });
    fireEvent.click(steps().getByRole("button", { name: "Referral" }));
    const panel = document.getElementById(screen.getByTestId("ward-referral-needs").closest("[id]")!.id)!;
    const titles = [...panel.querySelectorAll("h3")].map((heading) => heading.textContent);
    expect(titles.slice(0, 5)).toEqual(["Purpose", "Follow-up", "From", "Legal status", "Medical clearance"]);
    expect(within(panel).getByRole("group", { name: "Has the patient been medically cleared?" })).toBeInTheDocument();
    expect(within(panel).queryByRole("group", { name: "Triage and RAMP completed" })).not.toBeInTheDocument();
    expect(within(panel).queryByText("Bed security")).not.toBeInTheDocument();
    expect(within(panel).queryByRole("radio", { name: /Tier 1/u })).not.toBeInTheDocument();
    expect(within(panel).queryByLabelText("ATS category (optional)")).not.toBeInTheDocument();
  });

  it("clears a chosen ATS category when the referral moves to Community, which hides it", () => {
    renderDrawer();
    const openClinicalDetail = () => {
      fireEvent.click(steps().getByRole("button", { name: "Referral" }));
      fireEvent.click(within(screen.getByTestId("ward-referral-fold-clinical")).getByText("More clinical detail"));
      return screen.getByRole("combobox", { name: "ATS category" });
    };
    fireEvent.change(openClinicalDetail(), { target: { value: "3" } });
    expect(screen.getByRole("combobox", { name: "ATS category" })).toHaveValue("3");

    fireEvent.click(referTo().getByRole("button", { name: "Community" }));
    expect(screen.queryByRole("combobox", { name: "ATS category" })).not.toBeInTheDocument();
    // Back to a ward: the hidden answer did not survive the Community detour, so it cannot be sent.
    fireEvent.click(referTo().getByRole("button", { name: "Ward" }));
    const chooser = screen.queryByRole("combobox", { name: "ATS category" }) ?? openClinicalDetail();
    expect(chooser).toHaveValue("");
  });

  // General audit fault 45: the form said the team saw the first contact time as its due time; the
  // team is timed by the reply limit in Settings (D-566).
  it("says when the community team's answer is due, not the first contact time", () => {
    renderDrawer();
    fireEvent.click(referTo().getByRole("button", { name: "Community" }));
    expect(screen.getByText(/answer is due within 2 h/u)).toBeInTheDocument();
    expect(screen.queryByText("Team sees it as the due time")).toBeNull();
  });

  it("sets a community referral's urgency from its first contact time", () => {
    renderDrawer({ initialDestination: "community" });
    fireEvent.click(steps().getByRole("button", { name: "Referral" }));
    const rail = screen.getByTestId("ward-referral-summary-rail");
    expect(rail).toHaveTextContent("Choose within");
    const firstContact = within(screen.getByTestId("ward-referral-needs")).getByRole("group", {
      name: "First contact within",
    });
    fireEvent.click(within(firstContact).getByLabelText("24 hours"));
    expect(rail).toHaveTextContent("24 hours");
    fireEvent.click(screen.getByRole("button", { name: "Preview letter" }));
    expect(screen.getByTestId("ward-referral-letter-preview")).toHaveTextContent(/Urgency\s*Tier 1/);
  });

  it("searches the community teams by team or suburb, showing six until asked for all", () => {
    renderDrawer({ initialDestination: "community" });
    fireEvent.click(steps().getByRole("button", { name: "Team" }));
    const teams = () =>
      within(screen.getByRole("radiogroup", { name: "Community team to refer to" })).getAllByRole("radio");
    expect(teams()).toHaveLength(6);
    fireEvent.click(screen.getByRole("button", { name: /^Show all \d+ teams$/u }));
    expect(teams().length).toBeGreaterThan(6);
    fireEvent.change(screen.getByLabelText("Search community teams"), { target: { value: "Albany" } });
    expect(teams().map((radio) => radio.getAttribute("value"))).toContain("Albany");
    fireEvent.change(screen.getByLabelText("Search community teams"), { target: { value: "zzzz" } });
    expect(screen.getByText("No team or suburb matches the search.")).toBeInTheDocument();
  });

  it("asks how the person reaches an ED", () => {
    renderDrawer({ initialDestination: "ed" });
    fireEvent.click(steps().getByRole("button", { name: "Referral" }));
    const needs = screen.getByTestId("ward-referral-needs");
    expect(needs).toHaveTextContent("ED needs");
    expect(within(needs).getByRole("group", { name: "Coming by" })).toBeInTheDocument();
    expect(within(needs).getByLabelText("Expected arrival, demo time")).toBeInTheDocument();
  });

  it("accepts a known checklist and needs, and refuses ones the record does not know", () => {
    const base = {
      catchment: { teamName: "Synthetic team", confirmed: true as const },
      reasonForReferral: "",
      legalStatus: "Voluntary",
      riskFlags: [],
      medicalClearance: { cleared: true },
      triageAndRampCompleted: true,
      charts: (["medication", "observation"] as const).map((kind) => ({
        kind,
        name: `${kind}.pdf`,
        mimeType: "application/pdf" as const,
        sizeBytes: 3,
        base64: "AAAA",
      })),
      additionalDocuments: false,
      referrer: { name: "A", email: "a@example.invalid", phone: "08 9000 0000", role: "RN", location: "ED" },
    };
    expect(referralIntakeError({ ...base, clearanceChecklist: { ecg: "maybe" as never } })).toBe(
      "Check the medical clearance checklist.",
    );
    expect(referralIntakeError({ ...base, needs: { kind: "ed", expectedArrival: "25:00" } })).toBe(
      "Check the ED needs.",
    );
  });
});

describe("owner pins carried over from the retired full-page form", () => {
  it("names Review and send in words", () => {
    renderDrawer();
    fireEvent.click(steps().getByRole("button", { name: "Wards" }));
    expect(screen.getByRole("button", { name: "Review and send" })).toBeInTheDocument();
  });

  // New referral redesign (approved 31 Oct 2026): the catchment card's one status line says the
  // General audit fault 26: a part name already matches a suburb ("Broome" in "Broomehill"), so the
  // field stays while it is being typed in, and the suggestion is offered under it.
  it("keeps the suburb and team fields while a part name already matches", () => {
    renderDrawer();
    openCatchmentFields();
    const suburb = screen.getByLabelText("Patient suburb");
    fireEvent.focus(suburb);
    for (const typed of ["", "Broome", "Broomehill"]) {
      fireEvent.change(suburb, { target: { value: typed } });
      expect(screen.getByLabelText("Patient suburb")).toBe(suburb);
    }
    const team = screen.getByLabelText("Community team");
    fireEvent.focus(team);
    fireEvent.change(team, { target: { value: "" } });
    fireEvent.change(team, { target: { value: "M" } });
    expect(screen.getByLabelText("Community team")).toBe(team);
  });

  // suburb is not on the referral, rather than a separate "Suburb on the referral" line.
  it("says a blank suburb is not on the referral, so no fixed address can still be referred", () => {
    renderDrawer({ initialPatientId: "PT-002" });
    fireEvent.click(screen.getByRole("button", { name: "Change" }));
    fireEvent.change(screen.getByLabelText("Patient suburb"), { target: { value: "" } });
    expect(screen.getByTestId("ward-referral-suburb-note")).toHaveTextContent("no suburb on the record");
    fireEvent.change(screen.getByLabelText("Patient suburb"), { target: { value: "Perth" } });
    expect(screen.getByTestId("ward-referral-suburb-note")).toHaveTextContent("Perth");
  });

  it("does not save opted-in typed history before the debounce", () => {
    vi.useFakeTimers();
    const setItem = vi.spyOn(Storage.prototype, "setItem");
    try {
      renderDrawer();
      fireEvent.click(steps().getByRole("button", { name: "Referral" }));
      fireEvent.change(screen.getByLabelText(/Patient story/), { target: { value: "Synthetic typed history" } });
      act(() => vi.advanceTimersByTime(REFERRAL_DRAFT_AUTOSAVE_MS - 1));
      const draftKeys = Object.keys(window.sessionStorage).filter((key) => key.startsWith("wf-draft:v2:"));
      expect(draftKeys).toEqual([]);
      expect(setItem.mock.calls.some(([key]) => String(key).startsWith("wf-draft:v2:"))).toBe(false);
      expect(setItem.mock.instances.every((storage) => storage === window.sessionStorage)).toBe(true);
    } finally {
      setItem.mockRestore();
      vi.useRealTimers();
    }
  });

  it("lists every ward in a fixed order and says in words why one will refuse (Audit 1, CS-06)", () => {
    renderDrawer();
    fireEvent.click(steps().getByRole("button", { name: "Wards" }));
    const rows = within(screen.getByRole("list", { name: "Destinations" })).getAllByRole("listitem");
    const text = rows.map((row) => row.textContent ?? "");
    // WF-009's person needs an involuntary bed. D-189 items 8(a) and 9(a): until Q42 is signed the
    // sample flag on SJGS refuses nothing, so its row gives no authorisation refusal.
    // Walk-through WT-27: rows show the ward name and site code, never the internal ward id.
    expect(text.some((row) => row.includes("sjgs-adult-secure"))).toBe(false);
    const sjgs = text.find((row) => row.includes("SJGS Adult Secure"))!;
    expect(sjgs).not.toContain("Not set up for involuntary admissions");
    // Every count says how fresh it is, and the order is the network's (REG-131), never beds or catchment.
    for (const row of text) expect(row).toMatch(/confirmed \d{2}:\d{2}/);
    const names = allUnits().map((unit) => unit.name);
    const places = text.map((row) =>
      names.indexOf(names.filter((name) => row.startsWith(name)).sort((a, b) => b.length - a.length)[0] ?? ""),
    );
    expect(places).not.toContain(-1);
    expect(places).toEqual([...places].sort((a, b) => a - b));
    expect(screen.getByTestId("ward-referral-ward-order")).toHaveTextContent(
      "Wards are in fixed network order, not ranked. Travel time not recorded.",
    );
  });

  it("caps the wards chosen and says choose up to the cap", () => {
    renderDrawer();
    fireEvent.click(steps().getByRole("button", { name: "Wards" }));
    const list = screen.getByRole("list", { name: "Destinations" });
    const boxes = within(list).getAllByRole("checkbox");
    const cap = Number(/\d+/.exec(screen.getByText(/^Up to \d+$/).textContent ?? "")![0]);
    boxes.slice(0, cap + 1).forEach((box) => fireEvent.click(box));
    expect(screen.getByRole("alert")).toHaveTextContent(`Choose up to ${cap} referral locations.`);
    expect(boxes.filter((box) => (box as HTMLInputElement).checked)).toHaveLength(cap);
  });
});

describe("referral letter text", () => {
  const input = {
    destinationPhrase: "a ward",
    patientName: "Synthetic, Person",
    umrn: "UM000001",
    ageSex: "41F",
    suburb: "Armadale",
    from: "Royal Perth Hospital ED",
    recipients: ["Royal Perth Hospital · Ward 1"],
    urgency: "Tier 2 · urgent",
    legalStatus: "Voluntary",
    reason: "",
    history: "",
    risks: [],
    clearance: "Pending",
    referrer: { name: "", role: "", phone: "" },
  };

  it("names anything left blank once, at the top, rather than inventing it", () => {
    const text = referralLetterText(input, "10:46");
    // Audit 1 (CS-12): the synthetic line comes before the letter's heading.
    expect(text.split("\n")[0]).toBe("Synthetic prototype. Draft 10:46 demo time.");
    // RF2 (Josh, 4 Nov 2026): gaps are listed once and left out of the lines below.
    expect(text).toContain("Still to confirm: Reason, history and referrer contact.");
    expect(text).not.toContain("Reason:");
    expect(text).toContain("REFERRER\nNot recorded");
    expect(text).toContain("Risks: None ticked on the referral");
  });

  it("builds an ISBAR note with the send and due times, never the referral number", () => {
    const text = referralIsbarText(input, { referralId: "RF-024", sentAt: "10:47", decisionDue: "14:47" });
    // Audit 1 (CS-12): the synthetic line comes first in every copy.
    const [first, ...isbar] = text.split("\n");
    expect(first).toBe("Synthetic prototype.");
    expect(isbar.map((line) => line.slice(0, 2))).toEqual(["I:", "S:", "B:", "A:", "R:"]);
    expect(text).toContain("Referral sent 10:47");
    expect(text).not.toContain("RF-024");
    expect(text).toContain("Decision due 14:47.");
  });
});

describe("referral draft autosave (9 Oct 2026)", () => {
  afterEach(() => vi.useRealTimers());

  function typeReason(value: string) {
    fireEvent.click(steps().getByRole("button", { name: "Referral" }));
    fireEvent.change(screen.getByLabelText(/Reason for referral/), { target: { value } });
  }

  it("keeps the synthetic draft in memory and session storage as the user types", () => {
    vi.useFakeTimers();
    const setItem = vi.spyOn(Storage.prototype, "setItem");
    renderDrawer();
    typeReason("Autosaved synthetic reason");
    expect(readKeptReferralDraft()).toBeNull();
    expect(screen.queryByTestId("ward-referral-draft-status")).not.toBeInTheDocument();
    act(() => {
      vi.advanceTimersByTime(REFERRAL_DRAFT_AUTOSAVE_MS);
    });
    expect(readKeptReferralDraft()).not.toBeNull();
    expect(screen.getByTestId("ward-referral-draft-status")).toHaveTextContent("Draft kept in this tab · just now");
    expect(screen.getByTestId("ward-referral-save-draft")).not.toHaveAttribute("aria-disabled");
    expect(setItem.mock.instances.every((storage) => storage === window.sessionStorage)).toBe(true);
    setItem.mockRestore();
  });

  it("loses nothing when the sheet goes away before the pause ends", () => {
    vi.useFakeTimers();
    const first = renderDrawer();
    typeReason("Unpaused synthetic reason");
    first.unmount();
    vi.useRealTimers();
    renderDrawer();
    expect(screen.getByLabelText(/Reason for referral/)).toHaveValue("Unpaused synthetic reason");
  });

  it("Discard in the close guard drops an autosaved draft", () => {
    vi.useFakeTimers();
    const first = renderDrawer();
    typeReason("Discarded synthetic reason");
    act(() => {
      vi.advanceTimersByTime(REFERRAL_DRAFT_AUTOSAVE_MS);
    });
    expect(readKeptReferralDraft()).not.toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Close referral side drawer" }));
    fireEvent.click(within(screen.getByTestId("ward-referral-close-guard")).getByRole("button", { name: "Discard" }));
    expect(first.onClose).toHaveBeenCalledTimes(1);
    first.unmount();
    expect(readKeptReferralDraft()).toBeNull();
  });

  it("autosaves again after Start a new referral restarts the sheet", () => {
    vi.useFakeTimers();
    const first = renderDrawer();
    typeReason("Discarded first reason");
    act(() => {
      vi.advanceTimersByTime(REFERRAL_DRAFT_AUTOSAVE_MS);
    });
    first.unmount();
    // RF6 (3 Nov 2026): the restored draft's card is the one way to start again.
    renderDrawer();
    fireEvent.click(
      within(screen.getByTestId("ward-referral-draft-restored")).getByRole("button", { name: "Start a new referral" }),
    );
    expect(readKeptReferralDraft()).toBeNull();
    expect(screen.queryByTestId("ward-referral-draft-restored")).not.toBeInTheDocument();
    // Discard restarts the sheet (a fresh draft and a fresh autosave), in the same drawer.
    typeReason("Second reason after restart");
    act(() => {
      vi.advanceTimersByTime(REFERRAL_DRAFT_AUTOSAVE_MS);
    });
    expect(readKeptReferralDraft()).not.toBeNull();
    expect(screen.getByTestId("ward-referral-draft-status")).toHaveTextContent("Draft kept in this tab");
  });

  it("drops the kept copy when the draft is edited back to how it opened", () => {
    vi.useFakeTimers();
    renderDrawer();
    typeReason("Briefly typed reason");
    act(() => {
      vi.advanceTimersByTime(REFERRAL_DRAFT_AUTOSAVE_MS);
    });
    expect(readKeptReferralDraft()).not.toBeNull();
    fireEvent.change(screen.getByLabelText(/Reason for referral/), { target: { value: "" } });
    // The open step is part of the draft too, so step back to where the sheet opened.
    fireEvent.click(steps().getByRole("button", { name: "Patient" }));
    act(() => {
      vi.advanceTimersByTime(REFERRAL_DRAFT_AUTOSAVE_MS);
    });
    expect(readKeptReferralDraft()).toBeNull();
    expect(screen.queryByTestId("ward-referral-draft-status")).not.toBeInTheDocument();
  });

  it("reopens a person's Refer link on their own kept draft", () => {
    vi.useFakeTimers();
    const first = renderDrawer({ initialPatientId: "PT-010" });
    typeReason("Same person synthetic reason");
    act(() => {
      vi.advanceTimersByTime(REFERRAL_DRAFT_AUTOSAVE_MS);
    });
    first.unmount();
    renderDrawer({ initialPatientId: "PT-010" });
    fireEvent.click(steps().getByRole("button", { name: "Referral" }));
    expect(screen.getByLabelText(/Reason for referral/)).toHaveValue("Same person synthetic reason");
  });

  it("never opens or autosaves over another person's kept draft", () => {
    vi.useFakeTimers();
    const first = renderDrawer({ initialPatientId: "PT-010" });
    typeReason("First person synthetic reason");
    act(() => {
      vi.advanceTimersByTime(REFERRAL_DRAFT_AUTOSAVE_MS);
    });
    first.unmount();
    const kept = readKeptReferralDraft();

    const second = renderDrawer({ initialPatientId: "PT-003" });
    fireEvent.click(steps().getByRole("button", { name: "Referral" }));
    expect(screen.getByLabelText(/Reason for referral/)).toHaveValue("");
    fireEvent.change(screen.getByLabelText(/Reason for referral/), { target: { value: "Second person reason" } });
    act(() => {
      vi.advanceTimersByTime(REFERRAL_DRAFT_AUTOSAVE_MS);
    });
    second.unmount();
    expect(readKeptReferralDraft()).toBe(kept);
  });

  it("discarding a sheet for another person leaves the first person's kept draft alone", () => {
    vi.useFakeTimers();
    const first = renderDrawer({ initialPatientId: "PT-010" });
    typeReason("First person synthetic reason");
    act(() => {
      vi.advanceTimersByTime(REFERRAL_DRAFT_AUTOSAVE_MS);
    });
    first.unmount();
    const kept = readKeptReferralDraft();

    const second = renderDrawer({ initialPatientId: "PT-003" });
    typeReason("Second person reason");
    fireEvent.click(screen.getByRole("button", { name: "Close referral side drawer" }));
    fireEvent.click(screen.getByRole("button", { name: "Discard" }));
    expect(second.onClose).toHaveBeenCalledTimes(1);
    expect(readKeptReferralDraft()).toBe(kept);
  });

  it("says the draft's age in units", () => {
    expect(referralDraftAgeText(0, 20_000)).toBe("just now");
    expect(referralDraftAgeText(0, 4 * 60_000)).toBe("4 min ago");
    expect(referralDraftAgeText(0, 65 * 60_000)).toBe("1 h 05 min ago");
  });
});

describe("Use my details", () => {
  it("fills name, role and contact from the coordinator profile", () => {
    const onFill = vi.fn();
    render(<UseMyDetailsButton lookup={profileForChromeRole("coordinator")} onFill={onFill} />);
    fireEvent.click(screen.getByRole("button", { name: /Use my details/ }));
    const { name, role, phone, email, location } = SETTINGS_DEMO_PROFILE;
    expect(onFill).toHaveBeenCalledWith({ name, role, phone, email, location });
  });

  it("shows unavailable with its reason when the role has no profile", () => {
    const onFill = vi.fn();
    const lookup = profileForChromeRole("officer");
    expect(lookup).toEqual({ status: "unavailable", reason: expect.stringMatching(/^No profile set for /) });
    render(<UseMyDetailsButton lookup={lookup} onFill={onFill} />);
    const button = screen.getByTestId("ward-referral-use-my-details");
    expect(button).toHaveAttribute("aria-disabled", "true");
    fireEvent.click(button);
    expect(onFill).not.toHaveBeenCalled();
    if (lookup.status === "unavailable") expect(document.body).toHaveTextContent(lookup.reason);
  });
});

describe("28 day readmission flag in the slide-out", () => {
  it("flags a person discharged in the last 28 days, with the date and ward on expand", () => {
    renderDrawer({ initialPatientId: "PT-010" });
    const flag = screen.getByTestId("ward-referral-readmission");
    const toggle = within(flag).getByRole("button", { name: /28d readmission/ });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(flag).toHaveTextContent(/Discharged \d{1,2} \w{3} from /);
  });

  it("shows no flag for a person with no recent discharge", () => {
    renderDrawer({ initialPatientId: "PT-003" });
    expect(screen.queryByTestId("ward-referral-readmission")).not.toBeInTheDocument();
  });
});
