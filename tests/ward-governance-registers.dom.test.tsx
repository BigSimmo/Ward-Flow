import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import {
  GovernanceAccessRecordPanel,
  GovernanceOverridesRegisterPanel,
  GovernanceWorkbench,
} from "@/components/ward-management/governance-registers";
import { NO_OVERRIDE_RECORDED_NOTICE } from "@/components/ward-management/override-register";
import { OVERRIDE_REASONS, type OverrideReason } from "@/components/ward-management/ward-change-reasons";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { useWardFlow, WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import type { MovementId } from "@/components/ward-management/ward-model";
import { allUnits, NOW_ANCHOR } from "@/components/ward-management/ward-sites";

/**
 * These are the legacy source panels that `GovernanceView` now exposes separately from its captured
 * session-event register. This suite keeps their narrower claims honest while the mounted Governance
 * suite covers the real audit-event review workflow.
 *
 * The access-record finding this build exists to catch: the drawing's Access record tab
 * (`governance-third-edition.html:5790`) claims, unqualified, "Every time somebody opened a
 * person's record, most recent first, across the whole network." That is false — the only access
 * log in this app is session-only, per-page, and has no `who` (`search/access-record.ts`). The
 * second `describe` block below is the guard that this screen never renders that sentence, or any
 * paraphrase of it.
 */

const NOW = NOW_ANCHOR;
const REASON: OverrideReason = OVERRIDE_REASONS[1];
const UNIT_A = allUnits()[0];

/** A movement the reducer will actually accept a referral for, resolved from the real seed rather
 *  than hand-built — same technique as `tests/ward-override-register-render.dom.test.tsx`. */
const REFERABLE: MovementId = (() => {
  const movement = seedWardFlowState().movements.find((candidate) => candidate.stage === "placement_requested");
  if (!movement) throw new Error("the seed no longer holds a referable movement");
  return movement.id;
})();

function RegisterHarness() {
  const { movements, units, now, dispatch, rejections } = useWardFlow();
  return (
    <>
      <button
        type="button"
        data-testid="record-override"
        onClick={() =>
          dispatch({
            type: "REFER_TO_UNITS",
            role: "coordinator",
            now,
            movementId: REFERABLE,
            unitIds: [UNIT_A.id],
            overrideReason: REASON,
          })
        }
      >
        Record an override
      </button>
      {/* A refused dispatch is silent on screen — surfaced so a mistyped event does not leave every
          assertion below quietly measuring an empty register. */}
      <span data-testid="rejection-count">{rejections.length}</span>
      <GovernanceOverridesRegisterPanel movements={movements} units={units} now={now} />
    </>
  );
}

function renderRegister() {
  return render(
    <WardFlowProvider initialNow={NOW}>
      <RegisterHarness />
    </WardFlowProvider>,
  );
}

describe("GovernanceOverridesRegisterPanel", () => {
  it("labels the legacy override source as a register without inventing a historical gate verdict", () => {
    renderRegister();
    const panel = screen.getByTestId("ward-governance-overrides-register");
    expect(within(panel).getByRole("heading", { name: "Overrides register" })).toBeInTheDocument();
    expect(panel).toHaveTextContent("Every override this system has recorded, across the network");
    // A recorded override does not retain evidence that an eligibility gate failed at that time.
    expect(panel).not.toHaveTextContent("Gate overridden");
  });

  it("shows the real empty state on the seeded fixture — nothing is fabricated", () => {
    renderRegister();
    const panel = screen.getByTestId("ward-governance-overrides-register");
    expect(within(panel).getByTestId("ward-override-register-empty")).toHaveTextContent(NO_OVERRIDE_RECORDED_NOTICE);
  });

  it("renders a real override the moment one is dispatched through the live reducer", () => {
    renderRegister();
    const panel = screen.getByTestId("ward-governance-overrides-register");
    expect(within(panel).queryByTestId("ward-override-register")).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId("record-override"));
    expect(screen.getByTestId("rejection-count"), "the dispatch was refused by the reducer").toHaveTextContent("0");

    const list = within(panel).getByTestId("ward-override-register");
    expect(within(list).getByTestId(`ward-override-entry-${REFERABLE}`)).toBeInTheDocument();
    expect(within(list).getByTestId(`ward-override-reason-${REFERABLE}`)).toHaveTextContent(REASON);
    const destinations = within(list).getByTestId(`ward-override-units-${REFERABLE}`);
    expect(destinations).toHaveTextContent(`Referred by override to ${UNIT_A.name}`);
    // A recorded override does not establish that an eligibility gate failed at that time.
    expect(destinations).not.toHaveTextContent(/failing gate/i);
  });
});

describe("GovernanceAccessRecordPanel", () => {
  it("never claims a durable, network-wide, who-naming access record — the one finding this build must not cross", () => {
    render(<GovernanceAccessRecordPanel />);
    const panel = screen.getByTestId("ward-governance-access-record");
    // The exact false claim the drawing makes (governance-third-edition.html:5790) — proven absent
    // here rather than merely undocumented, in either its verbatim or its "whole network" form.
    expect(panel).not.toHaveTextContent("Every time somebody opened a person's record");
    expect(panel).not.toHaveTextContent(/across the whole network/i);
  });

  it("states plainly what the real access record is, and that it is not this", () => {
    render(<GovernanceAccessRecordPanel />);
    const panel = screen.getByTestId("ward-governance-access-record");
    expect(panel).toHaveTextContent("Kept for this session only, and none is sent anywhere.");
    expect(within(panel).getByTestId("ward-governance-access-record-scope")).toHaveTextContent(
      "No row names who looked",
    );
  });
});

describe("removed session, legacy, and effectiveness tabs", () => {
  it("is not offered, and the override table does not show an audit id or a route", () => {
    const seed = seedWardFlowState();
    render(<GovernanceWorkbench movements={seed.movements} units={seed.units} now={NOW} />);
    expect(screen.queryByRole("tab", { name: "Session activity" })).not.toBeInTheDocument();
    expect(screen.queryByRole("tab", { name: "Session Access Record" })).not.toBeInTheDocument();
    expect(screen.queryByRole("tab", { name: "Older notes" })).not.toBeInTheDocument();
    expect(screen.queryByRole("tab", { name: "Legacy facts" })).not.toBeInTheDocument();
    expect(screen.queryByRole("tab", { name: "Effectiveness" })).not.toBeInTheDocument();
    expect(screen.queryByTestId("ward-governance-access-session-only")).not.toBeInTheDocument();
    expect(screen.queryByRole("columnheader", { name: "Audit ID" })).not.toBeInTheDocument();
    expect(screen.queryByRole("columnheader", { name: "Location · Route" })).not.toBeInTheDocument();
    expect(screen.queryByText("Transfer Route")).not.toBeInTheDocument();
    expect(screen.queryByText("Override Audit ID")).not.toBeInTheDocument();
  });
});

describe("the override and decision registers hold only what this session records", () => {
  it("starts empty, says so, and states no invented safety record", () => {
    const seed = seedWardFlowState();
    const { container } = render(
      <WardFlowProvider initialNow={NOW}>
        <GovernanceWorkbench movements={seed.movements} units={seed.units} now={NOW} />
      </WardFlowProvider>,
    );
    fireEvent.click(screen.getByRole("radio", { name: /^Review/ }));
    const text = container.textContent ?? "";
    expect(text).toContain("No override audit is recorded in this session.");
    expect(text).toContain("Safety incidents are not recorded here");
    // Page tops (9 Nov 2026): the title reads "Review this session".
    expect(text).toContain("this session");
    for (const invented of ["Pendelton", "OVR-107", "Zero Safety Incidents", "Past 24 Hours Statewide"]) {
      expect(text, invented).not.toContain(invented);
    }
  });

  it("opening a waiting event records nothing; a review is only the drawer's own Reviewed press", () => {
    function Harness() {
      const flow = useWardFlow();
      return <GovernanceWorkbench movements={flow.movements} units={flow.units} now={NOW} api={flow} />;
    }
    render(
      <WardFlowProvider initialNow={NOW}>
        <Harness />
      </WardFlowProvider>,
    );
    // Audit four item 100: the Record review chip and its form (verdict, role, notes) are gone, so there
    // is no empty form to open. Opening an event must still record nothing on its own.
    expect(screen.queryByRole("button", { name: "Record review" })).toBeNull();
    const firstRow = document.querySelector<HTMLButtonElement>("[data-audit-row]");
    expect(firstRow).not.toBeNull();
    fireEvent.click(firstRow!);
    const reviewedBefore = screen.getByRole("radio", { name: /^Review/ }).textContent;
    expect(document.getElementById("endorseVerdict")).toBeNull();
    expect(screen.getByRole("radio", { name: /^Review/ }).textContent).toBe(reviewedBefore);
    expect(document.body.textContent).not.toContain("Reviewed recorded");
    expect(document.body.textContent).not.toContain("no adverse patient safety events");
  });
});

describe("Governance v10 pass (10 Oct 2026)", () => {
  it("reads Gaps by site as a real table with a Frac pill in each applicable cell", () => {
    const seed = seedWardFlowState();
    render(
      <WardFlowProvider initialNow={NOW}>
        <GovernanceWorkbench movements={seed.movements} units={seed.units} now={NOW} />
      </WardFlowProvider>,
    );
    fireEvent.click(screen.getByRole("radio", { name: /^Forms to chase/ }));
    const table = within(screen.getByRole("region", { name: "Gaps by site" })).getByRole("table");
    const fracs = within(table).getAllByTestId("wf-frac");
    expect(fracs.length).toBeGreaterThan(0);
    for (const frac of fracs) expect(frac.textContent).toMatch(/^\d+\/\d+\d+ of \d+ .+ recorded$/);
  });

  it("shows finished seclusion and restraint as the record, named by record, not a bare form code (GV1)", () => {
    const seed = seedWardFlowState();
    render(
      <WardFlowProvider initialNow={NOW}>
        <GovernanceWorkbench movements={seed.movements} units={seed.units} now={NOW} />
      </WardFlowProvider>,
    );
    fireEvent.click(screen.getByRole("radio", { name: /^Registers/ }));
    // GV1 (Josh, 3 Nov 2026): finished episodes and ward incidents are the record here, live ones are in Forms.
    expect(screen.getByRole("region", { name: "Seclusion and restraint, finished" })).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Ward incidents" })).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/Form 1[01]\b/);
  });
});

describe("Governance phone review sheet (audit settings-4, 13 Oct 2026)", () => {
  it("records Reviewed in one tap, with no greyed button, then loads the next waiting event", () => {
    const original = window.matchMedia;
    window.matchMedia = ((query: string) => ({
      matches: query === "(max-width: 46.4375rem)",
      media: query,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    })) as unknown as typeof window.matchMedia;
    try {
      function Harness() {
        const flow = useWardFlow();
        return <GovernanceWorkbench movements={flow.movements} units={flow.units} now={NOW} api={flow} />;
      }
      render(
        <WardFlowProvider initialNow={NOW}>
          <Harness />
        </WardFlowProvider>,
      );
      fireEvent.click(screen.getByRole("button", { name: "Open newest" }));
      const sheet = screen.getByRole("dialog");
      const firstTitle = within(sheet).getByRole("heading", { level: 2 }).textContent;
      // Audit four item 100: the Record review chip is gone; Reviewed in the sheet is the one review.
      expect(screen.queryByRole("button", { name: /Record review/ })).toBeNull();
      const reviewed = within(sheet).getByRole("button", { name: "Reviewed" });
      expect(reviewed).not.toHaveAttribute("aria-disabled", "true");
      fireEvent.click(reviewed);
      // Page tops (9 Nov 2026): the Review tab carries the waiting count.
      expect(screen.getByRole("radio", { name: /^Review/ })).toHaveTextContent("5");
      // The same sheet now holds the next waiting event.
      const next = screen.getByRole("dialog");
      expect(within(next).getByRole("heading", { level: 2 }).textContent).not.toBe(firstTitle);
    } finally {
      window.matchMedia = original;
    }
  });
});

describe("Governance phone audit fixes (13 Oct 2026)", () => {
  function withPhone(run: () => void) {
    const original = window.matchMedia;
    window.matchMedia = ((query: string) => ({
      matches: query === "(max-width: 46.4375rem)",
      media: query,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    })) as unknown as typeof window.matchMedia;
    try {
      function Harness() {
        const flow = useWardFlow();
        return <GovernanceWorkbench movements={flow.movements} units={flow.units} now={NOW} api={flow} />;
      }
      render(
        <WardFlowProvider initialNow={NOW}>
          <Harness />
        </WardFlowProvider>,
      );
      run();
    } finally {
      window.matchMedia = original;
      window.localStorage.removeItem("ward-flow-discreet-names");
    }
  }

  it("shows the recorded before, requested and after facts and an Open movement link in the review sheet", () => {
    withPhone(() => {
      fireEvent.click(screen.getByRole("button", { name: "Open newest" }));
      const facts = screen.getByTestId("ward-governance-phone-facts");
      expect(facts).toHaveTextContent("Before");
      expect(facts).toHaveTextContent("Requested");
      expect(facts).toHaveTextContent("After");
      expect(facts).toHaveTextContent("Voluntary");
      expect(screen.getByRole("link", { name: /Open movement/ })).toBeInTheDocument();
    });
  });

  it("states the register's relation to the hero's session counts, so the two agree", () => {
    withPhone(() => {
      const hero = screen.getByTestId("ward-governance-phone");
      // NEW-42: the refused pull is not an override.
      expect(hero).toHaveTextContent(/2\s*overrides/);
      // Page tops (9 Nov 2026): Registers sits behind More on a phone.
      fireEvent.click(screen.getByRole("button", { name: "More" }));
      fireEvent.click(screen.getByRole("menuitem", { name: /Registers/ }));
      expect(screen.getByTestId("ward-governance-overrides-session")).toHaveTextContent(
        "2 override events from this session wait in Review. Saved on a referral: 2.",
      );
      expect(screen.getByTestId("ward-governance-access-session")).toHaveTextContent(
        "Searches this session only. 1 record opening waits in Review.",
      );
    });
  });

  it("reads the Review tab from the Waiting count and names follow-ups apart", () => {
    withPhone(() => {
      // Page tops (9 Nov 2026): the Review tab carries the waiting count, the act row the follow-ups.
      const reviewTab = () => screen.getByRole("radio", { name: /^Review/ });
      expect(reviewTab()).toHaveTextContent("6");
      fireEvent.click(screen.getByRole("button", { name: "Open newest" }));
      fireEvent.click(screen.getByRole("button", { name: "Follow-up" }));
      // A follow-up stays in the list (so the tab still counts it); the act row names it apart.
      expect(reviewTab()).toHaveTextContent("6");
      expect(screen.getByTestId("ward-governance-act")).toHaveTextContent("1 follow-up required");
    });
  });

  it("announces the phone review only once the reducer has confirmed it", () => {
    withPhone(() => {
      fireEvent.click(screen.getByRole("button", { name: "Open newest" }));
      fireEvent.click(screen.getByRole("button", { name: "Follow-up" }));
      const live = Array.from(document.querySelectorAll('p[aria-live="polite"]')).map((node) => node.textContent);
      expect(live).toContain("Follow-up required recorded.");
      expect(live).not.toContain("Recording review…");
    });
  });

  it("names the category and UMRN on each row, filters from the hero, lists reviewed events and opens a site's gaps", () => {
    withPhone(() => {
      const list = screen.getByRole("region", { name: "Waiting for review" });
      expect(list).toHaveTextContent("Legal status · Not saved, record changed first");
      expect(list.textContent ?? "").toMatch(/ · UM\d+/);
      const overrides = screen.getByTestId("wf-phone-hero-figure-override");
      fireEvent.click(overrides);
      expect(overrides).toHaveAttribute("aria-pressed", "true");
      // V3-54 (13 Dec 2026 audit): Everything today's chip row dims a zero chip too; count the rows only.
      expect(list.querySelectorAll('li[data-dim="true"]').length).toBe(4);

      fireEvent.click(screen.getByRole("radio", { name: /^Audit trail/ }));
      expect(screen.getByRole("region", { name: "Audit trail this session" })).toHaveTextContent(
        "No event has been reviewed yet.",
      );

      fireEvent.click(screen.getByRole("radio", { name: /^Forms to chase/ }));
      expect(screen.getByRole("region", { name: "Gaps by site" })).toHaveTextContent("A gap is a form step");
      const firstSite = within(screen.getByRole("region", { name: "Gaps by site" })).getAllByRole("button")[0];
      fireEvent.click(firstSite);
      expect(screen.getByRole("dialog")).toHaveTextContent("Patients with a gap");
    });
  });

  it("shows full names in the phone rows even with the removed Discreet names key set (D-83)", () => {
    window.localStorage.setItem("ward-flow-discreet-names", "on");
    withPhone(() => {
      const list = screen.getByRole("region", { name: "Waiting for review" });
      expect(list.textContent ?? "").not.toMatch(/\b[A-Z]{2} · UM\d+/);
      // Each subject line is "<full name> · <UMRN>", never initials.
      const subjects = [...list.querySelectorAll("span")]
        .map((span) => span.textContent ?? "")
        .filter((text) => /^[^·]+ · UM\d+$/.test(text));
      expect(subjects.length).toBeGreaterThan(0);
      for (const subject of subjects) expect(subject).toMatch(/^[A-Z][a-z'-]+,? [A-Z][a-z'-]+.* · UM\d+$/);
    });
  });
});
