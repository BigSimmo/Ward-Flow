import "@testing-library/jest-dom/vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

const harness = vi.hoisted(() => ({ refuse: false }));
vi.mock("@/components/ward-management/ward-flow-reducer", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/components/ward-management/ward-flow-reducer")>();
  return {
    ...actual,
    wardFlowReducer: (
      state: Parameters<typeof actual.wardFlowReducer>[0],
      event: Parameters<typeof actual.wardFlowReducer>[1],
    ) =>
      actual.wardFlowReducer(
        state,
        harness.refuse && event.type === "DISPATCH_BROADCAST_ALERT" ? { ...event, durationMinutes: 0 } : event,
      ),
  };
});

import { AlertsScreen } from "@/components/ward-management/alerts/alerts-screen";
import { useWardFlow, WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import { authoriseBroadcast } from "./helpers/broadcast-authorise";

afterEach(() => {
  harness.refuse = false;
});

function ResetControl() {
  const { resetDemoState } = useWardFlow();
  return <button onClick={resetDemoState}>Reset synthetic scenario</button>;
}

function prepareBroadcast() {
  render(
    <WardFlowProvider initialNow={NOW_ANCHOR}>
      <AlertsScreen />
      <ResetControl />
    </WardFlowProvider>,
  );
  fireEvent.click(screen.getByRole("button", { name: "Broadcast alert" }));
  fireEvent.click(screen.getByRole("radio", { name: /Tell desks something/ }));
  fireEvent.click(screen.getByRole("radio", { name: "By group" }));
  fireEvent.click(screen.getByRole("button", { name: /Regional \(WACHS\)/ }));
  authoriseBroadcast(/I'm authorised to send this to/i);
}

it("announces accepted dispatch for the selected scope and restores keyboard focus", () => {
  prepareBroadcast();
  fireEvent.click(screen.getByTestId("ward-alerts-broadcast-confirm"));
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  expect(screen.getByRole("status", { name: "Broadcast feedback" })).toHaveTextContent(
    "shown in this prototype for Regional (WACHS) only; no external notifications are sent.",
  );
  expect(screen.getByRole("status", { name: "Broadcast feedback" })).not.toHaveTextContent(
    "shown in this prototype only",
  );
  expect(screen.getByRole("button", { name: "Broadcast alert" })).toHaveFocus();
  fireEvent.click(screen.getByRole("button", { name: "Dismiss notice" }));
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Broadcast alert" }));
  expect(screen.getByTestId("ward-alerts-broadcast-confirm")).toHaveAttribute("aria-disabled", "true");
});

it("does not reopen an accepted directive or retain its confirmation after a scenario reset", () => {
  prepareBroadcast();
  fireEvent.click(screen.getByTestId("ward-alerts-broadcast-confirm"));
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Reset synthetic scenario" }));
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  expect(screen.queryByRole("status", { name: "Broadcast feedback" })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Broadcast alert" }));
  expect(screen.getByTestId("ward-alerts-broadcast-confirm")).toHaveAttribute("aria-disabled", "true");
  expect(screen.getByLabelText(/I'm authorised to send this to/i)).not.toBeChecked();
});

it("keeps the draft and modal open after the engine refuses a dispatch, then allows retry", () => {
  prepareBroadcast();
  const title = screen.getByLabelText(/^Title$/i) as HTMLInputElement;
  const message = screen.getByLabelText(/^Message$/i) as HTMLTextAreaElement;
  const before = { title: title.value, message: message.value };
  harness.refuse = true;
  fireEvent.click(screen.getByTestId("ward-alerts-broadcast-confirm"));
  expect(screen.getByRole("dialog")).toBeInTheDocument();
  expect(screen.getByRole("alert", { name: "Broadcast feedback" })).toHaveTextContent(
    "Broadcast was not accepted. Your draft has been kept.",
  );
  expect(title.value).toBe(before.title);
  expect(message.value).toBe(before.message);
  expect(screen.getByRole("button", { name: /Regional \(WACHS\)/ })).toHaveAttribute("aria-pressed", "true");
  expect(screen.queryByText(/no external notifications are sent/i)).not.toBeInTheDocument();
  harness.refuse = false;
  fireEvent.click(screen.getByTestId("ward-alerts-broadcast-confirm"));
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  expect(screen.getByRole("status", { name: "Broadcast feedback" })).toHaveTextContent(
    "shown in this prototype for Regional (WACHS) only; no external notifications are sent.",
  );
});
