// Ward answer on a phone (Josh, 31 Oct 2026: nothing pre-selected in any choice). The Accept in
// principle sheet's Pull time limit starts with neither choice pressed, and the sheet's Accept waits
// for one and says why. Synthetic seed data only.
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { useEffect, type ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/components/wf", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/components/wf")>()),
  useIsPhone: () => true,
}));

vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/navigation")>()),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
}));

import { WardAnswerView } from "@/components/ward-management/ward/ward-answer-view";
import { WardFlowOverride, WardFlowProvider, useWardFlow } from "@/components/ward-management/ward-flow-provider";
import type { WardFlowEvent } from "@/components/ward-management/ward-flow-events";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

afterEach(() => cleanup());

function Harness({ dispatch, children }: { dispatch: (event: WardFlowEvent) => void; children: ReactNode }) {
  const state = useWardFlow();
  return <WardFlowOverride value={{ ...state, dispatch }}>{children}</WardFlowOverride>;
}

describe("ward answer phone sheet: the pull time limit starts on the standard limit", () => {
  // Item 26 (30 Nov 2026 rulings): the 4-hour standard pull time limit starts chosen, amending the
  // 31 Oct "nothing starts chosen" rule for this choice; extra travel is still one tap away.
  it("starts on the standard limit, accepts with it, and sends extra travel only when chosen", () => {
    const dispatch = vi.fn<(event: WardFlowEvent) => void>();
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <Harness dispatch={dispatch}>
          <WardAnswerView unitId="gry-adult-secure" />
        </Harness>
      </WardFlowProvider>,
    );
    const id = screen.getByTestId(/^ward-incoming-/).dataset.testid!.replace("ward-incoming-", "");
    fireEvent.click(screen.getByTestId(`ward-accept-${id}`));
    const sheet = screen.getByTestId(`ward-accept-sheet-${id}`);
    const hold = within(sheet).getByRole("group", { name: "Pull time limit" });
    const choices = within(hold).getAllByRole("button");
    expect(choices).toHaveLength(2);
    expect(within(hold).getByRole("button", { name: /standard$/ })).toHaveAttribute("aria-pressed", "true");
    expect(within(hold).getByRole("button", { name: /extra travel$/ })).toHaveAttribute("aria-pressed", "false");
    expect(within(sheet).getByRole("button", { name: "Accept in principle" })).not.toHaveAttribute("aria-disabled");

    fireEvent.click(within(hold).getByRole("button", { name: /extra travel$/ }));
    expect(within(hold).getByRole("button", { name: /extra travel$/ })).toHaveAttribute("aria-pressed", "true");
    const ready = within(sheet).getByRole("button", { name: "Accept in principle" });
    expect(ready).not.toHaveAttribute("aria-disabled");
    fireEvent.click(ready);
    const accepts = dispatch.mock.calls.map(([event]) => event).filter((event) => event.type === "ACCEPT_IN_PRINCIPLE");
    expect(accepts).toHaveLength(1);
    expect(accepts[0]).toMatchObject({ movementId: id, extendedHold: true });
  });

  it("names the person being accepted in the sheet, as the desktop dialog does (audit D2)", () => {
    const seen: { current?: ReturnType<typeof useWardFlow> } = {};
    function Capture({ children }: { children: ReactNode }) {
      const state = useWardFlow();
      useEffect(() => {
        seen.current = state;
      });
      return <>{children}</>;
    }
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <Capture>
          <WardAnswerView unitId="gry-adult-secure" />
        </Capture>
      </WardFlowProvider>,
    );
    const id = screen.getByTestId(/^ward-incoming-/).dataset.testid!.replace("ward-incoming-", "");
    const movement = seen.current!.movements.find((candidate) => candidate.id === id)!;
    const name = seen.current!.resolvePatientIdentity(movement).formalName;
    fireEvent.click(screen.getByTestId(`ward-accept-${id}`));
    const sheet = screen.getByTestId(`ward-accept-sheet-${id}`);
    expect(sheet.textContent).not.toContain("This patient");
    const fact = within(sheet).getByText("Patient").nextElementSibling;
    expect(fact?.textContent).toBe(name);
    expect(screen.getByRole("dialog", { name: "Accept in principle" })).toHaveAccessibleDescription(
      expect.stringContaining(name),
    );
  });
});
