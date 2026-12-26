import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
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

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => "/bedchart/handover",
  useSearchParams: () => new URLSearchParams(),
}));

import { ToastProvider } from "@/components/wf/toast-provider";
import { EdScreen } from "@/components/ward-management/ed/ed-screen";
import { HandoverPage } from "@/components/ward-management/handover/handover-page";
import { OfficerScreen } from "@/components/ward-management/officer/officer-screen";
import { WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

/**
 * v10 pass 3 (10 Oct 2026): a page step is recorded at once and its toast offers Undo, which
 * takes it back through the engine's own undo event (handover sign-off, transport stage).
 */
afterEach(cleanup);

describe("Handover sign-off with Undo", () => {
  it("records the sign-off and Undo takes it back", () => {
    render(
      <ToastProvider>
        <WardFlowProvider initialNow={NOW_ANCHOR}>
          <HandoverPage />
        </WardFlowProvider>
      </ToastProvider>,
    );
    // 3 Nov 2026: Sign off lives in the hero on every tab; it opens the checklist drawer.
    fireEvent.click(screen.getByTestId("ward-handover-hero-sign-off"));
    // Audit four item 37: Sign off is a small kit dialog; its filled foot button records the sign-off.
    const dialog = screen.getByTestId("ward-handover-sign-off-dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: /^Sign off as / }));
    expect(screen.getByTestId("ward-handover-hero-sign-off")).toHaveTextContent("Signed 10:42");

    fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    expect(screen.getByTestId("ward-handover-hero-sign-off")).not.toHaveTextContent("Signed 10:42");
    expect(screen.getByText("Undone: Handover signed off")).toBeInTheDocument();
  });
});

describe("Transport stage step with Undo", () => {
  it("records en route on WF-005 and the toast's Undo puts it back at Accepted", async () => {
    render(
      <ToastProvider>
        <WardFlowProvider initialNow={NOW_ANCHOR}>
          <OfficerScreen />
        </WardFlowProvider>
      </ToastProvider>,
    );
    const select = screen.queryByTestId("ward-officer-select-WF-005");
    if (select) fireEvent.click(select);
    fireEvent.click(screen.getByTestId("ward-officer-enroute-WF-005"));
    // Item 5 (30 Nov 2026 rulings): Collected waits for the identity tick, then is next.
    expect(screen.getByTestId("ward-officer-stepper-WF-005")).toHaveAttribute(
      "aria-label",
      "Transport stage: On the way to collect, blocked before collected",
    );
    fireEvent.click(screen.getByTestId("ward-officer-identity-check-WF-005"));
    expect(screen.getByTestId("ward-officer-stepper-WF-005")).toHaveAttribute(
      "aria-label",
      "Transport stage: On the way to collect, next collected",
    );

    const undo = await screen.findByRole("button", { name: "Undo" });
    await act(async () => fireEvent.click(undo));
    expect(screen.getByTestId("ward-officer-stepper-WF-005")).toHaveAttribute(
      "aria-label",
      "Transport stage: Accepted, next on the way to collect",
    );
    expect(screen.getByText("Undone: Back as it was")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Undo" })).not.toBeInTheDocument();
  });
});

describe("ED Form 1A receipt with Undo (Audit 1 CS-07)", () => {
  it("marks Form 1A received on WF-001 and the toast's Undo takes it back", () => {
    render(
      <ToastProvider>
        <WardFlowProvider initialNow={NOW_ANCHOR}>
          <EdScreen edId="arm-ed" />
        </WardFlowProvider>
      </ToastProvider>,
    );
    fireEvent.click(screen.getByTestId("ed-mark-form-received-WF-001"));
    // REG-5: the time received is asked first, filled with now.
    fireEvent.click(screen.getByTestId("ed-form-received-save-WF-001"));
    expect(screen.queryByTestId("ed-mark-form-received-WF-001")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    expect(screen.getByTestId("ed-mark-form-received-WF-001")).toBeInTheDocument();
  });
});
