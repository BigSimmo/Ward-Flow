import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import "@testing-library/jest-dom/vitest";

vi.mock("next/link", () => ({
  default: ({ children, href, ...rest }: { children: ReactNode; href: string }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

import { EdScreen } from "@/components/ward-management/ed/ed-screen";
import { WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

/**
 * Package D, 3.1 (K6, Josh 13 Nov 2026): the ED wait step reads the journey. Once the step's own
 * action is recorded (a ward asked, or accepted), the ED board shows the journey's words in place of
 * the suggested next step and offers no "Who to call". (The Night view's own copy of this went with the
 * Night view, C-03, D-375; the counting is tested in `ward-fix-D-wording-and-wait-step.test.ts`.) Thresholds and wording are unchanged. Synthetic data.
 */
afterEach(() => {
  cleanup();
});

function renderEd(edId: string) {
  render(
    <WardFlowProvider initialNow={NOW_ANCHOR}>
      <EdScreen edId={edId} />
    </WardFlowProvider>,
  );
}

describe("3.1 the ED board hides the prompt and the call only behind a recorded action", () => {
  it("shows Keira's accepted journey in words, with no next step and no Who to call", () => {
    const keira = seedWardFlowState().movements.find((movement) => movement.id === "WF-003")!;
    renderEd(keira.originEdId!);
    expect(screen.getByTestId("ward-ed-wait-step-WF-003")).toBeInTheDocument();
    expect(screen.getByTestId("ward-ed-wait-journey-WF-003")).toHaveTextContent("Accepted, awaiting bed");
    expect(screen.queryByTestId("ward-ed-wait-next-step-WF-003")).toBeNull();
    expect(screen.queryByTestId("ward-escalation-who-WF-003")).toBeNull();
  });

  it("never says Waiting on a ward in an accepted person's row (re-walk 20 Nov 2026, fault 5)", () => {
    const keira = seedWardFlowState().movements.find((movement) => movement.id === "WF-003")!;
    renderEd(keira.originEdId!);
    const row = screen.getByTestId("ward-ed-patient-WF-003");
    expect(row).not.toHaveTextContent("Waiting on a ward");
    // The wait step and the row's last column both say the journey's own words.
    expect(within(row).getAllByText("Accepted, awaiting bed").length).toBeGreaterThan(0);
  });

  it("L11-4: once every ward asked declined, the row says Coordinator deciding and Refer to a ward is in the menu", () => {
    // WF-009 (synthetic, Peel ED): six wards declined, none still answering.
    renderEd("peel-ed");
    const row = screen.getByTestId("ward-ed-patient-WF-009");
    expect(row).not.toHaveTextContent("Ask wards");
    expect(screen.getByTestId("ward-ed-referral-WF-009")).toHaveTextContent("Coordinator deciding");
    expect(screen.queryByTestId("ward-ed-next-WF-009")?.textContent ?? "").not.toContain("Refer to a ward");
    fireEvent.click(screen.getByTestId("ward-ed-unfold-WF-009"));
    expect(screen.getByTestId("ward-ed-refer-ward-WF-009")).toHaveTextContent("Refer to a ward");
  });

  it("L11-5: the row sheet says when wards were asked and that all declined", () => {
    renderEd("peel-ed");
    fireEvent.click(screen.getByTestId("ward-ed-row-name-WF-009"));
    expect(screen.getByTestId("ward-ed-wards-asked-WF-009")).toHaveTextContent(/^Asked 6 wards.*; all declined$/u);
  });

  it("on every ED board, a row shows either the journey's words or the next step with its call, never both", () => {
    const eds = [...new Set(seedWardFlowState().movements.flatMap((movement) => movement.originEdId ?? []))];
    let done = 0;
    let owed = 0;
    for (const edId of eds) {
      renderEd(edId);
      for (const step of screen.queryAllByTestId(/^ward-ed-wait-step-/u)) {
        const id = step.getAttribute("data-testid")!.replace("ward-ed-wait-step-", "");
        const journey = screen.queryByTestId(`ward-ed-wait-journey-${id}`);
        const next = screen.queryByTestId(`ward-ed-wait-next-step-${id}`);
        const call = screen.queryByTestId(`ward-escalation-who-${id}`);
        expect(journey === null, `${edId} ${id}: journey words or next step, exactly one`).toBe(next !== null);
        if (journey) {
          expect(call, `${edId} ${id}: no call once the action is recorded`).toBeNull();
          done += 1;
        } else {
          owed += 1;
        }
      }
      cleanup();
    }
    // Both kinds are on the seeded boards, so neither branch passes by never being drawn.
    expect(done).toBeGreaterThan(0);
    expect(owed).toBeGreaterThan(0);
  });
});
