import "@testing-library/jest-dom/vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

const route = vi.hoisted(() => ({ path: "/bedchart/ed/rgh-ed" }));

vi.mock("next/link", () => ({
  default: ({ children, href, ...rest }: { children: ReactNode; href: string }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));
vi.mock("next/navigation", () => ({
  usePathname: () => route.path,
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn(), prefetch: vi.fn() }),
}));

import { PatientNowScreen } from "@/components/ward-management/patients/patient-now-screen";
import { WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

/*
 * H-31 (Josh, 6 Dec 2026, D-392): the sending ED records "Sighted" with one tap on the patient's
 * Transport sheet, the same event the transport officer records. Synthetic seed (WF-006, WF-025).
 */

afterEach(cleanup);

function openSheet(movementId: string) {
  render(
    <WardFlowProvider initialNow={NOW_ANCHOR}>
      <PatientNowScreen movementId={movementId} />
    </WardFlowProvider>,
  );
  fireEvent.click(screen.getByTestId("ward-patient-transport-row"));
}

describe("H-31: Sighted on the patient's Transport sheet", () => {
  it("the sending ED taps Sighted and the order reads Sighted by ED", async () => {
    route.path = "/bedchart/ed/rgh-ed";
    openSheet("WF-025");
    expect(screen.getByTestId("ward-patient-transport-order-state")).toHaveTextContent(/not yet sighted/);
    const button = await screen.findByTestId("ward-patient-record-sighted");
    await act(async () => {
      fireEvent.click(button);
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(screen.getByTestId("ward-patient-transport-order-state")).toHaveTextContent(
      /^Sighted by ED at \d{1,2}:\d{2} (am|pm)/,
    );
    expect(screen.queryByTestId("ward-patient-record-sighted")).toBeNull();
    const state = screen.getByTestId("ward-patient-transport-order-state");
    expect(state).toHaveAttribute("role", "status");
    expect(state).toHaveFocus();
  });

  it("the button is named by its visible word and the pending time stays together", async () => {
    route.path = "/bedchart/ed/rgh-ed";
    openSheet("WF-025");
    const button = await screen.findByTestId("ward-patient-record-sighted");
    expect(button).not.toHaveAttribute("aria-label");
    expect(screen.getByRole("button", { name: "Sighted" })).toBe(button);
    expect(screen.getByTestId("ward-patient-transport-order-state").textContent).toMatch(/\d\u00a0(am|pm)/);
  });

  it("an already sighted order says who and when, with no Sighted button", () => {
    route.path = "/bedchart/ed/rgh-ed";
    openSheet("WF-006");
    expect(screen.getByTestId("ward-patient-transport-order-state")).toHaveTextContent(
      "Sighted by K. Marsh at 10:22 am",
    );
    expect(screen.queryByTestId("ward-patient-record-sighted")).toBeNull();
  });

  it("a ward that did not send the patient, and the coordinator, are not offered Sighted", () => {
    for (const path of ["/bedchart/board/rgh-adult-secure", "/bedchart/people/WF-025"]) {
      route.path = path;
      openSheet("WF-025");
      expect(screen.getByTestId("ward-patient-transport-order-state")).toBeInTheDocument();
      expect(screen.queryByTestId("ward-patient-record-sighted")).toBeNull();
      cleanup();
    }
  });
});
