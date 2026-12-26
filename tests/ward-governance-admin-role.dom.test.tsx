import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { GovernanceWorkbench } from "@/components/ward-management/governance-registers";
import { resetWardAccessStoreForTests, setWardAccess } from "@/components/ward-management/shell/ward-access-store";
import { setWardFeatureFlagOnDevice } from "@/components/ward-management/shell/ward-feature-flag-store";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { useWardFlow, WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

/**
 * Governance as the access admin (redesign build, Josh, 31 Oct 2026): this desk sees no patients and
 * no clinical content, so it has Review and the Audit trail only, and with nothing to review the page
 * is the tabs and one empty state that points to the Access log in Settings.
 */

afterEach(() => {
  act(() => {
    setWardFeatureFlagOnDevice("role-access", null);
    resetWardAccessStoreForTests();
  });
});

function asDesk(role: "admin" | "coordinator") {
  act(() => {
    setWardFeatureFlagOnDevice("role-access", true);
    setWardAccess({ role, scope: { kind: "statewide" } });
  });
}

function renderEmpty() {
  const seed = seedWardFlowState();
  // r10: the workbench reads the shared record (the Audit trail tab), so it needs the provider.
  return render(
    <WardFlowProvider initialNow={NOW_ANCHOR}>
      <GovernanceWorkbench movements={seed.movements} units={seed.units} now={NOW_ANCHOR} />
    </WardFlowProvider>,
  );
}

function withPhone(run: () => void) {
  const original = window.matchMedia;
  window.matchMedia = ((query: string) => ({
    matches: query === "(max-width: 46.4375rem)",
    media: query,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  })) as unknown as typeof window.matchMedia;
  try {
    run();
  } finally {
    window.matchMedia = original;
  }
}

describe("Governance as the access admin", () => {
  it("offers only Review and Audit trail, with no chronology link", () => {
    asDesk("admin");
    renderEmpty();
    const tabs = screen.getAllByRole("radio").map((tab) => tab.textContent ?? "");
    expect(tabs.some((label) => label.startsWith("Review"))).toBe(true);
    expect(tabs.some((label) => label.startsWith("Audit trail"))).toBe(true);
    expect(tabs.some((label) => /gaps|Registers|Reports/i.test(label))).toBe(false);
    expect(screen.queryByRole("link", { name: /PIR chronology/ })).not.toBeInTheDocument();
  });

  it("shows one empty state with the Access log link when nothing waits", () => {
    asDesk("admin");
    renderEmpty();
    // Item 5 (18 Dec 2026): the demo holds open access requests, so the empty state counts them, a count only.
    expect(screen.queryByRole("heading", { name: "Nothing waiting for review" })).not.toBeInTheDocument();
    expect(screen.getByTestId("ward-governance-empty-title")).toHaveTextContent(/^\d+ access requests? to review$/);
    // Item 20: no empty hero band (no figures, step or chips) while nothing waits for review.
    expect(screen.queryByTestId("ward-governance-act")).not.toBeInTheDocument();
    // Audit two #124 (28 Nov 2026): the Access log's one home is the Audit trail, so this opens that tab.
    const accessLog = screen.getByRole("button", { name: "Open the Access log" });
    fireEvent.click(accessLog);
    expect(screen.getByRole("radio", { name: /^Audit trail/ })).toBeChecked();
    expect(screen.queryByRole("button", { name: "Record review" })).not.toBeInTheDocument();
    expect(screen.queryByRole("radiogroup", { name: "Show in the review list" })).not.toBeInTheDocument();
  });

  it("keeps the review list and its controls when events wait", () => {
    asDesk("admin");
    function Harness() {
      const flow = useWardFlow();
      return <GovernanceWorkbench movements={flow.movements} units={flow.units} now={NOW_ANCHOR} api={flow} />;
    }
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <Harness />
      </WardFlowProvider>,
    );
    // r10: the hero's "Record review" chip is gone; Reviewed sits in the event drawer's foot, and the
    // hero's action opens the newest waiting event.
    expect(screen.getByTestId("ward-governance-review-next")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Open the Access log" })).not.toBeInTheDocument();
  });

  it("drops Gaps, Registers and Reports on a phone", () => {
    withPhone(() => {
      asDesk("admin");
      renderEmpty();
      const phone = screen.getByTestId("ward-governance-phone");
      expect(phone).not.toHaveTextContent("Forms to chase");
      expect(screen.queryByRole("button", { name: /Registers/ })).not.toBeInTheDocument();
      expect(screen.queryByRole("button", { name: /Reports/ })).not.toBeInTheDocument();
      expect(screen.queryByRole("button", { name: /Review next/ })).not.toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Open the Access log" })).toBeInTheDocument();
      expect(screen.getByRole("link", { name: "Open Staff access" })).toHaveAttribute(
        "href",
        "/bedchart/settings#access",
      );
      expect(screen.getByRole("radio", { name: /^Review/ })).toHaveTextContent("2");
      // WF-46: phone Audit trail tab matches the desktop label (was "Reviewed").
      expect(screen.getByRole("radio", { name: /^Audit trail/ })).toBeInTheDocument();
      // Without an api the audit read is refused — empty copy names who can read it.
      fireEvent.click(screen.getByRole("radio", { name: /^Audit trail/ }));
      // Item 21: the dead "read by coordinators" card is left out of this desk.
      expect(screen.queryByText("Audit is read by coordinators.")).not.toBeInTheDocument();
    });
  });
});

describe("Governance as the access admin: parts that do not apply", () => {
  it("leaves out the captured events card and its coordinator-role note on the Audit trail", () => {
    asDesk("admin");
    renderEmpty();
    fireEvent.click(screen.getByRole("radio", { name: /^Audit trail/ }));
    expect(screen.queryByText(/require the coordinator role/)).not.toBeInTheDocument();
    expect(screen.queryByText("Record access unavailable")).not.toBeInTheDocument();
    expect(screen.queryByText("Captured this session")).not.toBeInTheDocument();
  });
});

describe("Governance as the coordinator", () => {
  it("keeps every view, the chronology link and no Access log link", () => {
    asDesk("coordinator");
    renderEmpty();
    fireEvent.click(screen.getByRole("radio", { name: /^Review/ }));
    // Page tops (9 Nov 2026): the tab reads "Forms to chase", its count the gaps.
    expect(screen.getByRole("radio", { name: /^Forms to chase/ })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: /^Registers/ })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /PIR chronology/ })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Open the Access log" })).not.toBeInTheDocument();
  });
});
