import "@testing-library/jest-dom/vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";

import * as accessStore from "@/components/ward-management/shell/ward-access-store";
import { WardClosurePanel } from "@/components/ward-management/capacity/ward-closure-panel";
import type { WardRecordActor } from "@/components/ward-management/ward-discharge-records";
import { WardFlowProvider, useWardFlow } from "@/components/ward-management/ward-flow-provider";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import { ToastProvider } from "@/components/wf";

/** Smart features idea 7 on screen: close a ward with a listed reason, then reopen it. */
vi.mock("next/link", () => ({
  default: ({ children, href, ...rest }: { children: ReactNode; href: string }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

vi.mock("@/components/ward-management/shell/ward-access-store", async (importOriginal) => ({
  ...(await importOriginal<typeof accessStore>()),
}));

const UNIT = seedWardFlowState().units[0]!;
const UNIT_ID = UNIT.id;

function Panel({ actor }: { actor: WardRecordActor }) {
  const { units, now } = useWardFlow();
  const unit = units.find((candidate) => candidate.id === UNIT_ID)!;
  return <WardClosurePanel unit={unit} now={now} actor={actor} />;
}

function renderPanel(actor: WardRecordActor) {
  return render(
    <WardFlowProvider initialNow={NOW_ANCHOR}>
      <Panel actor={actor} />
    </WardFlowProvider>,
  );
}

describe("ward closure panel", () => {
  it("needs a reason, closes the ward, shows why, and reopens on a tap", () => {
    renderPanel({ role: "coordinator" });
    const closeButton = screen.getByTestId("ward-closure-close");
    expect(closeButton).toHaveAttribute("aria-disabled", "true");
    fireEvent.click(closeButton);
    expect(screen.getByRole("heading", { name: `Close ${UNIT.name} to admissions` })).toBeInTheDocument();

    fireEvent.click(within(screen.getByTestId("ward-closure-reason")).getByRole("button", { name: "Staffing" }));
    fireEvent.click(
      within(screen.getByTestId("ward-closure-reopen-after")).getByRole("button", { name: "In 8 hours" }),
    );
    fireEvent.click(screen.getByTestId("ward-closure-close"));
    // DR-07: the close asks once before it is recorded.
    expect(screen.getByRole("dialog", { name: `Close ${UNIT.name} to admissions?` })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: `Close ${UNIT.name}` }));

    expect(screen.getByRole("heading", { name: `${UNIT.name} closed to admissions` })).toBeInTheDocument();
    expect(screen.getByText(/^Staffing · since/)).toBeInTheDocument();
    expect(screen.getByText(/^Expected to reopen/)).toBeInTheDocument();
    // Audit 1: the closed panel shows no internal journey numbers.
    expect(screen.getByTestId("ward-closure-panel").textContent ?? "").not.toMatch(/\b(WF|RF|PT|AD|WR)-\d/);

    fireEvent.click(screen.getByTestId("ward-closure-reopen"));
    fireEvent.click(screen.getByRole("button", { name: `Reopen ${UNIT.name}` }));
    expect(screen.getByRole("heading", { name: `Close ${UNIT.name} to admissions` })).toBeInTheDocument();
  });

  it("names the reason in the confirm and says the outcome on a toast (NB-01)", async () => {
    render(
      <ToastProvider>
        <WardFlowProvider initialNow={NOW_ANCHOR}>
          <Panel actor={{ role: "coordinator" }} />
        </WardFlowProvider>
      </ToastProvider>,
    );
    fireEvent.click(within(screen.getByTestId("ward-closure-reason")).getByRole("button", { name: "Staffing" }));
    fireEvent.click(screen.getByTestId("ward-closure-close"));
    expect(screen.getByRole("dialog", { name: `Close ${UNIT.name} to admissions?` })).toHaveTextContent(
      "Reason: Staffing.",
    );
    fireEvent.click(screen.getByRole("button", { name: `Close ${UNIT.name}` }));
    expect(await screen.findByText(`${UNIT.name} closed to admissions: Staffing`)).toBeInTheDocument();

    fireEvent.click(screen.getByTestId("ward-closure-reopen"));
    fireEvent.click(screen.getByRole("button", { name: `Reopen ${UNIT.name}` }));
    expect(await screen.findByText(`${UNIT.name} reopened to admissions`)).toBeInTheDocument();
  });

  it("asks before closing, and Cancel leaves the ward open (DR-07)", () => {
    renderPanel({ role: "coordinator" });
    fireEvent.click(within(screen.getByTestId("ward-closure-reason")).getByRole("button", { name: "Staffing" }));
    fireEvent.click(screen.getByTestId("ward-closure-close"));
    expect(screen.getByRole("dialog", { name: `Close ${UNIT.name} to admissions?` })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Keep as is" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: `Close ${UNIT.name} to admissions` })).toBeInTheDocument();
  });

  it("lets a ward close only itself", () => {
    renderPanel({ role: "ward", actingUnitId: "some-other-ward" });
    fireEvent.click(within(screen.getByTestId("ward-closure-reason")).getByRole("button", { name: "Staffing" }));
    const closeButton = screen.getByTestId("ward-closure-close");
    expect(closeButton).toHaveAttribute("aria-disabled", "true");
    fireEvent.click(closeButton);
    expect(screen.getByRole("heading", { name: `Close ${UNIT.name} to admissions` })).toBeInTheDocument();
  });

  // FE-08 / R2-28-01: D-80 item 3 gives this desk the action, at its own site and under its own role.
  it("lets a site bed manager close and reopen a ward at its own site only", () => {
    const asSite = (siteCode: string) =>
      vi.spyOn(accessStore, "useEffectiveWardAccess").mockReturnValue({
        role: "bed_manager",
        scope: { kind: "site", siteCode },
      } as ReturnType<typeof accessStore.useEffectiveWardAccess>);
    try {
      asSite("another-site");
      const elsewhere = renderPanel({ role: "bed_manager" });
      fireEvent.click(within(screen.getByTestId("ward-closure-reason")).getByRole("button", { name: "Staffing" }));
      expect(screen.getByTestId("ward-closure-close")).toHaveAttribute("aria-disabled", "true");
      elsewhere.unmount();
      sessionStorage.clear();

      asSite(UNIT.siteCode);
      renderPanel({ role: "bed_manager" });
      fireEvent.click(within(screen.getByTestId("ward-closure-reason")).getByRole("button", { name: "Staffing" }));
      fireEvent.click(screen.getByTestId("ward-closure-close"));
      fireEvent.click(screen.getByRole("button", { name: `Close ${UNIT.name}` }));
      expect(screen.getByText(/by Site bed manager$/)).toBeInTheDocument();
      fireEvent.click(screen.getByTestId("ward-closure-reopen"));
      fireEvent.click(screen.getByRole("button", { name: `Reopen ${UNIT.name}` }));
      expect(screen.getByRole("heading", { name: `Close ${UNIT.name} to admissions` })).toBeInTheDocument();
    } finally {
      vi.restoreAllMocks();
    }
  });
});
