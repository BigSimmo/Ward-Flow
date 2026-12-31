import { fireEvent, render, screen, within } from "@testing-library/react";
import { useState, type ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";

import { WardDemoPanel } from "@/components/ward-management/tools/ward-demo-panel";
import { formatInstant } from "@/components/ward-management/ward-clock";
import {
  WardFlowOverride,
  WardFlowProvider,
  useWardFlow,
  useWardFlowClock,
} from "@/components/ward-management/ward-flow-provider";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import { LiveChip } from "@/components/wf";
import { ToastProvider } from "@/components/wf/toast-provider";

import { ResetDemoButton } from "./helpers/ward-reset-demo-button";

vi.mock("next/navigation", () => ({
  usePathname: () => "/bedchart/capacity",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn(), prefetch: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

function ScenarioProbe() {
  return <output data-testid="scenario">{useWardFlow().scenario}</output>;
}

function ClockProbe() {
  return <output data-testid="clock">{formatInstant(useWardFlowClock())}</output>;
}

function renderPanel(wrap: (panel: ReactNode) => ReactNode = (panel) => panel) {
  return render(
    <WardFlowProvider initialNow={NOW_ANCHOR}>
      <ClockProbe />
      <ToastProvider>
        {wrap(
          <>
            <WardDemoPanel />
            <ResetDemoButton />
          </>,
        )}
      </ToastProvider>
    </WardFlowProvider>,
  );
}

const panel = () => screen.getByTestId("ward-tools-demo-panel");
const status = () => within(panel()).getByRole("status");

describe("Reset demo (DA-10, D-693) and the Tools scenario cards", () => {
  it("asks first, and changes nothing when cancelled", () => {
    renderPanel();
    fireEvent.click(within(panel()).getByRole("button", { name: "+1 hour" }));
    const moved = screen.getByTestId("clock").textContent;

    fireEvent.click(screen.getByTestId("reset-demo"));
    const dialog = screen.getByRole("dialog", { name: "Reset the demo?" });
    // On this device the reset reaches this browser only, and the confirm says so.
    expect(dialog).toHaveTextContent("This puts Standard day back to its start");
    expect(dialog).toHaveTextContent("replaces the demo data in this browser only. Other devices are not changed");
    expect(dialog).not.toHaveTextContent("everyone");
    expect(dialog).toHaveTextContent("There is no undo");
    // F-34: the confirm says what Reset does to the clock today; it does not rewind to the start time.
    expect(dialog).toHaveTextContent("The demo clock keeps running: this does not set it back to its start time.");
    // Nothing happens until the confirm.
    expect(screen.getByTestId("clock").textContent).toBe(moved);

    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getByTestId("clock").textContent).toBe(moved);
    expect(status()).toHaveTextContent("");
  });

  it("resets after the confirm and only then says it was reset", () => {
    renderPanel();
    const start = screen.getByTestId("clock").textContent;
    fireEvent.click(within(panel()).getByRole("button", { name: "+1 hour" }));
    expect(screen.getByTestId("clock").textContent).not.toBe(start);

    fireEvent.click(screen.getByTestId("reset-demo"));
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Reset demo" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getByTestId("clock").textContent).toBe(start);
    expect(screen.getByText(/^Standard day reset to its start in this browser only\./)).toBeInTheDocument();
  });

  it("resets the scenario that is loaded, not the standard night", () => {
    renderPanel((child) => (
      <>
        <ScenarioProbe />
        {child}
      </>
    ));
    fireEvent.click(within(panel()).getByRole("button", { name: /Scarce beds/ }));
    fireEvent.click(
      within(screen.getByRole("dialog", { name: "Load Scarce beds?" })).getByRole("button", {
        name: "Load Scarce beds",
      }),
    );
    expect(screen.getByTestId("scenario")).toHaveTextContent("scarce");

    fireEvent.click(within(panel()).getByRole("button", { name: "+1 hour" }));
    fireEvent.click(screen.getByTestId("reset-demo"));
    const dialog = screen.getByRole("dialog", { name: "Reset the demo?" });
    expect(dialog).toHaveTextContent("This puts Scarce beds back to its start");
    fireEvent.click(within(dialog).getByRole("button", { name: "Reset demo" }));
    expect(screen.getByTestId("scenario")).toHaveTextContent("scarce");
    expect(screen.getByText(/^Scarce beds reset to its start/)).toBeInTheDocument();
  });

  it("asks before a scenario card replaces the demo data, and changes nothing when cancelled", () => {
    renderPanel((child) => (
      <>
        <ScenarioProbe />
        {child}
      </>
    ));
    fireEvent.click(within(panel()).getByRole("button", { name: /Scarce beds/ }));
    const dialog = screen.getByRole("dialog", { name: "Load Scarce beds?" });
    expect(dialog).toHaveTextContent("This replaces the demo data in this browser only");
    expect(screen.getByTestId("scenario")).toHaveTextContent("standard");
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getByTestId("scenario")).toHaveTextContent("standard");
    expect(status()).toHaveTextContent("");
  });

  it("says it reaches everyone in the workspace when the demo is shared", () => {
    function Shared({ children }: { children: ReactNode }) {
      const value = useWardFlow();
      return (
        <WardFlowOverride
          value={{ ...value, shared: { status: "ready", error: null, ...value.shared, enabled: true } }}
        >
          {children}
        </WardFlowOverride>
      );
    }
    renderPanel((child) => <Shared>{child}</Shared>);
    fireEvent.click(screen.getByTestId("reset-demo"));
    const dialog = screen.getByRole("dialog", { name: "Reset the demo?" });
    expect(dialog).toHaveTextContent("replaces the demo data for everyone in this workspace");
    expect(dialog).not.toHaveTextContent("this browser only");
  });

  it("says nothing changed when the reset is refused", () => {
    function Refusing({ children }: { children: ReactNode }) {
      const value = useWardFlow();
      return (
        <WardFlowOverride
          value={{ ...value, dispatch: () => ({ commandId: "c-1", status: "refused", message: "No" }) }}
        >
          {children}
        </WardFlowOverride>
      );
    }
    renderPanel((child) => <Refusing>{child}</Refusing>);
    fireEvent.click(screen.getByTestId("reset-demo"));
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Reset demo" }));
    expect(screen.getByText("The demo was not reset")).toBeInTheDocument();
    expect(screen.getByText("Nothing changed.")).toBeInTheDocument();
    expect(screen.queryByText(/reset to its start/)).toBeNull();
  });
  it("says the reset is not confirmed when a shared save fails, rather than promising nothing changed", () => {
    function Failing({ children }: { children: ReactNode }) {
      const value = useWardFlow();
      return (
        <WardFlowOverride value={{ ...value, dispatch: () => ({ commandId: "c-2", status: "failed" }) }}>
          {children}
        </WardFlowOverride>
      );
    }
    renderPanel((child) => <Failing>{child}</Failing>);
    fireEvent.click(screen.getByTestId("reset-demo"));
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Reset demo" }));
    expect(screen.getByText(/^The reset was not confirmed\./)).toBeInTheDocument();
    expect(screen.queryByText("Nothing changed.")).toBeNull();
  });
});

// pop-demo (Josh, 31 Oct 2026): layout and wording only. Scenario and See it as are grids, Practise
// a placement is a closed row, and Save to file and Load from file share one footer. Shared design
// parts item 8 (13 Nov 2026): the clock row comes first, before Scenario; D-693 moved Reset demo
// to the account menu.
describe("Demo menu layout (pop-demo)", () => {
  it("heads the grids, folds practice away, puts the clock first and keeps the files in the footer", () => {
    renderPanel();
    expect(within(panel()).getByRole("heading", { name: "Scenario" })).toBeTruthy();
    expect(within(panel()).getByRole("region", { name: "See it as" })).toBeTruthy();
    const current = within(screen.getByRole("group", { name: "Demo scenario" }))
      .getAllByRole("button")
      .find((button) => button.getAttribute("aria-current") === "true")!;
    expect(current.textContent).toContain("Current");
    const practice = within(panel()).getByText("Practise a placement", { selector: "summary" });
    expect(practice.closest("details")?.open).toBe(false);
    const first = within(panel()).getByRole("region", { name: "Demo clock" });
    expect(within(panel()).queryByRole("button", { name: "Reset demo" })).toBeNull();
    expect(within(first).getByRole("button", { name: "+15 min" })).toBeTruthy();
    const scenarioHeading = within(panel()).getByRole("heading", { name: "Scenario" });
    expect(first.compareDocumentPosition(scenarioHeading) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const seeItAs = within(panel()).getByRole("region", { name: "See it as" });
    expect(scenarioHeading.compareDocumentPosition(seeItAs) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const footer = panel().querySelector("footer")!;
    expect(within(footer).getByRole("button", { name: "Save to file" })).toBeTruthy();
    expect(within(footer).getByRole("button", { name: "Load from file" })).toBeTruthy();
    expect(footer.textContent).toContain(
      "Scenario files hold synthetic demo data only. Never type real patient details.",
    );
    expect(panel().textContent).toContain("Demo tools. They change the synthetic data only, never a clinical record.");
  });
});

// Shared design parts item 8: Pause in the clock row runs the page's own pause, the one a tap on the
// Live chip runs. D-229: on this device's demo it also holds Board time, so it shows on every page
// (`tests/ward-demo-pause-board-time.dom.test.tsx`).
describe("Demo clock Pause", () => {
  it("shows on this device's demo even where no Live chip can pause", () => {
    renderPanel();
    expect(within(panel()).getByTestId("ward-tools-demo-pause")).toHaveTextContent("Pause");
  });

  it("pauses and resumes the page through its Live chip's action", () => {
    function PausablePage() {
      const [paused, setPaused] = useState(false);
      return <LiveChip state={paused ? "paused" : "live"} onTogglePause={() => setPaused((value) => !value)} />;
    }
    renderPanel((panel) => (
      <>
        <PausablePage />
        {panel}
      </>
    ));
    const pause = within(panel()).getByTestId("ward-tools-demo-pause");
    expect(pause).toHaveTextContent("Pause");
    fireEvent.click(pause);
    expect(within(panel()).getByTestId("ward-tools-demo-pause")).toHaveTextContent("Resume");
    // R-STRUCT-46: one short line says what Pause holds and what to do next.
    expect(within(panel()).getByTestId("ward-tools-demo-paused")).toHaveTextContent(
      "Paused: times hold until you press Resume.",
    );
    expect(screen.getByRole("button", { name: /pause demo updates/u })).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(within(panel()).getByTestId("ward-tools-demo-pause"));
    expect(within(panel()).getByTestId("ward-tools-demo-pause")).toHaveTextContent("Pause");
    expect(within(panel()).queryByTestId("ward-tools-demo-paused")).toBeNull();
  });

  it("K8: runs the provider's full clear-down once the reset is accepted on this device's own demo", () => {
    const clear = vi.fn();
    function Spy({ children }: { children: ReactNode }) {
      const value = useWardFlow();
      return <WardFlowOverride value={{ ...value, clearDemoDeviceState: clear }}>{children}</WardFlowOverride>;
    }
    renderPanel((child) => <Spy>{child}</Spy>);
    fireEvent.click(screen.getByTestId("reset-demo"));
    expect(clear).not.toHaveBeenCalled();
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Reset demo" }));
    expect(clear).toHaveBeenCalledTimes(1);
  });

  it("K8: leaves the clear-down to the server on the shared workspace", () => {
    const clear = vi.fn();
    function Shared({ children }: { children: ReactNode }) {
      const value = useWardFlow();
      return (
        <WardFlowOverride
          value={{
            ...value,
            clearDemoDeviceState: clear,
            shared: { status: "ready", error: null, ...value.shared, enabled: true },
          }}
        >
          {children}
        </WardFlowOverride>
      );
    }
    renderPanel((child) => <Shared>{child}</Shared>);
    fireEvent.click(screen.getByTestId("reset-demo"));
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Reset demo" }));
    expect(clear).not.toHaveBeenCalled();
  });
});
