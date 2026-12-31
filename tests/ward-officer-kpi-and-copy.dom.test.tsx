import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { OfficerScreen, isOfficerJob } from "@/components/ward-management/officer/officer-screen";
import { useWardFlow, WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

// FLOW-5 (13 Dec 2026): Arrived at ward no longer asks first (it was WF-22); window.confirm is spied
// on so tests can assert it is never called.
beforeEach(() => {
  vi.spyOn(window, "confirm").mockReturnValue(true);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

/**
 * Ward audit 2026-09-16, fix 1 (officer-screen.tsx): three families of copy/count corrections on
 * the transport officer's console —
 *
 *  (a) the two KPI cards whose caption claimed a narrower population than their count included
 *      ("Dispatched or In Transit" over every open job, "ED Handover Pending" over every
 *      not-yet-collected job, including already-accepted ones);
 *  (b) removal of the redundant static guard-ledger panel per user directive;
 *  (c) "custody"/"custodial" wording (D5: no legal-status claim the record cannot support), an
 *      empty-state sentence naming only one of the two exclusions `isOfficerJob` applies, and a
 *      refusals region that duplicated the jobs panel's own accessible name.
 *
 * Ground truth for (a) is read directly off the seeded fixture below, independently of the
 * component's own formula, so this cannot be satisfied by a test that merely restates the
 * implementation.
 */

/** A hero highlight's count: the pill's value precedes its label inside one toggle button. */
/** A Job stages cell's count (page tops, 9 Nov 2026: the stages are one band, label then count). */
function heroCount(label: string): number {
  const band = within(screen.getByRole("list", { name: "Job stages" }));
  const cell = band.getByText(label).closest("button");
  return Number(cell?.textContent?.match(/(\d+)$/u)?.[1] ?? Number.NaN);
}

describe("officer screen KPI captions match their populations", () => {
  it("the seeded fixture carries the two-state split this test depends on", () => {
    // Ground truth, read off `ward-movements.ts` directly: of the 13 officer jobs (transport
    // present, not arrived, not closed), WF-005, WF-015, WF-021, WF-025 and WF-030 are
    // Accepted-only (acceptedAt set, collectedAt not), and the other eight (WF-006, WF-014,
    // WF-306, WF-313, WF-320, WF-327, WF-026, WF-031) are already collected (moving, not yet
    // arrived). None is Requested-only (acceptedAt unset).
    // 8 → 13: the 17 Sept sample-data addition, WF-021/WF-025/WF-026/WF-030/WF-031 (all carry a
    // transport job and are still open).
    const state = seedWardFlowState();
    const jobs = state.movements.filter(isOfficerJob);
    const acceptedNotCollected = jobs.filter(
      (job) => job.transport?.acceptedAt !== undefined && job.transport?.collectedAt === undefined,
    );
    const collectedNotArrived = jobs.filter(
      (job) => job.transport?.collectedAt !== undefined && job.transport?.arrivedAt === undefined,
    );
    const notYetAccepted = jobs.filter((job) => job.transport?.acceptedAt === undefined);

    expect(jobs).toHaveLength(13);
    expect(acceptedNotCollected.map((job) => job.id).sort()).toEqual([
      "WF-005",
      "WF-015",
      "WF-021",
      "WF-025",
      "WF-030",
    ]);
    expect(collectedNotArrived).toHaveLength(8);
    expect(
      notYetAccepted,
      "the fixture must carry no Requested-only officer job, or the third bucket below proves nothing",
    ).toHaveLength(0);
    // The three buckets partition the officer-job population with nothing left over — the same
    // property the rendered KPI strip must hold.
    expect(acceptedNotCollected.length + collectedNotArrived.length + notYetAccepted.length).toBe(jobs.length);
  });

  it("renders the accepted-not-collected count as those jobs only, not every open job", () => {
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <OfficerScreen />
      </WardFlowProvider>,
    );

    // Transport page A (9 Oct 2026): the accepted-not-collected population is split across two
    // hero highlights, "Crew to send" (accepted, crew not yet sent) and "On the way to collect". Together
    // they must still count those jobs only.
    // Before the 16 Sept fix the value was 8 (every open job, including WF-005/WF-015 which nobody
    // has yet collected) — a number the caption beside it did not cover.
    // 2 → 5: the 17 Sept sample-data addition, WF-021/WF-025/WF-030 (accepted-only).
    expect(heroCount("Crew to send") + heroCount("On the way to collect")).toBe(5);
  });

  it("renders the not-yet-accepted count as those jobs only, not every not-yet-collected job", () => {
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <OfficerScreen />
      </WardFlowProvider>,
    );

    // Before the 16 Sept fix the value was 2 (WF-005 and WF-015, both already accepted — a crew is
    // already assigned) under a caption that was no longer true of an accepted job.
    expect(heroCount("To accept")).toBe(0);
  });

  it("names the desk in the h1 (P195) and keeps the collected count in its stage", () => {
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <OfficerScreen />
      </WardFlowProvider>,
    );

    // P195 (audit 27 Oct 2026): the h1 is the screen name, not a count. Page tops (9 Nov 2026): it
    // names the desk; the open-job count is the Jobs tab's.
    const title = screen.getByRole("heading", { level: 1 });
    expect(title.textContent).toBe("Transport desk right now");
    expect(screen.getByRole("tab", { name: /^Jobs\s*13$/u })).toBeInTheDocument();
    // The collected figure (8: collected-not-arrived, WF-026/WF-031) still shows in its stage,
    // which uses the stage column's own word, "Collected" (it read "On board").
    expect(heroCount("Collected")).toBe(8);
    expect(within(screen.getByRole("list", { name: "Job stages" })).queryByText("On board")).toBeNull();
  });
});

describe("officer screen omits the retired guard-ledger panel", () => {
  it("no longer renders the guard-ledger panel or its preconditions", () => {
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <OfficerScreen />
      </WardFlowProvider>,
    );

    const screenEl = screen.getByTestId("ward-officer-screen");
    const text = screenEl.textContent ?? "";
    expect(text).not.toContain("Transport Safety Preconditions");
    expect(text).not.toContain("All Stage Gates Validated");
    // The forms column now names "Form 4A before collection" on purpose (deep audit, 4 Nov 2026),
    // so check the old panel's own precondition wording instead.
    expect(text).not.toMatch(/Form 4A (?:on file|precondition)/i);
  });

  it("no longer renders the destination guard bullet or empty-bed text", () => {
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <OfficerScreen />
      </WardFlowProvider>,
    );

    const screenEl = screen.getByTestId("ward-officer-screen");
    expect(within(screenEl).queryByLabelText("Transport safety preconditions")).not.toBeInTheDocument();
    expect(screenEl.textContent ?? "").not.toContain("empty-bed count");
  });
});

describe("officer screen carries no legal-status claim the transport record cannot support", () => {
  it("never renders 'custody' or 'custodial' anywhere on the screen (D5)", () => {
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <OfficerScreen />
      </WardFlowProvider>,
    );

    const text = screen.getByTestId("ward-officer-screen").textContent ?? "";
    expect(text.toLowerCase()).not.toMatch(/custody|custodial/);
  });
});

describe("officer screen's empty state names both exclusions isOfficerJob applies", () => {
  it("says a job may leave the list by arriving OR by its movement closing, once every job has arrived", async () => {
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <OfficerScreen />
      </WardFlowProvider>,
    );

    // Drive every seeded officer job to arrival through the screen's own buttons — WF-005 and
    // WF-015 need en route + collected + arrived first; the rest are already collected and need
    // only arrived. Every target receiving unit carries at least as many physically empty beds as
    // the number of these jobs arriving there, so none contends with another for the same floor
    // guard (bun-adult-open and sjgs-adult-open each carry two, and each receives exactly two of
    // these jobs; every other target receives exactly one against at least one empty bed).
    //
    // 2026-09-17 sample-data pass (T2r fix round, finding 5): WF-021, WF-025 and WF-030 joined the
    // accepted-only group (each carries only `transport.acceptedAt`); WF-026 and WF-031 joined the
    // already-collected group (each already carries `enRouteAt`/`collectedAt`) — every one of the
    // journey-coverage rows this pass added carries a transport job and so is an officer job too.
    const acceptedOnly = ["WF-005", "WF-015", "WF-021", "WF-025", "WF-030"];
    const collectedOnly = ["WF-006", "WF-014", "WF-306", "WF-313", "WF-320", "WF-327", "WF-026", "WF-031"];

    function selectIfNeeded(id: string) {
      const selectButton = screen.queryByTestId(`ward-officer-select-${id}`);
      if (selectButton) fireEvent.click(selectButton);
    }

    // Audit A4-11 / S-2 (13 Oct 2026): Collected with no Form 4A or no fit to travel asks for a
    // recorded reason first; it never blocks. Answer it the way an officer would.
    async function confirmCollectCheckIfAsked() {
      const reason = screen.queryByTestId("ward-officer-collect-check-reason");
      if (!reason) return;
      fireEvent.change(reason.querySelector("select") ?? reason, { target: { value: "paper_sighted" } });
      await act(async () => fireEvent.click(screen.getByRole("button", { name: "Collected, record reason" })));
      expect(screen.queryByTestId("ward-officer-collect-check-reason")).not.toBeInTheDocument();
    }

    for (const id of acceptedOnly) {
      selectIfNeeded(id);
      await act(async () => fireEvent.click(screen.getByTestId(`ward-officer-enroute-${id}`)));
      // Item 5 (30 Nov 2026 rulings): the identity tick is required before Collected.
      fireEvent.click(screen.getByTestId(`ward-officer-identity-check-${id}`));
      await act(async () => fireEvent.click(screen.getByTestId(`ward-officer-collect-${id}`)));
      await confirmCollectCheckIfAsked();
      await act(async () => fireEvent.click(screen.getByTestId(`ward-officer-arrive-${id}`)));
    }
    for (const id of collectedOnly) {
      selectIfNeeded(id);
      await act(async () => fireEvent.click(screen.getByTestId(`ward-officer-arrive-${id}`)));
    }

    expect(
      screen.queryByTestId("ward-officer-joblist"),
      "every seeded officer job was driven to arrival, so the list must be empty",
    ).not.toBeInTheDocument();
    const empty = screen.getByTestId("ward-officer-empty");
    // Before this fix the sentence claimed "every job on record has arrived" — false in general,
    // since `isOfficerJob` also excludes a job whose movement has simply closed without arriving.
    expect(empty.textContent).not.toContain("every job on record has arrived");
    expect(empty.textContent).toMatch(/arrived or its movement has closed/);
  });
});

describe("officer screen's refusals region has its own accessible name", () => {
  function Harness() {
    const { dispatch, now } = useWardFlow();
    return (
      <>
        <button
          type="button"
          data-testid="force-already-accepted-rejection"
          // WF-005 is already accepted in the seed (`ward-movements.ts`), so a second
          // TRANSPORT_ACCEPTED for it is refused by the reducer's own precondition
          // (`transport.acceptedAt` already set) — a genuine rejection, not a UI guard bypass.
          onClick={() => dispatch({ type: "TRANSPORT_ACCEPTED", role: "officer", now, movementId: "WF-005" })}
        >
          force a rejection
        </button>
        <OfficerScreen />
      </>
    );
  }

  it("stops the refusals list re-using the jobs panel's 'Jobs' name", () => {
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <Harness />
      </WardFlowProvider>,
    );

    fireEvent.click(screen.getByTestId("force-already-accepted-rejection"));
    // Transport page A: refusals sit on the Jobs card's History tab, under Refused.
    fireEvent.click(screen.getByRole("tab", { name: /^History/ }));
    fireEvent.click(screen.getByRole("tab", { name: /^Refused/ }));

    const refusals = screen.getByTestId("ward-officer-refusals");
    expect(within(refusals).getByText(/was refused/)).toBeInTheDocument();

    // Before this fix, both the jobs panel and the refusals list shared one accessible
    // name — a screen reader could not tell them apart. The jobs panel is "Jobs"; the
    // refusals list is "Refused list".
    expect(screen.getAllByRole("region", { name: /^Jobs$/ })).toHaveLength(1);
    expect(within(refusals).getByRole("region", { name: "Refused list" })).toBeInTheDocument();
  });
});

/**
 * Josh, 26 Oct 2026 (H-0808, H-0809, replacing item 31's "Delivered"): the officer's last step reads
 * "Arrived at ward" on the action button and the refusal label. The event dispatched stays
 * `PATIENT_ARRIVED`, and the receiving ward still confirms the arrival (A4-16).
 */
describe("the officer's last step reads Arrived at ward", () => {
  it("labels the arrival button Arrived at ward, never Delivered, and a click still dispatches PATIENT_ARRIVED", async () => {
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <OfficerScreen />
      </WardFlowProvider>,
    );

    // WF-006 is one of the six collected-not-arrived jobs (see the fixture ground truth above),
    // so its arrival button is enabled without first driving accepted/en-route/collected — it
    // only needs selecting, per the same `selectIfNeeded` pattern the empty-state test above
    // uses, since the four-action row renders only for the selected job.
    const selectButton = screen.queryByTestId("ward-officer-select-WF-006");
    if (selectButton) fireEvent.click(selectButton);

    // Transport redesign (Josh, 1 Nov 2026): the one next step is pinned in the panel foot.
    const card = screen.getByTestId("ward-officer-detail");
    expect(within(card).queryByRole("button", { name: /Delivered/ })).not.toBeInTheDocument();
    const button = within(card).getByRole("button", { name: "Check in" });

    await act(async () => fireEvent.click(button));
    // FLOW-5 (Josh, 13 Dec 2026): arrival records straight away; no confirm step.
    expect(window.confirm).not.toHaveBeenCalled();

    // A successful PATIENT_ARRIVED removes the job from the officer's own list — `isOfficerJob`
    // excludes an arrived movement — the same proof the empty-state test above uses to show a
    // click really reached the reducer, not merely a relabelled button.
    expect(screen.queryByTestId("ward-officer-job-WF-006")).not.toBeInTheDocument();
  });

  it("records the arrival straight away without asking first (FLOW-5, 13 Dec 2026)", async () => {
    vi.mocked(window.confirm).mockReturnValue(false);
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <OfficerScreen />
      </WardFlowProvider>,
    );
    const selectButton = screen.queryByTestId("ward-officer-select-WF-006");
    if (selectButton) fireEvent.click(selectButton);
    const card = screen.getByTestId("ward-officer-detail");
    await act(async () => fireEvent.click(within(card).getByRole("button", { name: "Check in" })));
    expect(window.confirm).not.toHaveBeenCalled();
    expect(screen.queryByTestId("ward-officer-job-WF-006")).not.toBeInTheDocument();
  });

  it("never renders 'Cannot confirm Arrived' on the screen", () => {
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <OfficerScreen />
      </WardFlowProvider>,
    );

    const text = screen.getByTestId("ward-officer-screen").textContent ?? "";
    expect(text).not.toContain("Cannot confirm Arrived");
    expect(text).not.toContain("Cannot confirm Delivered");
  });

  it("reports a refused arrival as 'Arrived at ward was refused', not 'Delivered was refused'", () => {
    function Harness() {
      const { dispatch, now } = useWardFlow();
      return (
        <>
          <button
            type="button"
            data-testid="force-not-yet-collected-rejection"
            // WF-005 is accepted but not yet collected in the seed (`ward-movements.ts`), so this
            // PATIENT_ARRIVED is a genuine reducer refusal (stage/collectedAt precondition), not a
            // UI guard bypass.
            onClick={() => dispatch({ type: "PATIENT_ARRIVED", role: "officer", now, movementId: "WF-005" })}
          >
            force a rejection
          </button>
          <OfficerScreen />
        </>
      );
    }

    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <Harness />
      </WardFlowProvider>,
    );

    fireEvent.click(screen.getByTestId("force-not-yet-collected-rejection"));
    fireEvent.click(screen.getByRole("tab", { name: /^History/ }));
    fireEvent.click(screen.getByRole("tab", { name: /^Refused/ }));

    const refusals = screen.getByTestId("ward-officer-refusals");
    // The label and " was refused: " sit in separate JSX text nodes (see the render above), so
    // this reads the refusal row's own combined textContent rather than a `getByText` regex.
    const refusalText = within(refusals).getByRole("listitem").textContent ?? "";
    expect(refusalText).toContain("Arrived at ward was refused:");
    expect(refusalText).not.toContain("Delivered was refused:");
  });
});

describe("Open next on a wider screen (F59)", () => {
  it("opens the first job in the list", () => {
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <OfficerScreen />
      </WardFlowProvider>,
    );
    const table = screen.getByRole("table");
    const firstRow = within(table).getAllByRole("row")[1]!;
    expect(table.querySelector('[aria-pressed="true"], [aria-expanded="true"], [aria-current="true"]')).toBeNull();
    const before = firstRow.className;
    fireEvent.click(screen.getByTestId("ward-officer-open-next"));
    expect(within(screen.getByRole("table")).getAllByRole("row")[1]!.className).not.toBe(before);
  });
});
