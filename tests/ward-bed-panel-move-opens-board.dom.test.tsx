// Audit 37: "Move to another bed" in the bed panel must leave the bed board open, with the person
// picked up, after the panel has closed and any history step has settled.
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/link", () => ({
  default: ({ children, href, ...rest }: { children: ReactNode; href: string }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

import { ToastProvider } from "@/components/wf/toast-provider";
import { WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import { WardScreen } from "@/components/ward-management/ward/ward-screen";

import { getBedStep } from "./helpers/ward-bed-steps";

const UNIT = "scgh-adult-open";

afterEach(() => {
  cleanup();
  window.history.replaceState(null, "", "/");
});

const settle = () => act(() => new Promise<void>((resolve) => setTimeout(resolve, 100)));

describe("the bed panel's Move to another bed", () => {
  it("ends on the bed board, still there once the panel has closed", async () => {
    window.history.replaceState(null, "", `/bedchart/ward/${UNIT}`);
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <ToastProvider>
          <WardScreen unitId={UNIT} />
        </ToastProvider>
      </WardFlowProvider>,
    );
    // Open the panel the way Ward home does: from an occupied bed, which adds a history entry.
    fireEvent.click(screen.getByTestId("ward-open-bed-board"));
    const occupied = Array.from(document.querySelectorAll<HTMLElement>("[data-testid^='ward-board-bed-']")).find(
      (cell) => !/ready|closed|pulled/i.test(cell.getAttribute("aria-label") ?? ""),
    )!;
    const bed = occupied.dataset.testid!.replace("ward-board-bed-", "");
    act(() => window.history.replaceState(null, "", `/bedchart/ward/${UNIT}`));
    await settle();
    expect(window.location.search).toBe("");
    fireEvent.click(screen.getByTestId(`ward-bed-card-${bed}`));
    await settle();
    expect(window.location.search).toContain(`bed=${bed}`);

    fireEvent.click(getBedStep("Move to another bed"));
    await settle();

    expect(window.location.search).toBe("?tab=board");
    expect(screen.getByTestId("ward-bed-board-plan")).toBeInTheDocument();
    expect(document.body.textContent).toContain("Picked up");
  });
});
