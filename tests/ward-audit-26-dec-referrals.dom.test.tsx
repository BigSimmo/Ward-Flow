import "@testing-library/jest-dom/vitest";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { shortagePreset } from "@/components/ward-management/capacity/capacity-gap-words";
import { wardAskedAt } from "@/components/ward-management/movement-referral-time";
import { decidingReason, isOwnMovementStep } from "@/components/ward-management/patients/patient-transit-candidates";
import { askedWardsDeclinedLine } from "@/components/ward-management/referral-asked-words";
import { FindAWard } from "@/components/ward-management/referrals/find-a-ward";
import {
  clearReferralDraftSession,
  discardReferralDraft,
} from "@/components/ward-management/referrals/referral-draft-store";
import { ReferralIntakeSummary } from "@/components/ward-management/referrals/referral-intake-summary";
import { ReferralMatchView } from "@/components/ward-management/referrals/referral-match";
import { siteDeskTitle } from "@/components/ward-management/referrals/referral-board-top";
import { riskFlagLabel } from "@/components/ward-management/referral-risk-flags";
import { COORDINATOR_TO_PLACE } from "@/components/ward-management/ward-referrals";
import { FIXTURE_HISTORY } from "./helpers/ward-referral-history";
import { movementOfferNoReplyWaits, noReplyLine } from "@/components/ward-management/referrals/referral-no-reply";
import { personLine } from "@/components/ward-management/referrals/referral-panel-parts";
import { runwayGroups } from "@/components/ward-management/referrals/wait-runway";
import { WardReferralDrawer } from "@/components/ward-management/referrals/ward-referral-drawer";
import { headerReferralRequest, personIdOnPage } from "@/components/ward-management/shell/header-referral-request";
import { patientHref } from "@/components/ward-management/shell/ward-patient-href";
import { recordWardDecline } from "@/components/ward-management/ward/ward-decline-undo";
import { undoWindowUntil } from "@/components/ward-management/ward-undo-until";
import { sharedReadyLookup } from "@/components/ward-management/ward-bed-states";
import { shortlistVerdict } from "@/components/ward-management/ward-derivations";
import {
  eligibility,
  gateMark,
  placementFit,
  withReadyWords,
  type EligibilityVerdict,
  type GateResult,
} from "@/components/ward-management/ward-eligibility";
import { WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import type { AuditEvent } from "@/components/ward-management/ward-audit";
import type { Referral } from "@/components/ward-management/ward-model";
import { UNDO_WINDOW_TOAST_MS } from "@/components/ward-management/ward-operational-defaults";
import { allUnits, NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import { readSessionDraft, sessionDraftKey } from "@/components/ward-management/ward-session-drafts";
import { DrawerPager } from "@/components/wf";

vi.mock("next/navigation", () => ({
  usePathname: () => "/bedchart/referrals",
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
}));

/*
 * Referral faults from the audit of 26 December 2026, one block per issue. Synthetic data only.
 */
const seed = seedWardFlowState();

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("REG-136: no referral time is ever read from the ED arrival", () => {
  const base = seed.movements.find((movement) => !movement.closure)!;
  const asked = {
    ...base,
    acceptedUnitId: undefined,
    referredUnitIds: ["bty-adult-secure"],
    declines: [],
    waitlistedUnitIds: undefined,
    referredAt: undefined,
    openedAt: NOW_ANCHOR - 600,
  };
  it("runs no reply timer when no ward referral time is recorded", () => {
    expect(movementOfferNoReplyWaits(asked, NOW_ANCHOR, seed.configuration, seed.units)).toEqual([]);
    expect(
      movementOfferNoReplyWaits({ ...asked, referredAt: NOW_ANCHOR - 30 }, NOW_ANCHOR, seed.configuration, seed.units),
    ).toHaveLength(1);
  });
  it("reads the ward request's own time, and nothing from a referral to an ED", () => {
    const ward = { destination: { kind: "psychiatric_ward" }, referredAt: 50 } as Referral["destinations"][number];
    const ed = { destination: { kind: "emergency_department" }, referredAt: 20 } as unknown as typeof ward;
    expect(wardAskedAt({ referredAt: 70 }, { raisedAt: 10, destinations: [ward] })).toBe(70);
    expect(wardAskedAt({}, { raisedAt: 10, destinations: [ed, ward] })).toBe(50);
    expect(wardAskedAt({}, { raisedAt: 10, destinations: [ed] })).toBeUndefined();
  });
});

describe("R2-11-1: a refused withdraw is not answered by another desk's step", () => {
  it("reads this desk's own entry only", () => {
    const event = (role: string) =>
      ({ actor: { role }, subject: { kind: "movement", movementId: "WF-1" } }) as unknown as AuditEvent;
    expect(isOwnMovementStep(event("coordinator"), "WF-1", "coordinator")).toBe(true);
    expect(isOwnMovementStep(event("ward"), "WF-1", "coordinator")).toBe(false);
    expect(isOwnMovementStep(event("coordinator"), "WF-2", "coordinator")).toBe(false);
  });
});

describe("R2-1-1 and R2-4-6: a bed is called ready only when it is", () => {
  const ready = sharedReadyLookup(seed);
  const unit = seed.units.find((candidate) => candidate.id === "bty-adult-secure")!;
  const movement = { ...seed.movements[0]!, cohort: "Adult" as const, security: "Secure" as const, declines: [] };
  const plain = eligibility(movement, unit, NOW_ANCHOR, ready);
  const passing: EligibilityVerdict = {
    eligible: true,
    gates: plain.gates.map((gate): GateResult => ({ ...gate, pass: true })),
  };
  it("does not list a ward as fitting when a locked bed is needed and only open beds are ready", () => {
    const openOnly = { ...unit, allocatableLocked: 0, allocatable: { ...unit.allocatable, value: 3 } };
    const verdict = shortlistVerdict(movement, openOnly, passing, () => 3);
    if (placementFit(verdict).kind === "fits") throw new Error("a ward with no locked bed free read as Fits");
    expect(verdict.eligible).toBe(false);
  });
  it("names the header's own Ready on the check, as information when none is ready", () => {
    const none = withReadyWords(passing, 0).gates.find((gate) => gate.gate === "allocatable_bed")!;
    expect(none.detail).toBe("0 ready, no bed now");
    expect(none.pass).toBe(true);
    expect(gateMark(none)).not.toBe(gateMark({ ...none, info: undefined }));
    expect(withReadyWords(passing, 2).gates.find((gate) => gate.gate === "allocatable_bed")!.detail).toBe("2 ready");
  });
});

describe("REG-21, REG-275: plain, true words", () => {
  const referral = seed.referrals.find((candidate) =>
    candidate.destinations.some((arm) => arm.destination.kind === "psychiatric_ward"),
  )!;
  const ward = referral.destinations.find((arm) => arm.destination.kind === "psychiatric_ward")!;
  it("says every asked ward declined only when they all have", () => {
    const declined = { ...ward, state: "declined" as const };
    expect(askedWardsDeclinedLine({ ...referral, destinations: [declined] })).toBe("The asked ward declined");
    expect(askedWardsDeclinedLine({ ...referral, destinations: [declined, declined] })).toBe(
      "All 2 asked wards declined",
    );
    expect(askedWardsDeclinedLine({ ...referral, destinations: [declined, { ...ward, state: "queued" }] })).toBe(
      undefined,
    );
  });
  it("says the sex is not recorded, never an unfinished phrase", () => {
    const edOnly = { ...referral, destinations: [{ ...ward, destination: { kind: "emergency_department" } }] };
    expect(personLine(edOnly as unknown as Referral)).toBe(`${referral.ageBand}, sex not recorded`);
  });
});

describe("REG-243, REG-76 and R2-13-02: who owes the next step, and the risks in full", () => {
  it("does not say a ward has not replied when none was named", () => {
    const wait = { referralId: "RF-1", askedAt: 0, waitedMinutes: 130, limitMinutes: 120, dueAt: 120, pastLimit: true };
    expect(noReplyLine([{ ...wait, place: COORDINATOR_TO_PLACE }])).toBe(
      `${COORDINATOR_TO_PLACE}: waiting 2 h 10 min (limit 2 h)`,
    );
    expect(noReplyLine([{ ...wait, place: "Ward A" }])).toContain("No reply from Ward A");
  });
  it("gives a read-only site desk nothing to decide", () => {
    expect(siteDeskTitle(3, undefined)).toMatch(/^3 waiting on a ward/u);
  });
  it("words each risk as the chart does, not as its code", () => {
    const intake = seed.referrals.find((referral) => referral.intake)!.intake!;
    render(<ReferralIntakeSummary intake={{ ...intake, riskFlags: ["suicide"], noKnownRisks: undefined }} />);
    expect(document.body).toHaveTextContent(riskFlagLabel("suicide"));
  });
});

describe("RR-13: accepting says when it closes an ED review", () => {
  const arm = (kind: "ed" | "ward"): Referral["destinations"][number] =>
    kind === "ed"
      ? {
          destination: { kind: "emergency_department", edId: "rph-ed", purpose: "psychiatric_review" },
          state: "queued",
        }
      : {
          destination: {
            kind: "psychiatric_ward",
            sex: "Female",
            gender: "Female",
            secureBedNeeded: false,
            involuntaryBedNeeded: false,
            highAcuityNursingNeeded: false,
          },
          state: "queued",
        };
  const accept = (destinations: Referral["destinations"]) => {
    const onDecision = vi.fn();
    const referral: Referral = {
      id: "RF-TEST-RR13",
      ageBand: "Adult",
      homeRegion: "Perth Metropolitan",
      suburb: { kind: "named", name: "Armadale" },
      source: "community",
      raisedAt: NOW_ANCHOR - 10,
      urgency: 2,
      originSiteCode: "RPH",
      transportNeeded: false,
      ...FIXTURE_HISTORY,
      destinations,
    };
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <ReferralMatchView
          referral={referral}
          units={allUnits()}
          now={NOW_ANCHOR}
          dispatch={vi.fn()}
          rejections={[]}
          onDecision={onDecision}
        />
      </WardFlowProvider>,
    );
    fireEvent.click(document.querySelector('[data-testid^="ward-referral-match-phone-cand-"][data-kind="yes"]')!);
    fireEvent.click(screen.getByTestId("ward-referral-match-phone-accept"));
    return onDecision.mock.calls[0]![0] as string;
  };
  it("names the closed ED review, and only when there was one", () => {
    expect(accept([arm("ward"), arm("ed")])).toMatch(/, ED review request closed$/u);
    cleanup();
    expect(accept([arm("ward")])).not.toContain("ED review");
  });
});

describe("REG-112: the count says which list it steps through", () => {
  it("names the list", () => {
    render(<DrawerPager index={1} total={8} noun="person" list="in My list" onStep={vi.fn()} />);
    expect(document.body).toHaveTextContent("2 of 8 in My list");
  });
});

describe("REG-115 and REG-242: wards that do not fit", () => {
  const rows = allUnits()
    .slice(0, 5)
    .map((unit) => ({ unit, fit: false, ready: 0, reason: "Takes older adults" }));
  const draw = (unsuitable: boolean, reasonsTaken?: boolean) =>
    render(
      <FindAWard
        query=""
        onQueryChange={vi.fn()}
        rows={rows.map((row) => ({ ...row, ...(unsuitable ? { unsuitable: true } : {}) }))}
        chosen={[]}
        onToggle={vi.fn()}
        reasonsTaken={reasonsTaken}
        testIdPrefix="t"
      />,
    );
  it("never says a reason can be given where none is taken", () => {
    draw(false, false);
    expect(document.body).toHaveTextContent("Does not fit");
    expect(document.body).not.toHaveTextContent("ask only with a reason");
  });
  it("folds a long run of unsuitable wards behind its count", () => {
    draw(true);
    const list = screen.getByRole("group", { name: "Not suitable" });
    expect(within(list).getAllByText("Takes older adults", { exact: false })).toHaveLength(3);
    fireEvent.click(screen.getByRole("button", { name: "Show all 5" }));
    expect(within(list).getAllByText("Takes older adults", { exact: false })).toHaveLength(5);
  });
  it("gives the deciding check's own words", () => {
    const gate = (name: GateResult["gate"], pass: boolean): GateResult => ({
      gate: name,
      pass,
      detail: `${name} says`,
    });
    const verdict = {
      eligible: false,
      gates: [gate("security", false), gate("age", true), gate("gender_designation", false), gate("sex_mix", false)],
    };
    expect(decidingReason(verdict)).toBe(placementFit(verdict).gate!.detail);
  });
});

describe("REG-207: a labelled group keeps its words clear", () => {
  const entry = (id: string, x: number) => ({ referral: { ...seed.referrals[0]!, id }, minutes: 0, x });
  it("joins a mark the group's words would cover, and leaves one that is clear", () => {
    const groups = runwayGroups([entry("a", 10), entry("b", 11), entry("c", 17), entry("d", 60)], 4, 5);
    expect(groups.map((group) => group.entries.map((each) => each.referral.id))).toEqual([["a", "b", "c"], ["d"]]);
  });
});

describe("REG-81: Find a bed starts at the bed type that is short", () => {
  const row = (id: "locked_adult" | "youth", gap: number) => ({
    id,
    need: "",
    who: "",
    waiting: 0,
    bedsThatFit: 0,
    gap,
  });
  it("carries the one short type and picks none of several", () => {
    expect(shortagePreset([row("locked_adult", -2), row("youth", 1)])).toMatchObject({
      cohort: "Adult",
      bed: "locked",
    });
    expect(shortagePreset([row("locked_adult", -2), row("youth", -1)])).toBeUndefined();
    expect(shortagePreset([row("youth", 0)])).toBeUndefined();
  });
});

describe("REG-125: New referral carries the person on screen", () => {
  it("reads the person from their page or triage, and nobody elsewhere", () => {
    expect(personIdOnPage(patientHref("PT-023"))).toBe("PT-023");
    expect(personIdOnPage(`${patientHref("PT-023")}/triage`)).toBe("PT-023");
    expect(personIdOnPage("/bedchart/people/new")).toBeUndefined();
    expect(personIdOnPage("/bedchart/waiting")).toBeUndefined();
    window.history.replaceState(null, "", patientHref("PT-023"));
    expect(headerReferralRequest("ward")).toEqual({ category: "ward", personId: "PT-023" });
    window.history.replaceState(null, "", "/bedchart");
    expect(headerReferralRequest("ward")).toEqual({ category: "ward" });
  });
});

describe("R2-46-06: Ward home's Decline keeps its Undo for the whole window", () => {
  it("offers five minutes and says when it ends", () => {
    const push = vi.fn();
    recordWardDecline({
      complete: ((_key: string, run: () => unknown, done: (outcome: unknown) => void) => {
        run();
        done(undefined);
      }) as unknown as Parameters<typeof recordWardDecline>[0]["complete"],
      raise: vi.fn() as unknown as Parameters<typeof recordWardDecline>[0]["raise"],
      toast: { push } as unknown as Parameters<typeof recordWardDecline>[0]["toast"],
      movementId: "WF-1",
      unitId: "bty-adult-secure",
      reason: "no_suitable_bed",
      who: "Synthetic, Person",
      undoLimit: undefined,
      now: 14 * 60 + 42,
      say: vi.fn(),
      warn: vi.fn(),
      onRecorded: vi.fn(),
    });
    expect(push.mock.calls[0]![0].undo).toMatchObject({
      durationMs: UNDO_WINDOW_TOAST_MS,
      until: undoWindowUntil(14 * 60 + 42),
    });
  });
});

describe("the new referral's patient search", () => {
  const person = seed.patients.find((patient) => patient.id === "PT-023")!;
  const draw = (patientId?: string) =>
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <WardReferralDrawer initialCategory="ward" initialPatientId={patientId} onClose={() => {}} />
      </WardFlowProvider>,
    );
  const key = () => sessionDraftKey("standard/0", "referral", "PT-023");
  const pickPerson = () => {
    fireEvent.change(screen.getByRole("combobox", { name: "Find a patient" }), { target: { value: person.umrn } });
    fireEvent.click(within(screen.getByRole("listbox", { name: "Matching patients" })).getAllByRole("option")[0]!);
  };
  const reason = () => {
    fireEvent.click(screen.getByRole("button", { name: "Referral" }));
    return screen.getByLabelText(/Reason for referral/u);
  };

  beforeEach(() => {
    clearReferralDraftSession();
    window.sessionStorage.clear();
    vi.useFakeTimers();
  });

  it("R2-10-17: says how many matched when the list is cut", () => {
    draw();
    fireEvent.change(screen.getByRole("combobox", { name: "Find a patient" }), { target: { value: "a" } });
    const list = screen.getByRole("listbox", { name: "Matching patients" });
    const shown = within(list).getAllByRole("option").length;
    const cut = screen.getByTestId("referral-patient-cut").textContent!;
    const [, listed, total] = /^Showing (\d+) of (\d+)\./u.exec(cut)!;
    expect(Number(listed)).toBe(shown);
    expect(Number(total)).toBeGreaterThan(shown);
  });

  /** Keeps a draft for the person, then loses the page's memory as a reload does. */
  function keepDraftThenReload() {
    const first = draw("PT-023");
    fireEvent.change(reason(), { target: { value: "Synthetic kept draft" } });
    act(() => vi.advanceTimersByTime(500));
    const cached = window.sessionStorage.getItem(key())!;
    first.unmount();
    discardReferralDraft();
    window.sessionStorage.setItem(key(), cached);
  }

  it("R2-28-03: offers the kept draft and opens it, with nothing saved over it", async () => {
    keepDraftThenReload();
    const ask = vi.spyOn(window, "confirm").mockReturnValue(false);
    draw();
    await act(async () => pickPerson());
    expect(ask).toHaveBeenCalledWith(expect.stringContaining("is kept in this tab"));
    act(() => vi.advanceTimersByTime(2000));
    expect(readSessionDraft(key())).toContain("Synthetic kept draft");
    expect(reason()).toHaveValue("Synthetic kept draft");
  });

  it("R2-28-03: starts a new referral only when that is chosen", async () => {
    keepDraftThenReload();
    vi.spyOn(window, "confirm").mockReturnValue(true);
    draw();
    await act(async () => pickPerson());
    expect(reason()).toHaveValue("");
  });

  it("R2-28-03: asks nothing when the person has no kept draft", async () => {
    const ask = vi.spyOn(window, "confirm");
    draw();
    await act(async () => pickPerson());
    expect(ask).not.toHaveBeenCalled();
  });
});
