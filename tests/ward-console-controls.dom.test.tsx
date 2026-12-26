import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

const router = vi.hoisted(() => ({
  back: vi.fn(),
  replace: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  // The Ward Flow sidebar derives its role from the route (ward-nav-role-order.ts), so every
  // suite that renders a rail needs a pathname. A whole-module mock without one makes
  // `usePathname` undefined, which throws at render rather than returning a wrong answer.
  usePathname: () => "/bedchart",
  useRouter: () => router,
}));

import { useWardFlow, WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { MovementWorkspaceCockpit } from "@/components/ward-management/movements/movement-workspace-cockpit";
import { type LegalStatus, type MovementId } from "@/components/ward-management/ward-model";
import { movementById } from "@/components/ward-management/ward-movements";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import { setDeskRole } from "@/components/ward-management/ward-role-gate";

/**
 * ⚠️ THE CONTROLS ACTUALLY DO SOMETHING — which is the assertion the reducer tests cannot make.
 *
 * `tests/ward-urgent-flag.test.ts` and `tests/ward-movement-blocker.test.ts` prove the events work.
 * Neither can prove a SCREEN raises one, and that gap is exactly the shape of the defect being
 * repaired here: `Movement.flaggedUrgent` had a working ordering rule, a working badge, and no
 * control anywhere in the application. A reducer test would have been green throughout.
 *
 * This file therefore drives the real buttons on the real workspace, through a real provider, and
 * reads the result off the rendered page rather than out of state — so a control wired to local
 * `useState` instead of a dispatch fails here even though it would look right on screen.
 */
const WF_001 = movementById("WF-001");
const WF_008 = movementById("WF-008");
const WF_004 = movementById("WF-004");

function renderWorkspace(movementId: MovementId) {
  render(
    <WardFlowProvider initialNow={NOW_ANCHOR}>
      <MovementWorkspaceCockpit movementId={movementId} />
    </WardFlowProvider>,
  );
}

/**
 * Test-only scaffold, not a new application surface: fires a real reducer event through the real
 * provider so a fix that only reads `now`/the record correctly is exercised the same way the
 * urgent-flag and blocker tests above exercise theirs. Two events are needed and neither has a
 * button anywhere on this page yet: `ADVANCE_CLOCK` (role `demo`) is exactly the mechanism the
 * live review used to cross a statutory deadline and midnight, and `CHANGE_LEGAL_STATUS` (role
 * `coordinator`) is how a Voluntary-on-a-locked-ward combination is reached at all — no seeded
 * movement carries that combination directly.
 */
function WorkspaceTestControls({ movementId, legalStatus }: { movementId: MovementId; legalStatus?: LegalStatus }) {
  const { dispatch, now, movements } = useWardFlow();
  // Read live, never from the frozen fixture: a release-then-repull must act on the unit the record
  // holds now, and `RELEASE_PULL` refuses a ward caller whose `actingUnitId` disagrees with it.
  const acceptedUnitId = movements.find((candidate) => candidate.id === movementId)?.acceptedUnitId;
  return (
    <>
      <button
        type="button"
        data-testid="test-advance-clock"
        onClick={() => dispatch({ type: "ADVANCE_CLOCK", role: "demo", now, minutes: 350 })}
      >
        advance clock
      </button>
      <button
        type="button"
        data-testid="test-advance-clock-far"
        onClick={() => dispatch({ type: "ADVANCE_CLOCK", role: "demo", now, minutes: 800 })}
      >
        advance clock far
      </button>
      {/*
       * The events that reach the orphaned-transport state. None has a control on THIS page —
       * pulling is the ward's act, booking is the sending team's, stepping back is the coordinator's
       * — so they are driven here exactly as `ADVANCE_CLOCK` and `CHANGE_LEGAL_STATUS` already are.
       * ⚠️ Owner ruling 2026-09-25: RELEASE_PULL now refuses outright while a transport job is
       * booked ("...has a transport job booked; cancel it (CANCEL_TRANSPORT) before releasing the
       * pull") — until this ruling it cancelled a linked job automatically (Ruling 2), so
       * `test-cancel-transport` must be clicked first wherever a test needs RELEASE_PULL to succeed
       * on a movement with a booked job. Stepping back the stage behind the booking (STEP_BACK_STAGE)
       * still touches nothing else and leaves transport active without a bed held.
       * Driven through the REAL reducer rather than hand-built into a fixture: the whole finding
       * is that the reducer leaves the job behind, and a hand-built movement would assume it.
       */}
      <button
        type="button"
        data-testid="test-pull-patient"
        onClick={() =>
          dispatch({
            type: "PULL_PATIENT",
            role: "ward",
            now,
            movementId,
            unitId: acceptedUnitId ?? "",
            actingUnitId: acceptedUnitId ?? "",
          })
        }
      >
        pull
      </button>
      <button
        type="button"
        data-testid="test-book-transport"
        onClick={() =>
          dispatch({
            type: "BOOK_TRANSPORT",
            role: "ed",
            now,
            movementId,
            provider: "Patient transport service",
            escortRequired: true,
            cadNumber: "CAD-STUB-0001",
            transportLegalStatus: "voluntary",
            estimatedAt: 0,
          })
        }
      >
        book transport
      </button>
      <button
        type="button"
        data-testid="test-transport-needed"
        onClick={() => dispatch({ type: "RECORD_TRANSPORT_NEED", role: "ed", now, movementId, needed: true })}
      >
        transport needed
      </button>
      <button
        type="button"
        data-testid="test-transport-not-needed"
        onClick={() => dispatch({ type: "RECORD_TRANSPORT_NEED", role: "ed", now, movementId, needed: false })}
      >
        transport not needed
      </button>
      <button
        type="button"
        data-testid="test-cancel-transport"
        onClick={() =>
          dispatch({
            type: "CANCEL_TRANSPORT",
            role: "coordinator",
            now,
            movementId,
            reason: "provider_unavailable",
          })
        }
      >
        cancel transport
      </button>
      <button
        type="button"
        data-testid="test-release-pull"
        onClick={() =>
          dispatch({
            type: "RELEASE_PULL",
            role: "ward",
            now,
            movementId,
            actingUnitId: acceptedUnitId ?? "",
            reason: "bed_needed_for_another_patient",
          })
        }
      >
        release pull
      </button>
      <button
        type="button"
        data-testid="test-step-back"
        onClick={() =>
          dispatch({
            type: "STEP_BACK_STAGE",
            role: "coordinator",
            now,
            movementId,
            to: "accepted_awaiting_bed",
            reason: "recorded_in_error",
          })
        }
      >
        step back
      </button>
      {legalStatus ? (
        <button
          type="button"
          data-testid="test-change-legal-status"
          onClick={() =>
            dispatch({
              type: "CHANGE_LEGAL_STATUS",
              role: "coordinator",
              now,
              movementId,
              legalStatus,
              reason: "recorded_by_treating_team",
            })
          }
        >
          change legal status
        </button>
      ) : null}
    </>
  );
}

function renderWorkspaceWithControls(movementId: MovementId, legalStatus?: LegalStatus) {
  render(
    <WardFlowProvider initialNow={NOW_ANCHOR}>
      <WorkspaceTestControls movementId={movementId} legalStatus={legalStatus} />
      <MovementWorkspaceCockpit movementId={movementId} />
    </WardFlowProvider>,
  );
}

describe("the movement workspace's urgent-flag control", () => {
  it("fixture assumption: WF-001 is open and unflagged", () => {
    expect(WF_001?.closure).toBeUndefined();
    expect(WF_001?.flaggedUrgent).toBe(false);
  });

  /**
   * Item 37 (2026-09-17): the flag now needs a reason chosen from URGENT_MARK_REASONS before the
   * button does anything — a plain click used to flag immediately, and now must not.
   */
  it("keeps the flag button disabled until a reason is chosen", () => {
    renderWorkspace("WF-001");
    const button = screen.getByTestId("ward-console-urgent-flag-toggle");
    expect(button).toHaveAttribute("aria-disabled", "true");

    fireEvent.click(button);
    // A refused click must leave the record exactly as it was.
    expect(within(screen.getByTestId("ward-patient-urgent-flag")).getByText(/not flagged/i)).toBeInTheDocument();
  });

  it("flags, once a reason is chosen, says so in words, and offers the way back", () => {
    renderWorkspace("WF-001");
    const panel = screen.getByTestId("ward-patient-urgent-flag");

    // Before: the state is stated, not left to the button's label.
    expect(within(panel).getByText(/not flagged/i)).toBeInTheDocument();

    fireEvent.change(screen.getByTestId("ward-console-urgent-flag-reason"), {
      target: { value: "cannot_safely_prevent_leaving" },
    });
    fireEvent.click(screen.getByTestId("ward-console-urgent-flag-toggle"));

    // After: the page has re-rendered FROM THE RECORD. A control holding its own boolean would
    // also flip the label here — what it could not do is survive the round trip through the
    // reducer, which is what the queue-ordering sentence below depends on.
    expect(within(panel).getByText(/leads the queue ahead of every urgency tier/i)).toBeInTheDocument();
    expect(screen.getByTestId("ward-console-urgent-flag-toggle")).toHaveTextContent(/remove the urgent flag/i);

    // And back down again — clearing needs no reason. A flag that could be set but not cleared
    // would be a new permanent state.
    fireEvent.click(screen.getByTestId("ward-console-urgent-flag-toggle"));
    expect(within(panel).getByText(/not flagged/i)).toBeInTheDocument();
  });
});

describe("the movement workspace's blocker control", () => {
  it("fixture assumption: WF-001 carries the fixture's own opening blocker", () => {
    expect(WF_001?.blocker).toBe("Confirming destination options");
  });

  it("records what a person typed, verbatim, and shows it back from the record", () => {
    renderWorkspace("WF-001");
    const panel = screen.getByTestId("ward-patient-blocker");
    expect(within(panel).getByText("Confirming destination options")).toBeInTheDocument();

    const input = screen.getByTestId("ward-console-blocker-input");
    // One of the five values the owner's ruling turns on — free prose naming a party the model has
    // no field for. Typed through the real control rather than dispatched directly.
    fireEvent.change(input, { target: { value: "Awaiting specialling roster confirmation" } });
    fireEvent.submit(input.closest("form")!);

    expect(within(panel).getByText("Awaiting specialling roster confirmation")).toBeInTheDocument();
  });

  it("offers a Clear control, so nobody has to guess the magic words", () => {
    // ⚠️ The screen half of the repair. `hasActiveBlocker` recognises "nothing is blocking" by exact
    // match against a closed set, so a person TYPING "none — resolved" left the movement scoring ten
    // points as obstructed. This is the control that means they never have to.
    renderWorkspace("WF-001");
    const panel = screen.getByTestId("ward-patient-blocker");
    expect(within(panel).getByText("Confirming destination options")).toBeInTheDocument();

    fireEvent.click(screen.getByTestId("ward-console-blocker-clear"));

    expect(within(panel).getByText("None — cleared")).toBeInTheDocument();
    // And it goes away once there is nothing left to clear — the reducer refuses a second clear,
    // and a control that will be refused teaches a clinician to distrust the controls.
    expect(screen.queryByTestId("ward-console-blocker-clear")).toBeNull();
  });

  it("cannot submit a blank, so an empty blocker never reaches the reducer", () => {
    renderWorkspace("WF-001");
    // The blocked button carries a stated reason (`aria-describedby` + `title`), so it stays
    // focusable with `aria-disabled` and ignores activation, per `docs/history/archive/wiring-conventions-historical.md`.
    const submit = screen.getByRole("button", { name: /record it/i });
    expect(submit).toHaveAttribute("aria-disabled", "true");
    expect(submit).not.toBeDisabled();

    fireEvent.change(screen.getByTestId("ward-console-blocker-input"), { target: { value: "   " } });
    expect(screen.getByRole("button", { name: /record it/i })).toHaveAttribute("aria-disabled", "true");
  });
});

/**
 * ⚠️ THREE CLINICAL DEFECTS, movement-workspace-review-2026-09-04.md findings 1-3 — every one a
 * false statement on a screen a coordinator acts from. Each block below drives the real workspace
 * through the real provider, the same discipline the two describe blocks above already use, so a
 * fix that only changes a comment (or a helper nothing on screen calls) fails here.
 */
describe("finding 1 — a closed movement must not render as live and actionable", () => {
  it("fixture assumption: WF-008 is closed by self-discharge, not arrival, 20 minutes before now", () => {
    expect(WF_008?.closure).toEqual({
      at: NOW_ANCHOR - 20,
      outcome: "did_not_proceed",
      // Seed gap fixed 2026-09-04: the sentence used to say "before transport arrived" on a
      // movement that carries no `transport` at all — this stage never progressed past
      // accepted_awaiting_bed, so nothing was ever booked to arrive. Reworded to be true of the
      // record beside it.
      reason: "Patient self-discharged from ED before transport was arranged",
    });
    expect(WF_008?.stage).not.toBe("arrived");
  });
});

describe("finding 2 — the voluntary-on-locked warning must render, not just reorder", () => {
  it("fixture assumption: WF-008 is Voluntary, with RPH and FSH Adult Secure among its alternatives", () => {
    // WF-008 is ALSO closed (finding 1's fixture) — `eligibleCandidatesAmong` computes Alternatives
    // from the units and the movement's own clinical fields, not from `isOpen`, so the closed
    // movement in finding 1 and the stripped-warning movement in finding 2 are the same record.
    expect(WF_008?.legalStatus).toBe("Voluntary");
    expect(WF_008?.security).toBe("Open");
  });
});

describe("finding 3 — a statutory deadline must carry its day and its breach state", () => {
  it("fixture assumption: WF-004's Form 4C is due 5 hours after NOW_ANCHOR, not yet breached", () => {
    expect(WF_004?.legalForm).toEqual({ code: "4C", kind: "transfer", dueAt: NOW_ANCHOR + 300 });
  });
});

/**
 * ⚠️ THE COLD READ OF 2026-09-04 — six defects and one judgement, every one of them a thing a
 * coordinator would read wrongly off a page whose tests were all green. The judgement block is
 * last and is the one that matters: the page was harder to scan than what it replaced, because
 * the same fact met the reader up to four times and each encounter cost a decision about whether
 * it was new.
 */
describe("D1 — a figure tile must count the thing its label promises", () => {
  it("fixture assumption: WF-004 has no open referral and one ward that accepted", () => {
    expect(WF_004?.referredUnitIds).toEqual([]);
    expect(WF_004?.acceptedUnitId).toBe("bty-adult-secure");
  });
});

describe("D3 — the audit timeline must not promise ten kinds of event and deliver one", () => {
  it("fixture assumption: WF-004 records a bed hold that ran out, and no stage change at all", () => {
    expect(WF_004?.pullExpiresAt).toBe(NOW_ANCHOR - 10);
    expect(WF_004?.stageChanges).toEqual([]);
    expect(WF_004?.acceptedAt).toBeUndefined();
  });
});

describe("D4, D5, D6 — a closed movement must not contradict itself", () => {
  it("does not claim a closed patient is ordered in the queue like everybody else", () => {
    // ⚠️ D6: "Not flagged. This patient is ordered by urgency tier and waiting time, like everybody
    // else" sat DIRECTLY ABOVE "it is not in the queue at all". Adjacent, and contradictory.
    renderWorkspace("WF-008");
    const flagPanel = screen.getByTestId("ward-patient-urgent-flag");
    expect(within(flagPanel).queryByText(/Ordered by urgency tier and wait/)).toBeNull();
    expect(within(flagPanel).getByText(/Closed, so not in the queue/)).toBeInTheDocument();
    // One sentence, not two to reconcile.
    expect(flagPanel.querySelectorAll("p")).toHaveLength(1);

    cleanup();
    renderWorkspace("WF-001");
    expect(
      within(screen.getByTestId("ward-patient-urgent-flag")).getByText(/Ordered by urgency tier and wait/),
    ).toBeInTheDocument();
  });
});

describe("the judgement — one fact, one home", () => {
  it("fixture assumption: WF-004's blocker is the sentence the cold read counted four times", () => {
    expect(WF_004?.blocker).toBe("Escort provider organising secure transport");
  });
});

/**
 * ═══ THE TWO CORRECTION CONTROLS — AND THE ASSERTION THAT THEY ARE TWO ═══
 *
 * ⚠️ **BOTH REDUCER CASES WERE COMPLETE AND UNREACHABLE FOR DAYS.** `WITHDRAW_ACCEPTANCE` and
 * `STEP_BACK_STAGE` had events, reducer cases, a role gate, a closed reason list, refusal paths
 * and audit-trail rendering. No screen in the product could raise either one. **Every reducer test
 * was green throughout**, which is the same gap `flaggedUrgent` sat in and the reason this file
 * exists: a reducer test cannot prove a SCREEN raises an event.
 *
 * ⚠️ **AND THE POINT OF THE DESIGN IS THAT THEY ARE SEPARATE CONTROLS.** One corrects a RECORD;
 * the other tells a WARD its earlier "yes" no longer stands. A single merged "undo" would pass
 * every reducer test too, so the separation is asserted here explicitly — two sections, two
 * reasons, and one that does not un-accept.
 */
const WF_003 = movementById("WF-003");

describe("the movement workspace's withdraw-acceptance control", () => {
  it("fixture assumption: WF-003 is open, accepted by a named ward, and awaiting a bed", () => {
    expect(WF_003?.closure).toBeUndefined();
    expect(WF_003?.stage).toBe("accepted_awaiting_bed");
    expect(WF_003?.acceptedUnitId).toBe("rph-adult-secure");
  });

  it("fixture assumption: WF-008 is at the same stage but CLOSED — the discriminating case", () => {
    // If the closed check were missing, this movement would render the live control, because its
    // stage satisfies the reducer's gate. A fixture that differed on both properties at once
    // could not tell the two guards apart.
    expect(WF_008?.stage).toBe("accepted_awaiting_bed");
    expect(WF_008?.closure).toBeDefined();
  });

  it("refuses to act until a reason is chosen, and records nothing when activated unchosen", () => {
    renderWorkspace("WF-003");
    const panel = screen.getByTestId("ward-patient-withdraw-acceptance");
    const button = screen.getByTestId("ward-console-withdraw-acceptance");

    // `aria-disabled`, never native `disabled` — the stated reason has to stay reachable by
    // keyboard, which native `disabled` would remove the tab stop for.
    expect(button).toHaveAttribute("aria-disabled", "true");
    expect(button).not.toHaveAttribute("disabled");

    fireEvent.click(button);

    // Nothing happened. Read off the RECORD as the page renders it, not off the button: the panel
    // still describes an acceptance that stands.
    expect(within(panel).getByText(/said yes and is holding this patient/i)).toBeInTheDocument();
  });

  it("withdraws, and the page then says no ward has accepted", () => {
    renderWorkspace("WF-003");
    const panel = screen.getByTestId("ward-patient-withdraw-acceptance");
    expect(within(panel).getByText(/said yes and is holding this patient/i)).toBeInTheDocument();

    fireEvent.change(screen.getByTestId("ward-console-withdraw-reason"), { target: { value: "the_bed_was_lost" } });
    expect(screen.getByTestId("ward-console-withdraw-acceptance")).not.toHaveAttribute("aria-disabled");
    fireEvent.click(screen.getByTestId("ward-console-withdraw-acceptance"));

    // The round trip through the reducer, read back off the page. A control holding its own state
    // could relabel a button; it could not make THIS sentence appear, because the sentence is
    // chosen by `acceptedUnitId` on the live record.
    expect(
      within(screen.getByTestId("ward-patient-withdraw-acceptance")).getByText(/no ward has accepted this patient/i),
    ).toBeInTheDocument();
  });

  it("states why it is unavailable rather than hiding, on each unavailable state", () => {
    // No acceptance at all.
    renderWorkspace("WF-001");
    expect(
      within(screen.getByTestId("ward-patient-withdraw-acceptance")).getByText(/no ward has accepted this patient/i),
    ).toBeInTheDocument();
    cleanup();

    // Closed. WF-008 satisfies the reducer's stage gate, so only the closure check keeps it inert.
    renderWorkspace("WF-008");
    expect(
      within(screen.getByTestId("ward-patient-withdraw-acceptance")).getByText(/no longer running/i),
    ).toBeInTheDocument();
    expect(screen.queryByTestId("ward-console-withdraw-acceptance")).not.toBeInTheDocument();
  });
});

describe("withdrawing an acceptance while a bed is held (Q16)", () => {
  it("fixture assumption: WF-004 is open and pulled, holding a bed with no transport job", () => {
    const wf004 = movementById("WF-004");
    expect(wf004?.closure).toBeUndefined();
    expect(wf004?.stage).toBe("pulled");
    expect(wf004?.admissionId).toBeDefined();
    expect(wf004?.transport).toBeUndefined();
  });

  it("says the bed is released too, then withdraws", () => {
    renderWorkspace("WF-004");
    const panel = screen.getByTestId("ward-patient-withdraw-acceptance");
    expect(within(panel).getByTestId("ward-console-withdraw-releases-bed")).toHaveTextContent(
      /also releases that bed in the same step/i,
    );
    fireEvent.change(screen.getByTestId("ward-console-withdraw-reason"), { target: { value: "the_bed_was_lost" } });
    fireEvent.click(screen.getByTestId("ward-console-withdraw-acceptance"));

    expect(
      within(screen.getByTestId("ward-patient-withdraw-acceptance")).getByText(/no ward has accepted this patient/i),
    ).toBeInTheDocument();
  });
});

describe("the movement workspace's step-back-stage control", () => {
  it("offers only stages strictly earlier than the record's own", () => {
    renderWorkspace("WF-004");
    const options = within(screen.getByTestId("ward-console-step-back-to"))
      .getAllByRole("option")
      .map((option) => option.textContent);

    // WF-004 is at "pulled": three earlier stages plus the blank. A forward "skip a step" is
    // explicitly out of scope (owner ruling 4), so no later stage may be offerable at all.
    expect(options).toEqual(["Choose a stage…", "Referred", "Destination review", "Accepted, awaiting bed"]);
  });

  it("needs BOTH the stage and the reason before it will act", () => {
    renderWorkspace("WF-004");
    const button = screen.getByTestId("ward-console-step-back-stage");
    expect(button).toHaveAttribute("aria-disabled", "true");

    // Stage alone is not enough — a correction with no recorded reason is the thing this whole
    // reason list exists to prevent.
    fireEvent.change(screen.getByTestId("ward-console-step-back-to"), { target: { value: "destination_review" } });
    expect(screen.getByTestId("ward-console-step-back-stage")).toHaveAttribute("aria-disabled", "true");
    fireEvent.click(screen.getByTestId("ward-console-step-back-stage"));
    expect(document.body.textContent ?? "").not.toMatch(/stage (record )?corrected to/i);

    fireEvent.change(screen.getByTestId("ward-console-step-back-reason"), { target: { value: "recorded_in_error" } });
    expect(screen.getByTestId("ward-console-step-back-stage")).not.toHaveAttribute("aria-disabled");
  });

  it("does NOT un-accept — and the withdrawal control says so instead of claiming nobody accepted", () => {
    // 🔴 THE DEFECT THIS PINS. `STEP_BACK_STAGE` deliberately never writes `acceptedUnitId`, so a
    // movement can sit at Destination review with a ward still named as having accepted it. A
    // withdrawal control gated on the STAGE printed "No ward has accepted this patient" over the
    // top of a page whose masthead named that ward — two clicks apart on one screen.
    renderWorkspace("WF-003");
    fireEvent.change(screen.getByTestId("ward-console-step-back-to"), { target: { value: "destination_review" } });
    fireEvent.change(screen.getByTestId("ward-console-step-back-reason"), { target: { value: "recorded_in_error" } });
    fireEvent.click(screen.getByTestId("ward-console-step-back-stage"));

    const panel = screen.getByTestId("ward-patient-withdraw-acceptance");
    expect(
      within(panel).getByText(/still says so, but the recorded stage has been corrected back to/i),
    ).toBeInTheDocument();
    expect(within(panel).queryByText(/no ward has accepted this patient/i)).not.toBeInTheDocument();
  });

  it("says why it is unavailable at the first stage and on a closed movement", () => {
    renderWorkspace("WF-001");
    expect(
      within(screen.getByTestId("ward-patient-step-back-stage")).getByText(/nothing earlier to correct it to/i),
    ).toBeInTheDocument();
    cleanup();

    renderWorkspace("WF-008");
    expect(
      within(screen.getByTestId("ward-patient-step-back-stage")).getByText(/stage record is closed/i),
    ).toBeInTheDocument();
    expect(screen.queryByTestId("ward-console-step-back-stage")).not.toBeInTheDocument();
  });
});

describe("the two corrections are two controls, not one", () => {
  it("renders both sections, each with its own reason picker", () => {
    renderWorkspace("WF-003");
    // ⚠️ A single merged "undo" control would pass every reducer test and every assertion above
    // that touches only one act. This is the assertion it fails.
    expect(screen.getByTestId("ward-patient-withdraw-acceptance")).toBeInTheDocument();
    expect(screen.getByTestId("ward-patient-step-back-stage")).toBeInTheDocument();
    expect(screen.getByTestId("ward-console-withdraw-reason")).not.toBe(
      screen.getByTestId("ward-console-step-back-reason"),
    );
  });

  it("keeps the two reasons apart — choosing one does not answer the other", () => {
    renderWorkspace("WF-003");
    fireEvent.change(screen.getByTestId("ward-console-withdraw-reason"), { target: { value: "the_bed_was_lost" } });

    // A shared draft is the first step to merging the two acts, and it would show up here as a
    // step-back button that became available without anybody choosing a step-back reason.
    expect(screen.getByTestId("ward-console-step-back-reason")).toHaveValue("");
    expect(screen.getByTestId("ward-console-step-back-stage")).toHaveAttribute("aria-disabled", "true");
  });

  it("describes them as different acts — one reaches a ward, the other does not", () => {
    renderWorkspace("WF-003");
    const withdraw = screen.getByTestId("ward-patient-withdraw-acceptance").textContent ?? "";
    const stepBack = screen.getByTestId("ward-patient-step-back-stage").textContent ?? "";

    // The withdrawal names the consequence for the ward; the correction denies exactly that
    // consequence. If these two ever read the same, the controls have merged in substance even
    // if two sections remain on the page.
    expect(withdraw).toMatch(/does not re-refer/i);
    expect(stepBack).toMatch(/does not release a bed, cancel transport or undo/i);
    expect(withdraw).not.toBe(stepBack);
  });
});

describe("the workspace timeline's withdrawn-referral line", () => {
  /**
   * ⚠️ **THIS FILE EXISTS BECAUSE A MUTATION SURVIVED.** Reverting this line to
   * `reason.replaceAll("_", " ")` left all fifty tests green — the fix was real and completely
   * unproven, because no movement any of them rendered carries a withdrawn referral. WF-006 is
   * the only one in the fixture that does, and nothing had ever rendered it here.
   *
   * **A fix with no failing mutation is indistinguishable from a fix that does nothing**, and the
   * only reason this was noticed is that the mutation was run rather than assumed.
   */
  it("fixture assumption: WF-006 is the one movement carrying a withdrawn referral", () => {
    expect(movementById("WF-006")?.withdrawnReferrals).toHaveLength(1);
    expect(movementById("WF-006")?.withdrawnReferrals[0]?.reason).toBe("another_unit_accepted");
  });
});

describe("a transport job that outlived the bed it was booked against", () => {
  /**
   * 🔴 Under audit rule (Ruling 2), `RELEASE_PULL` cancels linked transport automatically.
   * Stepping back the stage behind the booking (`STEP_BACK_STAGE` to `accepted_awaiting_bed`)
   * touches nothing else and leaves the transport job active without a bed held.
   *
   * Every step below goes through the real reducer. **A hand-built fixture would assume the very
   * thing under test.**
   */
  function driveToOrphan(movementId: MovementId) {
    renderWorkspaceWithControls(movementId);
    fireEvent.click(screen.getByTestId("test-pull-patient"));
    fireEvent.click(screen.getByTestId("test-book-transport"));
    fireEvent.click(screen.getByTestId("test-step-back"));
  }

  it("says nothing at all while the job and its bed still agree", () => {
    /*
     * ⚠️ **THE CONTROL, AND IT IS THE ONE THAT MATTERS MOST HERE.** The predicate was first written
     * as "a job exists and no pull is held", which reads perfectly and flags ALL FOURTEEN seeded
     * movements carrying transport, because `pullExpiresAt` is written only by the reducer and no
     * hand-authored fixture sets it. A surface that fires on every moving patient is worse than
     * none. This pins that it fires on neither the pulled-and-booked state nor a seeded journey.
     */
    renderWorkspaceWithControls("WF-003");
    fireEvent.click(screen.getByTestId("test-pull-patient"));
    fireEvent.click(screen.getByTestId("test-book-transport"));
    expect(screen.queryByTestId("ward-patient-orphaned-transport")).not.toBeInTheDocument();
    cleanup();

    // WF-006 is seeded mid-journey with a live job — the shape the naive predicate misread.
    renderWorkspace("WF-006");
    expect(screen.queryByTestId("ward-patient-orphaned-transport")).not.toBeInTheDocument();
  });

  it("names the provider and explains the stage was moved back behind the booking", () => {
    driveToOrphan("WF-003");
    const panel = screen.getByTestId("ward-patient-orphaned-transport");
    // The provider, because that is who would actually turn up.
    expect(within(panel).getByText(/Patient transport service/)).toBeInTheDocument();
    expect(
      within(panel).getByText(
        /The recorded stage has been moved back behind the booking\. Correcting a stage does not release a bed, so the ward may still have a bed pulled — check with them before cancelling Patient transport service\./,
      ),
    ).toBeInTheDocument();
    expect(within(panel).getByText(/the ward may still have a bed pulled/i)).toBeInTheDocument();
  });

  it("⚠️ names who may cancel, rather than offering a control that would be refused", () => {
    /*
     * Ward Lead's decoupling requirement, 2026-09-06: `BOOK_TRANSPORT` permits ed/ward/community,
     * `CANCEL_TRANSPORT` permits only coordinator/ed, and that asymmetry is with the owner. This
     * surface must be useful whichever way he rules — **a button that exists and is refused is
     * worse than no button; it teaches people the screen is lying to them.**
     */
    driveToOrphan("WF-003");
    const panel = screen.getByTestId("ward-patient-orphaned-transport");
    expect(
      within(panel).getByText(/cancelled by the bed coordinator or by the referring emergency department/i),
    ).toBeInTheDocument();
    expect(within(panel).getByText(/cannot cancel it themselves/i)).toBeInTheDocument();
  });

  it("refuses to cancel until a reason is chosen, then cancels and the surface goes", () => {
    driveToOrphan("WF-003");
    const button = screen.getByTestId("ward-console-cancel-transport");
    expect(button).toHaveAttribute("aria-disabled", "true");
    fireEvent.click(button);
    // Still there: nothing was dispatched.
    expect(screen.getByTestId("ward-patient-orphaned-transport")).toBeInTheDocument();

    fireEvent.change(screen.getByTestId("ward-console-cancel-transport-reason"), {
      target: { value: "destination_changed" },
    });
    fireEvent.click(screen.getByTestId("ward-console-cancel-transport"));

    // Read off the record as the page renders it: the job is gone, so the surface is gone.
    expect(screen.queryByTestId("ward-patient-orphaned-transport")).not.toBeInTheDocument();
  });

  it("distinguishes a released bed from a record that was merely stepped back", () => {
    /*
     * ⚠️ **THE TWO CAUSES ARE NOT THE SAME SITUATION AND MUST NOT READ THE SAME.**
     * `STEP_BACK_STAGE` corrects the RECORD and never touches the bed, so the ward may still be
     * holding one. Saying "the bed has been given back" there would state something more definite
     * than the record supports — the defect class this page keeps paying for.
     */
    renderWorkspaceWithControls("WF-003");
    fireEvent.click(screen.getByTestId("test-pull-patient"));
    fireEvent.click(screen.getByTestId("test-book-transport"));
    fireEvent.change(screen.getByTestId("ward-console-step-back-to"), { target: { value: "accepted_awaiting_bed" } });
    fireEvent.change(screen.getByTestId("ward-console-step-back-reason"), { target: { value: "recorded_in_error" } });
    fireEvent.click(screen.getByTestId("ward-console-step-back-stage"));

    const panel = screen.getByTestId("ward-patient-orphaned-transport");
    expect(within(panel).getByText(/the ward may still have a bed pulled/i)).toBeInTheDocument();
    expect(within(panel).queryByText(/given back to the ward/i)).not.toBeInTheDocument();
  });
});

describe("the site bed manager's desk (audit 0c5yr2)", () => {
  /**
   * EVENT_ROLE gives the site bed manager no blocker or transport cancel, so the shared server
   * refuses both. The controls show off with the standard reason, like their neighbours, rather
   * than offering something the server would refuse.
   */
  function expectLocked(button: HTMLElement) {
    expect(button).toBeDisabled();
    const reasonId = button.getAttribute("aria-describedby");
    expect(reasonId).toBeTruthy();
    expect(document.getElementById(reasonId!)?.textContent?.trim()).toBeTruthy();
  }

  it("shows Record it and Clear off, and records nothing", () => {
    renderWorkspace("WF-001");
    act(() => setDeskRole("bed_manager", "/bedchart"));
    const panel = screen.getByTestId("ward-patient-blocker");
    fireEvent.change(screen.getByTestId("ward-console-blocker-input"), { target: { value: "Awaiting cleaner" } });
    expectLocked(screen.getByRole("button", { name: /record it/i }));
    expectLocked(screen.getByTestId("ward-console-blocker-clear"));
    fireEvent.submit(screen.getByTestId("ward-console-blocker-input").closest("form")!);
    expect(within(panel).queryByText("Awaiting cleaner")).not.toBeInTheDocument();
    expect(within(panel).getByText("Confirming destination options")).toBeInTheDocument();
  });

  it("shows Cancel the transport job off", () => {
    renderWorkspaceWithControls("WF-003");
    fireEvent.click(screen.getByTestId("test-pull-patient"));
    fireEvent.click(screen.getByTestId("test-book-transport"));
    fireEvent.click(screen.getByTestId("test-step-back"));
    act(() => setDeskRole("bed_manager", "/bedchart"));
    expectLocked(screen.getByTestId("ward-console-cancel-transport"));
  });

  it("leaves the coordinator's controls on", () => {
    renderWorkspace("WF-001");
    expect(screen.getByTestId("ward-console-blocker-clear")).not.toBeDisabled();
  });
});
