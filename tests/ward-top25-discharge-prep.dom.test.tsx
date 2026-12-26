import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { useEffect, type ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/link", () => ({
  default: ({ children, href, ...rest }: { children: ReactNode; href: string }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

import { daysInBed } from "@/components/ward-management/ward-admissions";
import { CLINICAL_VALUES } from "@/components/ward-management/ward-clinical-values";
import { deriveAfternoonDischarges } from "@/components/ward-management/ward-derivations";
import { useWardFlow, WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { seedWardFlowStateAt } from "@/components/ward-management/ward-flow-reducer";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import { WardScreen } from "@/components/ward-management/ward/ward-screen";
import { getBedStep } from "./helpers/ward-bed-steps";
import { chooseChip } from "./helpers/ward-choice-chips";

/** Top 25 item 5: a stay due out within the discharge prep window asks for its barrier. */
let flow: ReturnType<typeof useWardFlow> | undefined;
function Grab() {
  const value = useWardFlow();
  useEffect(() => {
    flow = value;
  });
  return null;
}

afterEach(() => {
  cleanup();
  window.history.replaceState(null, "", "/");
  flow = undefined;
});

describe("discharge prep window", () => {
  it("lists occupied stays due out from now to the clinical window, and no further", () => {
    const state = seedWardFlowStateAt(0);
    const stay = state.admissions.find((admission) => admission.state === "occupied")!;
    const window = CLINICAL_VALUES.dischargePrepWindow.value;
    const at = (expectedDischargeAt: number) => [{ ...stay, expectedDischargeAt }];
    expect(deriveAfternoonDischarges(at(NOW_ANCHOR + window), NOW_ANCHOR)).toHaveLength(1);
    expect(deriveAfternoonDischarges(at(NOW_ANCHOR + window + 1), NOW_ANCHOR)).toHaveLength(0);
    expect(deriveAfternoonDischarges(at(NOW_ANCHOR - 1), NOW_ANCHOR)).toHaveLength(0);
  });
});

function setUp() {
  render(
    <WardFlowProvider initialNow={NOW_ANCHOR}>
      <Grab />
      <WardScreen unitId={seedWardFlowStateAt(0).units[0].id} />
    </WardFlowProvider>,
  );
  const unitId = seedWardFlowStateAt(0).units[0].id;
  const now = NOW_ANCHOR;
  const stay = flow!.admissions.find(
    (admission) =>
      admission.unitId === unitId &&
      admission.state === "occupied" &&
      (daysInBed(admission, now) ?? 0) >= CLINICAL_VALUES.longStayPrompt.value &&
      !flow!.leaveBeds.some((bed) => bed.admissionId === admission.id),
  )!;
  expect(stay).toBeDefined();
  act(() => {
    flow!.dispatch({
      type: "UPDATE_EXPECTED_DISCHARGE",
      role: "ward",
      now,
      admissionId: stay.id,
      actingUnitId: unitId,
      expectedDischargeAt: now + 120,
    });
  });
  return stay.id;
}

describe("discharge prep on the ward screen", () => {
  it("shows the stay due out with its barrier and sets the barrier from the bed drawer", () => {
    const admissionId = setUp();
    // r10: This shift's sheet opens from the hero only when no decision is due, and the morning roll-up
    // always counts as one until confirmed, so the due stay is reached from its bed card on Ward home.
    fireEvent.click(document.querySelector<HTMLElement>(`[data-admission-id="${admissionId}"]`)!);
    fireEvent.click(screen.getByRole("tab", { name: "Leaving" }));
    // Clinical sitting 26 Dec 2026, Q24: the reminder names the time and every job still open.
    expect(screen.getByTestId("ward-drawer-discharge-prep")).toHaveTextContent(
      /Leaving today, .+\. Record any hold-up now\.Not recorded as done: Community follow-up booked; /,
    );
    // A2 / CP 23a (5 Dec 2026): one "Why are they not leaving?" list; a long-stay word saves as the barrier.
    const drawerEl = screen.getByTestId("bed-telemetry-drawer");
    fireEvent.click(getBedStep(/^(Record|Change) why not leaving$/, drawerEl));
    chooseChip("Why are they not leaving?", "NDIS", drawerEl);
    expect(flow!.admissions.find((admission) => admission.id === admissionId)?.dischargeBarrier).toBe("NDIS");
    // One list: no second hold-up or long-stay list beside it.
    expect(within(drawerEl).queryByRole("group", { name: /held up by/i })).toBeNull();
    expect(within(drawerEl).queryByRole("group", { name: /long-stay reason/i })).toBeNull();
  });
});
