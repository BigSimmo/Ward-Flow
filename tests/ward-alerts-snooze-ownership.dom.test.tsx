import { fireEvent, render, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/link", () => ({
  default: ({ children, href, ...rest }: { children: ReactNode; href: string }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

import { AlertsScreen } from "@/components/ward-management/alerts/alerts-screen";
import { buildActionInbox, isOpen } from "@/components/ward-management/ward-derivations";
import { WardFlowProvider, useWardFlow } from "@/components/ward-management/ward-flow-provider";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { resolveSubjectPatient } from "@/components/ward-management/ward-patient-resolver";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import { openAlertKindGroups } from "./helpers/alerts-kind-groups";

/** Stream A, 9 Oct 2026: ownership and snooze on the Alerts screen, as the reducer records them. */
const NOW = NOW_ANCHOR;

function SnoozeFirstRow() {
  const { movements, units, dispatch } = useWardFlow();
  const row = buildActionInbox(movements.filter(isOpen), NOW, units)[0];
  return (
    <button
      type="button"
      onClick={() => {
        if (!row) return;
        dispatch({
          type: "SNOOZE_INBOX_ITEM",
          role: "coordinator",
          now: NOW,
          inboxItemId: row.id,
          until: NOW + 30,
          reason: "awaiting_call_back",
        });
      }}
    >
      Snooze first row
    </button>
  );
}

function renderScreen() {
  return render(
    <WardFlowProvider initialNow={NOW}>
      <SnoozeFirstRow />
      <AlertsScreen />
    </WardFlowProvider>,
  );
}

describe("alerts: ownership and snooze", () => {
  it("stops offering Take once the coordinator owns the row", () => {
    const { container } = renderScreen();
    openAlertKindGroups(container);
    // A row the engine addressed to someone else, so taking it changes who holds it.
    const row = [...container.querySelectorAll<HTMLElement>("li[data-alert-id]")].find((li) =>
      li.textContent?.includes("FSH ED"),
    )!;
    expect(row).toBeDefined();
    fireEvent.click(within(row).getByTestId("ward-alerts-open"));

    const panel = screen.getByRole("complementary", { name: "Selected alert" });
    fireEvent.click(within(panel).getByRole("button", { name: /^Take / }));
    expect(screen.getByText(/^You own "/)).toBeInTheDocument();

    expect(within(panel).queryByRole("button", { name: /^Take / })).toBeNull();
    // P019: the owner is offered Hand back (the Alerts redesign's name for Release) in place of the greyed "Yours".
    expect(within(panel).getByRole("button", { name: /^Hand back / })).toHaveTextContent("Hand back");
    expect(within(panel).getByText(/Owned by Bed coordinator since/)).toBeInTheDocument();
  });

  it("keeps the patient, the severity and an Open action on a snoozed row", () => {
    renderScreen();
    fireEvent.click(screen.getByRole("button", { name: "Snooze first row" }));
    const snoozed = screen.getByTestId("ward-alerts-snoozed");
    const row = within(snoozed).getAllByRole("listitem")[0]!;
    expect(row).toHaveTextContent(/Back .* · Awaiting call back · Bed coordinator/);
    expect(row.textContent).not.toMatch(/WF-\d/);
    // The same patient the live row named: family name first (F-06) and UMRN, never the journey id.
    const seed = seedWardFlowState();
    const first = buildActionInbox(seed.movements.filter(isOpen), NOW, seed.units)[0]!;
    expect(row).toHaveAttribute("data-movement-id", first.movementId);
    const expected = resolveSubjectPatient(
      seed.movements.find((movement) => movement.id === first.movementId),
      seed,
    );
    expect(within(row).getByText(expected.formalName)).toBeInTheDocument();
    expect(within(row).getByText(expected.umrn)).toBeInTheDocument();
    // The row keeps its real severity glyph, not a neutral mark. D-562 item 3 (31 Dec 2026): an Act now
    // row that is neither overdue, due now nor "No eligible bed" is drawn amber, as on the live list.
    expect(first.tone).toBe("danger");
    expect(row.querySelector('svg[data-wf-glyph="warning"]')).not.toBeNull();
    expect(within(row).getByRole("button", { name: /^Return .* now for / })).toBeInTheDocument();

    fireEvent.click(within(row).getByTestId("ward-alerts-open"));
    const panel = screen.getByRole("complementary", { name: "Selected alert" });
    expect(within(panel).getByRole("heading", { level: 2 })).toHaveTextContent(expected.formalName);
  });
});
