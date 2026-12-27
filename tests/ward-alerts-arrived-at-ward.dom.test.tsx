import "@testing-library/jest-dom/vitest";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { useEffect } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  usePathname: () => "/bedchart/alerts",
  useRouter: () => ({ back: vi.fn(), replace: vi.fn(), push: vi.fn() }),
}));

import { ToastProvider } from "@/components/wf";
import { AlertArrivedAtWard } from "@/components/ward-management/alerts/alert-arrived-at-ward";
import type { WardFlowEvent } from "@/components/ward-management/ward-flow-events";
import { WardFlowProvider, useWardFlow } from "@/components/ward-management/ward-flow-provider";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import { HEALTH_SERVICES } from "@/components/ward-management/ward-model";
import { unitHealthService } from "@/components/ward-management/ward-service-scope";
import { resetWardAccessStoreForTests, setWardAccess } from "@/components/ward-management/shell/ward-access-store";
import { setWardFeatureFlagOnDevice } from "@/components/ward-management/shell/ward-feature-flag-store";

/**
 * P069, approved by Josh in chat, Oct 27, 2026, 10:02 PM AWST: "P069: yes, approve the Arrived at
 * ward confirm and toast exactly as shown, with 10 s Undo", and at 11:36 PM AWST: "P069: show the
 * action only for no-transport pulls, no engine change". D-187 (Josh, 13 Nov 2026) replaced the 10 s:
 * the toast says "Undo within 5 min", so Undo now lasts the whole window. Synthetic seed data only.
 */
const NOW = NOW_ANCHOR;

function pulledSteps(needed: boolean) {
  const seed = seedWardFlowState();
  const open = seed.movements.find(
    (candidate) =>
      candidate.referredUnitIds.length > 0 &&
      !candidate.acceptedUnitId &&
      !candidate.closure &&
      !candidate.transport &&
      (seed.units.find((unit) => unit.id === candidate.referredUnitIds[0])?.allocatable.value ?? 0) > 0,
  )!;
  const movementId = open.id;
  const unitId = open.referredUnitIds[0]!;
  const unitName = seed.units.find((unit) => unit.id === unitId)!.name;
  const steps = [
    {
      type: "ACCEPT_IN_PRINCIPLE",
      role: "ward",
      movementId,
      unitId,
      actingUnitId: unitId,
      overrideReason: "The bed information is known to be out of date",
    },
    { type: "PULL_PATIENT", role: "ward", movementId, unitId, actingUnitId: unitId },
    { type: "RECORD_TRANSPORT_NEED", role: "ed", movementId, needed },
  ].map((step, index) => ({ ...step, now: NOW + index + 1 }) as unknown as WardFlowEvent);
  const service = unitHealthService(seed.units.find((unit) => unit.id === unitId)!);
  return { movementId, unitName, steps, service };
}

function Harness({ movementId, steps }: { movementId: string; steps: WardFlowEvent[] }) {
  const { dispatch, movements } = useWardFlow();
  useEffect(() => {
    for (const step of steps) dispatch(step);
    // Once, on mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const movement = movements.find((candidate) => candidate.id === movementId)!;
  return (
    <>
      <span data-testid="stage">{movement.stage}</span>
      <span data-testid="happened-at">{movement.closure?.at}</span>
      <AlertArrivedAtWard movement={movement} displayName="Synthetic patient" />
    </>
  );
}

function renderFor(needed: boolean) {
  const { movementId, unitName, steps, service } = pulledSteps(needed);
  render(
    <WardFlowProvider initialNow={NOW + 10}>
      <ToastProvider>
        <Harness movementId={movementId} steps={steps} />
      </ToastProvider>
    </WardFlowProvider>,
  );
  return { unitName, service };
}

describe("Arrived at ward on a pulled-bed alert (P069)", () => {
  it("asks first with the approved wording, records the arrival, and offers Undo for the whole Undo window (D-187)", async () => {
    const { unitName } = renderFor(false);
    expect(screen.getByTestId("stage")).toHaveTextContent("pulled");
    fireEvent.click(screen.getByRole("button", { name: "Check in" }));
    expect(
      screen.getByText(
        `Check in at the ward? Synthetic patient at ${unitName}; check the wristband first. The pulled bed becomes occupied.`,
      ),
    ).toBeInTheDocument();
    expect(screen.getByTestId("stage")).toHaveTextContent("pulled");
    await act(async () => {
      fireEvent.click(
        within(screen.getByRole("group", { name: "Check in at the ward?" })).getByRole("button", {
          name: "Record check-in",
        }),
      );
    });
    expect(screen.getByTestId("stage")).not.toHaveTextContent("pulled");
    // D-192 (shared design parts item 4): one clock time in the words, no "min left" countdown.
    const toast = await screen.findByTestId("toast");
    expect(toast).toHaveTextContent(`Synthetic patient arrived at ${unitName} · Undo until`);
    expect(toast).toHaveTextContent(/ · Undo until \d{2}:\d{2}/u);
    expect(toast).not.toHaveTextContent("min left");
    expect(screen.getByRole("button", { name: /Undo/ })).toBeInTheDocument();
  });

  it("offers the optional It happened at box, and will not record a time it cannot read (S5)", async () => {
    renderFor(false);
    fireEvent.click(screen.getByRole("button", { name: "Check in" }));
    const box = screen.getByRole("textbox", { name: /When it happened/u });
    fireEvent.change(box, { target: { value: "soon" } });
    const record = screen.getByRole("button", { name: /Record check-in/u });
    expect(record).toHaveAttribute("aria-disabled", "true");
    fireEvent.click(record);
    expect(screen.getByTestId("stage")).toHaveTextContent("pulled");
  });

  it("records a late check-in at the typed time, not at now (S5)", async () => {
    renderFor(false);
    fireEvent.click(screen.getByRole("button", { name: "Check in" }));
    // The bed was pulled 2 minutes after the anchor; the clock reads 10 minutes after it.
    const at = NOW + 5;
    const minutes = ((at % 1440) + 1440) % 1440;
    const text = `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
    const box = screen.getByRole("textbox", { name: /When it happened/u });
    fireEvent.change(box, { target: { value: text } });
    fireEvent.blur(box);
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Record check-in" }));
    });
    expect(screen.getByTestId("stage")).not.toHaveTextContent("pulled");
    expect(screen.getByTestId("happened-at")).toHaveTextContent(String(at));
  });

  it("Not yet records nothing", () => {
    renderFor(false);
    fireEvent.click(screen.getByRole("button", { name: "Check in" }));
    fireEvent.click(screen.getByRole("button", { name: "Not yet" }));
    expect(screen.getByTestId("stage")).toHaveTextContent("pulled");
    expect(screen.queryByText(/The pulled bed becomes occupied/)).not.toBeInTheDocument();
  });

  it("is not offered when transport is needed, because the engine would refuse the arrival", () => {
    renderFor(true);
    expect(screen.getByTestId("stage")).toHaveTextContent("pulled");
    expect(screen.queryByRole("button", { name: "Check in" })).not.toBeInTheDocument();
  });

  describe("Fable S1 (item 31): only the receiving side records the arrival", () => {
    afterEach(() => {
      act(() => {
        setWardFeatureFlagOnDevice("role-access", null);
        resetWardAccessStoreForTests();
      });
    });

    it("is not offered to a coordinator whose service does not hold the receiving ward", () => {
      const { service } = renderFor(false);
      expect(screen.getByRole("button", { name: "Check in" })).toBeInTheDocument();
      const other = HEALTH_SERVICES.find((candidate) => candidate !== service)!;
      act(() => setWardFeatureFlagOnDevice("role-access", true));
      act(() => setWardAccess({ role: "coordinator", scope: { kind: "service", service: other } }));
      expect(screen.queryByRole("button", { name: "Check in" })).not.toBeInTheDocument();
      act(() => setWardAccess({ role: "coordinator", scope: { kind: "service", service: service! } }));
      expect(screen.getByRole("button", { name: "Check in" })).toBeInTheDocument();
    });
  });
});
