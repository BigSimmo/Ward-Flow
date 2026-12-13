import { fireEvent, render, screen, within } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { WF_PHONE_QUERY } from "@/components/wf/use-is-phone";
import { resolveSubjectPatient } from "@/components/ward-management/ward-patient-resolver";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";

import {
  ESCALATION_CONTACTS,
  URGENT_MARK_REASONS,
  escalationContactLabel,
} from "@/components/ward-management/ward-change-reasons";
import { ShortlistPanel } from "@/components/ward-management/coordinator/shortlist-panel";
import { useWardFlow, WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { URGENCY_LEVELS } from "@/components/ward-management/ward-model";
import { urgencyTierLabel } from "@/components/ward-management/ward-priority";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import { ToastProvider } from "@/components/wf";
import { wardAdmissions } from "@/components/ward-management/ward-admissions-seed";

/**
 * Task 6 (spec item 11). WF-308 is the real fixture's own second "nowhere eligible" movement at
 * NOW_ANCHOR (WF-009 is the first, and WF-009 already carries a recorded escalation — see
 * tests/ward-escalation.test.ts and tests/ward-escalation.dom.test.tsx), so it renders the
 * escalation form's "Record escalation" path rather than "Update escalation".
 */
const TARGET_MOVEMENT_ID = "WF-308";

/**
 * Mirrors `ClockAdvancer` in ward-escalation.dom.test.tsx and `ReferFirstMovement` in
 * ward-flow-queue-selection.dom.test.tsx: a thin sibling that reads the real provider state and
 * hands it to the component under test, so the suite exercises the real reducer and the real
 * fixture rather than a hand-built movement that could silently drift from what the reducer can
 * actually produce.
 */
function ShortlistHarness() {
  const { movements, units, bedReleases, leaveBeds, referrals, now, dispatch, configuration } = useWardFlow();
  const [selectedUnitId, setSelectedUnitId] = useState<string | undefined>(undefined);
  const movement = movements.find((candidate) => candidate.id === TARGET_MOVEMENT_ID);
  return (
    <ShortlistPanel
      movement={movement}
      now={now}
      units={units}
      bedReleases={bedReleases}
      leaveBeds={leaveBeds}
      admissions={wardAdmissions}
      referrals={referrals}
      selectedUnitId={selectedUnitId}
      onSelectUnit={setSelectedUnitId}
      dispatch={dispatch}
      parallelReferralCap={configuration.parallelReferralCap}
    />
  );
}

/**
 * Home redesign (30 Oct 2026): wards that take this person only with an override reason sit behind
 * their own disclosure, so the wards that fit lead. Opens it, as a coordinator would, when a test
 * needs one of those wards.
 */
function showOverrideWards() {
  const toggle = screen.queryByTestId("ward-shortlist-review-toggle");
  if (toggle && toggle.getAttribute("aria-expanded") !== "true") fireEvent.click(toggle);
}

function renderShortlist() {
  return render(
    <WardFlowProvider initialNow={NOW_ANCHOR}>
      <ShortlistHarness />
    </WardFlowProvider>,
  );
}

/** Scopes a query to the escalation `<section>` alone, never the whole document — the override
 *  form a few sections down also carries a `<textarea>`, and this suite must never mistake that
 *  unrelated control for evidence about the escalation form specifically. */
function escalationSection(container: HTMLElement): HTMLElement {
  const section = container.querySelector('section[aria-label="Escalation"]');
  if (!(section instanceof HTMLElement)) {
    throw new Error("Escalation section not found");
  }
  return section;
}

describe("ShortlistPanel escalation contact", () => {
  it("opens a fixed picker whose options are exactly ESCALATION_CONTACTS, in order", () => {
    const { container } = renderShortlist();

    fireEvent.click(screen.getByTestId("ward-shortlist-escalation-toggle"));

    const select = screen.getByTestId("ward-shortlist-escalation-contact");
    expect(select.tagName).toBe("SELECT");
    expect(select).toBeInstanceOf(HTMLSelectElement);

    // Finding 110: a blank "Choose who is being contacted" option first, then the fixed list.
    const optionValues = Array.from((select as HTMLSelectElement).options).map((option) => option.value);
    expect(optionValues).toEqual(["", ...ESCALATION_CONTACTS]);
    const optionText = Array.from((select as HTMLSelectElement).options).map((option) => option.textContent);
    // U29 (30 Nov 2026): the saved value is unchanged; the screen says "State bed desk".
    expect(optionText).toEqual(["Choose who is being contacted", ...ESCALATION_CONTACTS.map(escalationContactLabel)]);

    // The decisive proof this task exists for: no textarea and no free-text input anywhere in
    // the escalation form, scoped so the unrelated override-reason textarea elsewhere on this
    // same panel can never satisfy this assertion by accident.
    const section = escalationSection(container);
    expect(section.querySelectorAll("textarea")).toHaveLength(0);
    expect(section.querySelectorAll('input:not([type="hidden"])')).toHaveLength(0);
  });

  it("keeps the label wording and the existing test-id on the picker", () => {
    renderShortlist();
    fireEvent.click(screen.getByTestId("ward-shortlist-escalation-toggle"));

    const select = screen.getByLabelText("Role or service being contacted next");
    expect(select).toHaveAttribute("id", "ward-shortlist-escalation-contact");
    expect(select.getAttribute("data-testid")).toBe("ward-shortlist-escalation-contact");
  });

  it("dispatches RECORD_ESCALATION with one of the listed contacts, chosen from the picker", () => {
    renderShortlist();
    fireEvent.click(screen.getByTestId("ward-shortlist-escalation-toggle"));

    const select = screen.getByTestId("ward-shortlist-escalation-contact") as HTMLSelectElement;
    const chosen = "Duty psychiatrist";
    expect(ESCALATION_CONTACTS).toContain(chosen);
    fireEvent.change(select, { target: { value: chosen } });
    fireEvent.click(screen.getByTestId("ward-shortlist-escalation-submit"));

    // Read the real post-dispatch fact back from the movement, the same discipline every other
    // "did this really happen" assertion in this panel already holds to (`overrideSucceeded`,
    // the referral badges) — never a captured local flag.
    const record = screen.getByTestId("ward-shortlist-escalation-record");
    expect(record.textContent).toContain(`Contact: ${chosen}.`);
    // The submit button re-opens as "Update escalation" once a record exists — proof the
    // dispatch actually reached the reducer and stuck, not merely that the form closed.
    expect(screen.getByTestId("ward-shortlist-escalation-toggle").textContent).toBe("Update escalation");
  });

  // Finding 110 (27 Oct 2026): the picker opens blank, so nothing is recorded until a contact is chosen.
  it("opens the picker blank and keeps Record escalation unavailable, with its reason, until a contact is chosen", () => {
    renderShortlist();
    fireEvent.click(screen.getByTestId("ward-shortlist-escalation-toggle"));

    const select = screen.getByTestId("ward-shortlist-escalation-contact") as HTMLSelectElement;
    expect(select.value).toBe("");

    const submit = screen.getByTestId("ward-shortlist-escalation-submit");
    expect(submit).toHaveAttribute("aria-disabled", "true");
    expect(screen.getByText("Choose who is being contacted first")).toBeInTheDocument();
    fireEvent.click(submit);
    expect(screen.queryByTestId("ward-shortlist-escalation-record")).toBeNull();

    fireEvent.change(select, { target: { value: ESCALATION_CONTACTS[0] } });
    expect(submit).not.toHaveAttribute("aria-disabled");
    fireEvent.click(submit);
    expect(screen.getByTestId("ward-shortlist-escalation-record").textContent).toContain(
      `Contact: ${escalationContactLabel(ESCALATION_CONTACTS[0])}.`,
    );
  });
});

/**
 * Wave 1 referral corrections — the coordinator half of the same defect fixed in
 * `ward-ed-screen.dom.test.tsx`. This picker rendered a bare "1", "2", "3" with nothing saying
 * which end of the scale is urgent, on the one control that re-ranks a patient inside a queue
 * urgency now dominates.
 *
 * Read against `urgencyTierLabel` itself, never three remembered strings, so this is a guard on
 * "one spelling everywhere" rather than on the wording this test happens to hold.
 */
describe("ShortlistPanel urgency picker", () => {
  it("labels every urgency option with its direction, keeping the bare tier as the value", () => {
    renderShortlist();
    fireEvent.click(screen.getByTestId("ward-change-urgency-toggle"));

    const picker = screen.getByLabelText(
      `Urgency tier for ${seedPatientName(TARGET_MOVEMENT_ID)}`,
    ) as HTMLSelectElement;

    // Finding 156 (Josh, 27 Oct 2026): one control, with Urgent above tier 1.
    const optionText = [...picker.options].map((option) => option.textContent);
    expect(optionText).toEqual(["Urgent · ahead of tier 1", ...URGENCY_LEVELS.map((level) => urgencyTierLabel(level))]);

    // The VALUE stays the bare tier: the reducer and every value-reading test are unchanged.
    const optionValues = [...picker.options].map((option) => option.value);
    expect(optionValues).toEqual(["urgent", ...URGENCY_LEVELS.map((level) => String(level))]);

    // Non-vacuity: the labels really do carry a direction, so a `urgencyTierLabel` that returned
    // the bare tier again would fail here even though the first assertion still matched.
    expect(optionText).toContain("Tier 1 · most urgent");
    expect(optionText).toContain("Tier 3 · least urgent");
  });

  // Finding 156: choosing Urgent flags the patient, and asks why (the flag's own reason list).
  it("flags the patient urgent from the same control once a reason is chosen", () => {
    renderShortlist();
    fireEvent.click(screen.getByTestId("ward-change-urgency-toggle"));
    const picker = screen.getByLabelText(
      `Urgency tier for ${seedPatientName(TARGET_MOVEMENT_ID)}`,
    ) as HTMLSelectElement;
    fireEvent.change(picker, { target: { value: "urgent" } });
    const submit = screen.getByRole("button", { name: "Record urgency change" });
    expect(submit).toHaveAttribute("aria-disabled", "true");
    expect(screen.getByText("Choose why this is urgent first")).toBeInTheDocument();
    const reason = screen.getByLabelText("Why is this urgent?") as HTMLSelectElement;
    fireEvent.change(reason, { target: { value: URGENT_MARK_REASONS[0] } });
    expect(submit).not.toHaveAttribute("aria-disabled");
    expect(document.body.textContent).not.toContain("Flagged urgent");
    fireEvent.click(submit);
    // The badge reads "Flagged" with " urgent" in a screen reader span.
    expect(document.body.textContent).toContain("Flagged urgent");
  });

  // Finding 15: a tier change no longer needs a reason.
  it("records a tier change with no reason chosen", () => {
    renderShortlist();
    fireEvent.click(screen.getByTestId("ward-change-urgency-toggle"));
    const submit = screen.getByRole("button", { name: "Record urgency change" });
    expect(submit).not.toHaveAttribute("aria-disabled");
  });
});

/**
 * ⚠️ THE OVERRIDE FORM MUST STATE WHY THE BED FAILED — WRITTEN AFTER LOOKING AT THE SCREEN,
 * NOT BEFORE.
 *
 * The owner ruled "keep advising and let the clinician decide". Until 2026-09-02 the reason
 * reached a sighted mouse user only as a `title` tooltip on a button they cannot click, plus an
 * `sr-only` span — invisible on a touch screen, invisible by keyboard, invisible after scrolling.
 * So at the one irreversible moment, for a large class of users, the advice was not legible at all.
 *
 * ⚠️ THIS TEST DELIBERATELY ASSERTS ON RENDERED TEXT, AND THAT IS THE WHOLE POINT. A test asserting
 * the reason string is merely "present" passes on a `title` attribute nobody on a touchscreen can
 * reach — so it would certify the exact defect it was written to prevent. Ward Verifier made that
 * argument, and it is why both cases below were opened in a real browser at `http://localhost:4215`
 * BEFORE this file was written. What was seen:
 *   - `WF-009` (referable stage, candidate already declined) -> "Ward 2K — Not eligible:
 *     Already declined this movement"
 *   - `WF-011` (bed pulled, every candidate eligible) -> "WF-011 cannot be referred while it is bed
 *     pulled — referral is only available while placement is requested or a destination is under
 *     review."
 *
 * ⚠️ AND TWO CASES, BECAUSE ONE OF THEM WAS MISSED THE FIRST TIME. Refer has two independent
 * blockers — an ineligible ward, and a non-referable stage — and `canOverride` carries neither
 * guard, so both reach this form. The first version of the fix keyed on the ineligible ward alone,
 * and a coordinator overriding a stage block read nothing at all.
 */
describe("the override form says what the bed failed on, in text a coordinator can read", () => {
  // Both discovered from the seed rather than assumed: `WF-009` is at `destination_review` with
  // three candidates that have already declined it; `WF-011` is at `pulled` with three eligible
  // candidates. Picking a movement that happened to have neither would make every assertion below
  // vacuous, which is what the non-vacuity checks guard against.
  const INELIGIBLE_CANDIDATE_MOVEMENT = "WF-009";
  const NON_REFERABLE_STAGE_MOVEMENT = "WF-011";

  function OverrideHarness({ movementId }: { movementId: string }) {
    const { movements, units, bedReleases, leaveBeds, referrals, now, dispatch, configuration } = useWardFlow();
    const [selectedUnitId, setSelectedUnitId] = useState<string | undefined>(undefined);
    return (
      <ShortlistPanel
        movement={movements.find((candidate) => candidate.id === movementId)}
        now={now}
        units={units}
        bedReleases={bedReleases}
        leaveBeds={leaveBeds}
        admissions={wardAdmissions}
        referrals={referrals}
        selectedUnitId={selectedUnitId}
        onSelectUnit={setSelectedUnitId}
        dispatch={dispatch}
        parallelReferralCap={configuration.parallelReferralCap}
      />
    );
  }

  /**
   * Selects the first candidate, opens Override, and hands back the form's reason block.
   *
   * ⚠️ `expectEligible` IS THE NON-VACUITY GUARD AND IT REPLACES A WEAKER ONE I WROTE FIRST.
   *
   * The original checked only that SOME candidate existed, then clicked the first one. But each
   * test below depends on the clicked candidate's own verdict: the ineligible test needs the first
   * candidate to be INELIGIBLE, and if it happened to be eligible then `firstIneligibleSelected`
   * is `undefined`, the sentence CORRECTLY does not render, and the test would pass having
   * asserted nothing at all. The stage test needs the opposite — every candidate eligible — or it
   * cannot tell the stage reason from the ineligibility one.
   *
   * ⚠️ So the guard is now on the property the test rests on, not on the list being non-empty.
   * I found the weakness myself and distrusted it; Ward Verifier confirmed it and said fix it
   * first, which was right.
   */
  function openOverrideFor(movementId: string, expectEligible: boolean): HTMLElement {
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <OverrideHarness movementId={movementId} />
      </WardFlowProvider>,
    );
    // L3 (12 Oct 2026): an accepted movement leads with its next step; the bed list is behind
    // "Find another bed", which keeps the override path reachable.
    const another = screen.queryByTestId("ward-shortlist-find-another-bed");
    if (another) fireEvent.click(another);
    showOverrideWards();
    const candidates = screen.getAllByTestId(/^ward-shortlist-candidate-/);
    expect(candidates.length, `${movementId} offers no candidate, so nothing below is exercised`).toBeGreaterThan(0);

    // The candidate card says "Eligible now" for a passing ward, which is the same string a
    // coordinator reads — so this guard checks what the screen states, not a verdict recomputed
    // here that could agree with the code while both are wrong.
    // ⚠️ SECOND WEAKNESS IN THE SAME GUARD, and the first one is documented above. "Not eligible
    // now" STOPPED MEANING "needs an override" the moment the previously-declined bucket arrived.
    // Such a ward reads as not-eligible on its card and is nonetheless referable with NOTHING
    // recorded, so it has no gate to name and the reason block correctly does not render for it.
    // WF-009's first candidate is now exactly such a ward, which turned this test red — for the
    // right reason, on a real behaviour change, rather than because anything here was broken.
    //
    // ⚠️ The guard now selects on the property the test RESTS on — a ward a recorded reason could
    // actually place — instead of on the absence of one string.
    const eligibleNow = (row: HTMLElement) => /Eligible now/.test(row.textContent ?? "");
    const onlyDeclined = (row: HTMLElement) => /Already declined this movement/.test(row.textContent ?? "");
    // D-328: a full ward that fits is referable with nothing recorded, so it is not one either.
    const waitsForBed = (row: HTMLElement) => /wait for a bed/.test(row.textContent ?? "");
    const chosen = expectEligible
      ? candidates[0]
      : candidates.find((row) => !eligibleNow(row) && !onlyDeclined(row) && !waitsForBed(row));
    expect(
      chosen,
      `${movementId} offers no candidate that a recorded reason could place — every row is either ` +
        `eligible outright or only previously declined — so the block below would hold over nothing`,
    ).toBeDefined();
    expect(
      eligibleNow(chosen as HTMLElement),
      `${movementId}'s chosen candidate is ${expectEligible ? "not eligible" : "eligible"}, which is ` +
        `the opposite of what this test needs — so the assertion below would hold for the wrong ` +
        `reason, or hold over nothing at all`,
    ).toBe(expectEligible);

    fireEvent.click(chosen as HTMLElement);
    fireEvent.click(screen.getByTestId("ward-shortlist-override-toggle"));
    return screen.getByTestId("ward-shortlist-override-reasons");
  }

  it("names the ward and the gate it failed, as text rather than as a tooltip", () => {
    const block = openOverrideFor(INELIGIBLE_CANDIDATE_MOVEMENT, false);
    const line = screen.getByTestId("ward-shortlist-override-failing-gate");

    expect(
      line.textContent,
      "the failing gate is not named at the moment of the override, so the coordinator commits an " +
        "irreversible act without being told what the bed failed on",
    ).toContain("Not eligible");

    // ⚠️ THE DISCRIMINATOR: a `title` would satisfy "the reason is present" and reach nobody on a
    // touch screen. Rendered text is the requirement, so the absence of the attribute is asserted
    // rather than assumed.
    expect(
      line.getAttribute("title"),
      "the reason has gone back to being a tooltip, which is invisible on touch, invisible by " +
        "keyboard, and the exact defect this block replaced",
    ).toBeNull();
    expect(block.textContent?.trim().length, "the block renders but says nothing").toBeGreaterThan(0);
  });

  // L3 / decision 3 (site review, 12 Oct 2026): once a destination has accepted, the card leads
  // with the one next step, not the bed list and Refer. WF-011 is accepted and its bed is held, so
  // the next step is booking transport.
  it("swaps an accepted patient's card to the next step, with the bed list one tap away", () => {
    const seeded = seedWardFlowState().movements.find((candidate) => candidate.id === NON_REFERABLE_STAGE_MOVEMENT);
    expect(seeded?.acceptedUnitId, "WF-011 must be accepted for this to test anything").toBeDefined();
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <OverrideHarness movementId={NON_REFERABLE_STAGE_MOVEMENT} />
      </WardFlowProvider>,
    );
    const step = screen.getByTestId("ward-shortlist-next-step");
    expect(step).toHaveAttribute("data-step", seeded?.transport ? "booked" : "book");
    expect(screen.queryAllByTestId(/^ward-shortlist-candidate-/)).toHaveLength(0);
    expect(screen.queryByTestId("ward-shortlist-refer")).toBeNull();
    fireEvent.click(screen.getByTestId("ward-shortlist-find-another-bed"));
    expect(screen.getAllByTestId(/^ward-shortlist-candidate-/).length).toBeGreaterThan(0);
  });

  it("states a non-referable stage too, which the first version of this block did not", () => {
    const block = openOverrideFor(NON_REFERABLE_STAGE_MOVEMENT, true);
    const line = screen.getByTestId("ward-shortlist-override-stage-block");

    expect(
      line.textContent,
      "a coordinator overriding a stage block — a documented, intended path — opens the form and " +
        "is told nothing, which is the same silence at the same moment from the other cause",
    ).toContain("cannot be referred");
    expect(
      line.getAttribute("title"),
      "the stage reason has become a tooltip, invisible to exactly the users this was built for",
    ).toBeNull();
    // D-39: the stage block names no WF journey number.
    expect(block.textContent).toContain("This patient cannot be referred");
    expect(block.textContent).not.toContain(NON_REFERABLE_STAGE_MOVEMENT);
  });
});

/**
 * RA1 (item 18, owner answer 18, 2026-09-17). "In the shortlist, live wards are pre-selected and
 * locked, and cannot be silently unticked." `REFER_TO_UNITS` used to be dispatched with only
 * `referTargets` — a selection that started EMPTY on every render — so a re-referral silently sent
 * "the coordinator's new picks" as though it were "the whole desired list", dropping any live ward
 * not re-clicked. The candidate row itself now shows a live ward pre-pressed and refuses to toggle
 * it off; taking one back is the separate "Withdraw this request" control among the referral
 * badges, which asks for a reason first.
 *
 * WF-009 — real fixture, `destination_review`, already exhaustively declined across the secure
 * adult network (`ward-movements.ts`) but still referable without an override (a previously
 * declined ward needs no recorded reason, owner ruling 2026-09-02) — the same movement
 * `tests/ward-re-referral-adds.test.ts` proves the reducer half against.
 */
describe("ShortlistPanel: live referrals are pre-selected and locked (RA1, item 18)", () => {
  const RE_REFER_MOVEMENT_ID = "WF-009";
  const UNIT_A = "rph-adult-secure";
  const UNIT_B = "fsh-adult-secure";

  function ReReferHarness() {
    const { movements, units, bedReleases, leaveBeds, referrals, now, dispatch, configuration } = useWardFlow();
    const [selectedUnitId, setSelectedUnitId] = useState<string | undefined>(undefined);
    const movement = movements.find((candidate) => candidate.id === RE_REFER_MOVEMENT_ID);
    return (
      <ShortlistPanel
        movement={movement}
        now={now}
        units={units}
        bedReleases={bedReleases}
        leaveBeds={leaveBeds}
        admissions={wardAdmissions}
        referrals={referrals}
        selectedUnitId={selectedUnitId}
        onSelectUnit={setSelectedUnitId}
        dispatch={dispatch}
        parallelReferralCap={configuration.parallelReferralCap}
      />
    );
  }

  function renderReRefer() {
    return render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <ReReferHarness />
      </WardFlowProvider>,
    );
  }

  /** Refers WF-009 to A and B through the real candidate rows — never a bare dispatch — so this
   *  suite proves what a coordinator can actually click, not merely what the reducer accepts. */
  function referBothThroughTheScreen() {
    renderReRefer();
    showOverrideWards();
    fireEvent.click(screen.getByTestId(`ward-shortlist-candidate-${UNIT_A}`));
    fireEvent.click(screen.getByTestId(`ward-shortlist-candidate-${UNIT_B}`));
    fireEvent.click(screen.getByTestId("ward-shortlist-refer"));
  }

  it("shows both live wards pressed and labelled 'Referred', and clicking one again does not unrefer it", () => {
    referBothThroughTheScreen();

    const rowA = screen.getByTestId(`ward-shortlist-candidate-${UNIT_A}`);
    expect(rowA.getAttribute("aria-pressed")).toBe("true");
    expect(rowA.getAttribute("data-live")).toBe("true");
    expect(rowA.textContent).toContain("Referred");

    // The click that would have toggled a plain selection off is a no-op for a live ward — the
    // structural guard in `toggleReferTarget`, proved from the screen rather than from the function.
    fireEvent.click(rowA);
    expect(rowA.getAttribute("aria-pressed")).toBe("true");
    expect(rowA.getAttribute("data-live")).toBe("true");
    expect(screen.getAllByTestId("ward-shortlist-referred-badge")).toHaveLength(2);
  });

  it("withdraws exactly the named ward once a reason is chosen, and leaves the other live", () => {
    referBothThroughTheScreen();
    expect(screen.getAllByTestId("ward-shortlist-referred-badge")).toHaveLength(2);

    fireEvent.click(screen.getByTestId(`ward-shortlist-withdraw-toggle-${UNIT_B}`));
    const submit = screen.getByTestId(`ward-shortlist-withdraw-submit-${UNIT_B}`);
    expect(submit.getAttribute("aria-disabled"), "no reason chosen yet").toBe("true");
    // Finding 117: the toggle asks, and the submit names the ward it withdraws from.
    expect(screen.getByTestId(`ward-shortlist-withdraw-toggle-${UNIT_B}`).textContent).toBe("Withdraw this request?");
    expect(submit.textContent).toMatch(/^Withdraw request to /u);
    expect(screen.getByText("Choose a reason to withdraw this request")).toBeInTheDocument();

    const select = screen.getByTestId(`ward-shortlist-withdraw-reason-${UNIT_B}`) as HTMLSelectElement;
    fireEvent.change(select, { target: { value: "bed_no_longer_available" } });
    expect(screen.getByTestId(`ward-shortlist-withdraw-submit-${UNIT_B}`).getAttribute("aria-disabled")).toBeNull();
    fireEvent.click(screen.getByTestId(`ward-shortlist-withdraw-submit-${UNIT_B}`));

    // B is gone from the live badges; A is still there, real post-dispatch state, never a captured
    // local flag — the same discipline `handleRefer`'s own doc comment holds this whole panel to.
    expect(screen.getAllByTestId("ward-shortlist-referred-badge")).toHaveLength(1);
    // The badge must still say WHICH HOSPITAL. This used to hold for free, because the demo
    // ward was called "RPH Adult Secure" -- the site code was inside the ward name. Real ward
    // names do not carry their hospital ("Ward 2K", "Moodjar", "Maali"), so a label showing the
    // ward alone is ambiguous across the network. The badge names the site explicitly now.
    expect(screen.getByTestId("ward-shortlist-referred-badge").textContent).toContain("Royal Perth Hospital");
    expect(screen.queryByTestId(`ward-shortlist-candidate-${UNIT_B}`)?.getAttribute("data-live")).not.toBe("true");
  });

  it("never submits with no reason chosen", () => {
    referBothThroughTheScreen();
    fireEvent.click(screen.getByTestId(`ward-shortlist-withdraw-toggle-${UNIT_A}`));
    fireEvent.click(screen.getByTestId(`ward-shortlist-withdraw-submit-${UNIT_A}`));
    // Still both live — the aria-disabled submit refused to act on an empty selection.
    expect(screen.getAllByTestId("ward-shortlist-referred-badge")).toHaveLength(2);
  });
});

// Owner, 26 Sept 2026: labels name the patient, resolved from the seed register, not the WF number.
function seedPatientName(movementId: string): string {
  const seed = seedWardFlowState();
  return resolveSubjectPatient(
    seed.movements.find((movement) => movement.id === movementId),
    seed,
  ).displayName;
}

describe("ShortlistPanel record forms (audit A4-01)", () => {
  it("holds an open urgency form like a popup, so its save is checked against what it opened on", async () => {
    const { openSheetHandles } = await import("@/components/wf/sheet-focus");
    renderShortlist();
    const before = openSheetHandles().length;
    fireEvent.click(screen.getByTestId("ward-change-urgency-toggle"));
    expect(openSheetHandles().length).toBe(before + 1);
    fireEvent.click(screen.getByTestId("ward-change-urgency-toggle"));
    expect(openSheetHandles().length).toBe(before);
  });
});

// Usability review, Josh approved 24 Oct 2026: a greyed action names its blocker beside it, with
// its fix when the fix is on this screen; the full sentence stays its accessible description.
describe("ShortlistPanel greyed Override", () => {
  it("names why in visible words, keeps the full sentence for screen readers, and Choose a ward goes to the list", () => {
    Element.prototype.scrollIntoView = vi.fn();
    renderShortlist();
    const override = screen.getByTestId("ward-shortlist-override-toggle");
    expect(override.getAttribute("aria-disabled")).toBe("true");
    const description = document.getElementById(override.getAttribute("aria-describedby")!);
    expect(description?.textContent).toBe(override.title);
    expect(screen.getByTestId("ward-placement-override-why").textContent).toContain(
      "Override needs a ward chosen first",
    );
    fireEvent.click(screen.getByTestId("ward-placement-override-fix"));
    expect(document.activeElement?.getAttribute("data-testid")).toMatch(/^ward-shortlist-candidate-/);
  });

  it("Choose a ward opens a collapsed Candidates list before going to it", () => {
    Element.prototype.scrollIntoView = vi.fn();
    renderShortlist();
    const toggle = within(screen.getByRole("region", { name: "Candidate units" })).getAllByRole("button")[0]!;
    fireEvent.click(toggle);
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(screen.getByTestId("ward-placement-override-fix"));
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    expect(document.activeElement?.getAttribute("data-testid")).toMatch(/^ward-shortlist-candidate-/);
  });

  it("on phone, Override with no ward chosen takes the person to the ward list", () => {
    vi.stubGlobal(
      "matchMedia",
      vi.fn((query: string) => ({
        matches: query === WF_PHONE_QUERY,
        media: query,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })),
    );
    Element.prototype.scrollIntoView = vi.fn();
    try {
      renderShortlist();
      const override = screen.getByTestId("ward-shortlist-override-toggle");
      expect(override.getAttribute("aria-disabled")).toBeNull();
      fireEvent.click(override);
      // Before the 24 Oct fix the jump started from the button itself, matched it, and went nowhere.
      expect(document.activeElement?.getAttribute("data-testid")).toMatch(/^ward-shortlist-candidate-/);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

/** Item 195 (Josh, 14 Nov 2026): Refer offers Undo on its toast, as Activity does when signed in. */
describe("ShortlistPanel: Refer offers Undo (item 195)", () => {
  function UndoHarness() {
    const { movements, units, bedReleases, leaveBeds, referrals, now, dispatch, configuration } = useWardFlow();
    const [selectedUnitId, setSelectedUnitId] = useState<string | undefined>(undefined);
    return (
      <>
        <output data-testid="referred-count">
          {movements.find((candidate) => candidate.id === "WF-009")?.referredUnitIds.length ?? -1}
        </output>
        <ShortlistPanel
          movement={movements.find((candidate) => candidate.id === "WF-009")}
          now={now}
          units={units}
          bedReleases={bedReleases}
          leaveBeds={leaveBeds}
          admissions={wardAdmissions}
          referrals={referrals}
          selectedUnitId={selectedUnitId}
          onSelectUnit={setSelectedUnitId}
          dispatch={dispatch}
          parallelReferralCap={configuration.parallelReferralCap}
        />
      </>
    );
  }

  it("refers, then Undo takes the referral back", () => {
    render(
      <ToastProvider>
        <WardFlowProvider initialNow={NOW_ANCHOR}>
          <UndoHarness />
        </WardFlowProvider>
      </ToastProvider>,
    );
    const before = Number(screen.getByTestId("referred-count").textContent);
    showOverrideWards();
    fireEvent.click(screen.getByTestId("ward-shortlist-candidate-rph-adult-secure"));
    fireEvent.click(screen.getByTestId("ward-shortlist-refer"));
    expect(Number(screen.getByTestId("referred-count").textContent)).toBe(before + 1);
    expect(screen.getByRole("button", { name: "Undo" }).parentElement?.parentElement?.textContent).toMatch(
      /^Asked wards about .*Waiting for their answer/u,
    );
    fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    expect(Number(screen.getByTestId("referred-count").textContent)).toBe(before);
  });
});
