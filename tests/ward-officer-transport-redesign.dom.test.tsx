import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { installMatchMediaStub } from "./setup/jsdom.setup";
import "@testing-library/jest-dom/vitest";

import { OfficerScreen, isOfficerJob } from "@/components/ward-management/officer/officer-screen";
import { resetWardAccessStoreForTests, setWardAccess } from "@/components/ward-management/shell/ward-access-store";
import { setWardFeatureFlagOnDevice } from "@/components/ward-management/shell/ward-feature-flag-store";
import { useWardFlow, WardFlowOverride, WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { resolveSubjectPatient } from "@/components/ward-management/ward-patient-resolver";
import { legalNowText } from "@/components/ward-management/ward-transport-checks";
import { ToastProvider } from "@/components/wf";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

/**
 * The Transport desk redesign (Josh, 31 Oct 2026, "Yes to all"), built from the approved
 * `transport`, `as-officer-home` and `pop-officer-job` mock-ups. Synthetic seed data only.
 */
afterEach(() => {
  cleanup();
  installMatchMediaStub(false);
  act(() => {
    setWardFeatureFlagOnDevice("role-access", null);
    resetWardAccessStoreForTests();
  });
});

function renderDesk(extra?: React.ReactNode) {
  render(
    <WardFlowProvider initialNow={NOW_ANCHOR}>
      {extra}
      <OfficerScreen />
    </WardFlowProvider>,
  );
}

function asOfficerDesk() {
  act(() => {
    setWardFeatureFlagOnDevice("role-access", true);
    setWardAccess({ role: "officer", scope: { kind: "jobs" } });
  });
}

const state = seedWardFlowState();
const jobs = state.movements.filter(isOfficerJob);

describe("Transport desk redesign", () => {
  it.each([false, true])("names people surname first (phone=%s)", (phone) => {
    installMatchMediaStub(phone);
    renderDesk();
    const job = jobs.find((movement) => resolveSubjectPatient(movement, state).patient)!;
    const info = resolveSubjectPatient(job, state);
    expect(screen.getByTestId(`ward-officer-patient-${job.id}`)).toHaveTextContent(info.formalName);
    // Names wrap in full: never cut to an ellipsis.
    expect(screen.getByTestId(`ward-officer-patient-${job.id}`).textContent).not.toContain("…");
  });

  it("finds a job by the patient's name in either order (shown surname first)", () => {
    installMatchMediaStub(false);
    renderDesk();
    const job = jobs.find((movement) => resolveSubjectPatient(movement, state).patient)!;
    const info = resolveSubjectPatient(job, state);
    const box = screen.getByLabelText("Highlight transport jobs");
    const row = () => screen.getByTestId(`ward-officer-patient-${job.id}`).closest("tr")!;
    for (const name of [info.displayName, info.formalName]) {
      fireEvent.change(box, { target: { value: name } });
      expect(row()).toHaveAttribute("data-highlight", "true");
    }
  });

  it("keeps the open-job count out of the title, on the Jobs tab", () => {
    renderDesk();
    // Page tops (Josh, 9 Nov 2026): the h1 names the desk and the Jobs folder tab carries the count.
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Transport desk right now");
    expect(screen.getByRole("tab", { name: new RegExp(`^Jobs\\s*${jobs.length}$`, "u") })).toBeInTheDocument();
    expect(screen.queryByText("Transport dispatch")).toBeNull();
  });

  it("reads routes from first, then the ward, with 'to' spoken", () => {
    renderDesk();
    const job = jobs[0]!;
    const row = screen.getByTestId(`ward-officer-job-${job.id}`);
    const route = row.querySelectorAll("td")[1]!;
    // "PEEL → Maali (Ward 4.2)": the arrow is hidden from screen readers, which hear "to".
    expect(route.textContent).toMatch(/^\S+ → +to \S/);
    expect(route.textContent).not.toMatch(/ from /);
  });

  // Deep audit (4 Nov 2026): the cell names the gap that blocks the next step, or a quiet count.
  it("says one thing in the Forms cell: the blocking form, 'N to upload' or 'All forms'", () => {
    renderDesk();
    const list = screen.getByTestId("ward-officer-joblist");
    const text = list.textContent ?? "";
    expect(text).toMatch(/Form 4A needed|\d to upload|All forms/);
    expect(text).not.toMatch(/forms? missing/);
    expect(text).not.toMatch(/\d of 3(?! forms recorded)/);
  });

  it.each([false, true])("explains why an accepted job cannot go en route before handover (phone=%s)", (phone) => {
    installMatchMediaStub(phone);
    const job = jobs.find(
      (item) => item.transport?.acceptedAt !== undefined && item.transport.enRouteAt === undefined,
    )!;
    function AwaitingHandover() {
      const world = useWardFlow();
      return (
        <WardFlowOverride value={{ ...world, movements: [{ ...job, stage: "placement_requested" }] }}>
          <OfficerScreen />
        </WardFlowOverride>
      );
    }
    if (phone) window.history.replaceState(null, "", `/bedchart/transport/officer?job=${job.id}`);
    try {
      render(
        <ToastProvider>
          <WardFlowProvider initialNow={NOW_ANCHOR}>
            <AwaitingHandover />
          </WardFlowProvider>
        </ToastProvider>,
      );
      const next = screen.getByTestId(`${phone ? "ward-officer-enroute" : "ward-officer-next"}-${job.id}`);
      // Item 8 (D-450): on the list the kit Button carries its own reason (announced through
      // aria-describedby, and shown as a tip); on the phone the printed note and a title stay.
      const describedBy = next.getAttribute("aria-describedby") ?? "";
      const described = describedBy
        .split(" ")
        .map((id) => document.getElementById(id)?.textContent ?? "")
        .join(" ")
        .trim();
      expect(described).not.toBe("");
      const title = next.getAttribute("title");
      if (phone) expect(title).toContain("cannot leave to collect");
      expect(next).toHaveAttribute("aria-disabled", "true");
      fireEvent.click(next);
      const toast = screen.getByTestId("toast");
      // The pressed button says why in a toast too, in the same words as the step's own reason.
      expect(toast).toHaveTextContent(title ?? "cannot leave to collect");
      expect(next).toHaveAttribute("aria-disabled", "true");
      fireEvent.click(within(toast).getByRole("button", { name: /^Dismiss/u }));
      expect(screen.queryByTestId("toast")).toBeNull();
    } finally {
      if (phone) window.history.replaceState(null, "", "/");
    }
  });

  it("names Legal now in the job panel header when the booking has no legal status", () => {
    renderDesk();
    const unrecorded = jobs.find((movement) => movement.transport?.transportLegalStatus === undefined);
    if (!unrecorded) throw new Error("the seed has no job with the transport's legal status unrecorded");
    fireEvent.click(screen.getByTestId(`ward-officer-select-${unrecorded.id}`));
    const panel = screen.getByTestId("ward-officer-detail");
    // TR2 (3 Nov 2026): the header falls back to Legal now rather than a blank.
    expect(panel).toHaveTextContent(legalNowText(unrecorded));
    // r10: the booking facts (with "Transport logged as") sit in the job panel's Forms tab.
    fireEvent.click(within(panel).getByRole("tab", { name: /^Forms/ }));
    // Transport redesign (Josh, 1 Nov 2026): a gap says "Not recorded" in place in the booking facts.
    expect(within(panel).getByTestId(`ward-officer-transport-legal-status-${unrecorded.id}`)).toHaveTextContent(
      /Transport logged as\s*Not recorded/,
    );
    // The forms count is said once, beside its heading.
    expect(within(panel).queryByText(/of 3 uploaded/)).toBeNull();
  });

  it.each([false, true])("shows cancelled transport at every width (phone=%s)", (phone) => {
    installMatchMediaStub(phone);
    function Withdraw() {
      const { dispatch, now } = useWardFlow();
      return (
        <button
          type="button"
          data-testid="withdraw-booked-referral"
          // WF-005 is seeded with transport accepted, so withdrawing it sends the officer a notice.
          onClick={() => dispatch({ type: "WITHDRAW_REFERRAL", role: "coordinator", now, movementId: "WF-005" })}
        >
          withdraw
        </button>
      );
    }
    renderDesk(<Withdraw />);
    expect(screen.queryByTestId("officer-cancellation-notices")).toBeNull();
    fireEvent.click(screen.getByTestId("withdraw-booked-referral"));
    const card = screen.getByTestId("officer-cancellation-notices");
    expect(within(card).getByRole("heading", { name: "Cancelled transport" })).toBeInTheDocument();
    expect(within(card).getAllByRole("listitem").length).toBeGreaterThan(0);
  });

  it("lists every job and the Providers row on the coordinator's view", () => {
    renderDesk();
    expect(screen.getByTestId("ward-officer-joblist").querySelectorAll("tr")).toHaveLength(jobs.length);
    // r10: the kit's "Show all N" (the Needs transport card has its own), so look inside the Jobs card.
    const jobsCard = screen.getByTestId("ward-officer-joblist").closest<HTMLElement>('[aria-label="Jobs"]')!;
    expect(within(jobsCard).queryByRole("button", { name: /^Show all \d+( jobs)?$/ })).toBeNull();
    // r10 (ROLE BRANCH note, officer-screen.tsx): no "Choose a patient" hint over a list that says it already.
    expect(screen.queryByText("Choose a patient to open their job")).toBeNull();
  });
});

describe("Transport desk, the transport officer's own view (as-officer-home)", () => {
  it("opens on the first 8 jobs, then Show all", () => {
    asOfficerDesk();
    renderDesk();
    expect(jobs.length).toBeGreaterThan(8);
    expect(screen.getByRole("heading", { level: 1, name: "Transport desk right now" })).toBeInTheDocument();
    const list = screen.getByTestId("ward-officer-joblist");
    expect(list.querySelectorAll("tr")).toHaveLength(8);
    fireEvent.click(screen.getByRole("button", { name: `Show all ${jobs.length}` }));
    expect(screen.getByTestId("ward-officer-joblist").querySelectorAll("tr")).toHaveLength(jobs.length);
    expect(screen.queryByText("Choose a patient to open their job")).toBeNull();
  });

  it("shows every job while a highlight is on, so nothing lit is hidden", () => {
    asOfficerDesk();
    renderDesk();
    fireEvent.change(screen.getByRole("searchbox", { name: "Highlight transport jobs" }), { target: { value: "WF" } });
    expect(screen.getByTestId("ward-officer-joblist").querySelectorAll("tr")).toHaveLength(jobs.length);
  });

  it("keeps one Copy for handover on a phone, as the top's first chip", () => {
    installMatchMediaStub(true);
    asOfficerDesk();
    renderDesk();
    // Page tops (Josh, 9 Nov 2026): the desk's own actions are the top's chips, so Copy for handover
    // moved from under the list to the chip row. There is still only one.
    const copies = screen.getAllByRole("button", { name: "Copy for handover" });
    expect(copies).toHaveLength(1);
    expect(copies[0]!.closest("[data-wf-hero]")).not.toBeNull();
  });
});

describe("M3: check in arrives from Movements (Josh, 3 Nov 2026)", () => {
  afterEach(() => window.history.replaceState(null, "", "/"));

  it("opens the job named in the address, and the first choice on the page clears it", () => {
    installMatchMediaStub(false);
    const job = jobs.find((movement) => movement.transport !== undefined)!;
    window.history.replaceState(null, "", `/bedchart/transport/officer?job=${job.id}`);
    renderDesk();
    const panel = screen.getByTestId("ward-officer-detail");
    expect(panel).toHaveTextContent(resolveSubjectPatient(job, state).formalName);
    act(() => {
      fireEvent.keyDown(window, { key: "Escape" });
    });
    expect(screen.queryByTestId("ward-officer-detail")).toBeNull();
    expect(window.location.search).toBe("");
  });

  it("ignores a job the desk does not hold", () => {
    installMatchMediaStub(false);
    window.history.replaceState(null, "", "/bedchart/transport/officer?job=not-a-job");
    renderDesk();
    expect(screen.queryByTestId("ward-officer-detail")).toBeNull();
  });

  it("says on the officer's own desk how many pulled beds have no transport booked, and who books them (D-285)", () => {
    asOfficerDesk();
    renderDesk();
    const awaiting = state.movements.filter(
      (movement) =>
        !movement.closure &&
        (movement.stage === "pulled" || movement.stage === "handover_ready") &&
        movement.transport === undefined,
    ).length;
    expect(awaiting, "the seed has pulled beds waiting for a booking").toBeGreaterThan(0);
    expect(screen.getByTestId("ward-officer-figure-need")).toHaveTextContent(`${awaiting} need transport`);
    // DA-155 (26 Dec 2026): the next job leads the top line, and this is the quiet line beside it.
    expect(screen.getByTestId("ward-officer-act")).toHaveTextContent("Next job: ");
    expect(screen.getByTestId("ward-officer-hero-open-next")).toHaveTextContent("Open next");
    expect(screen.getByTestId("ward-officer-needs-line")).toHaveTextContent(
      `${awaiting} pulled beds have no transport booked yet · the sending ED, ward or team books`,
    );
    // The officer books nothing: no booking button anywhere on the desk.
    expect(screen.queryByRole("button", { name: /Record booking|Log/u })).toBeNull();
    expect(screen.queryByTestId("ward-officer-hero-log-booking")).toBeNull();
  });
});
