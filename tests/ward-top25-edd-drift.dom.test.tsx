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

import { useWardFlow, WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { seedWardFlowStateAt } from "@/components/ward-management/ward-flow-reducer";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import { eddMovedBadge } from "@/components/ward-management/ward/ward-beds-matrix";
import { WardScreen } from "@/components/ward-management/ward/ward-screen";

/** Top 25 item 21: a discharge date the ward has moved several times carries a badge. */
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

describe("eddMovedBadge", () => {
  it("names a date moved two or more times and nothing below that", () => {
    expect(eddMovedBadge(1)).toBeNull();
    expect(eddMovedBadge(2)).toBe("Date moved 2 times");
    expect(eddMovedBadge(3)).toBe("Date moved 3 times");
    expect(eddMovedBadge(null)).toBeNull();
  });
});

const UNIT_ID = seedWardFlowStateAt(0).units[0].id;

function setUp() {
  render(
    <WardFlowProvider initialNow={NOW_ANCHOR}>
      <Grab />
      <WardScreen unitId={UNIT_ID} />
    </WardFlowProvider>,
  );
  const stay = flow!.admissions.find(
    (admission) =>
      admission.unitId === UNIT_ID &&
      admission.state === "occupied" &&
      admission.expectedDischargeAt !== null &&
      !flow!.leaveBeds.some((bed) => bed.admissionId === admission.id),
  )!;
  const start = stay.expectedDischargeAt!;
  for (let move = 1; move <= 3 - stay.dischargeDateMoves; move += 1) {
    act(() => {
      flow!.dispatch({
        type: "UPDATE_EXPECTED_DISCHARGE",
        role: "ward",
        now: NOW_ANCHOR,
        admissionId: stay.id,
        actingUnitId: UNIT_ID,
        expectedDischargeAt: start + move * 1440,
      });
    });
  }
  return stay.id;
}

describe("the moved date badge on the ward screen", () => {
  it("shows on the Home bed picture and is read in the tile's name (R2-3-18, D-703)", () => {
    setUp();
    const list = screen.getByRole("list", { name: /^Beds at / });
    const tile = within(list).getByRole("button", { name: /Date moved 3 times/u });
    expect(within(tile).getByTestId("ward-date-moved-tag")).toHaveTextContent("Date moved");
  });

  it("shows on the bed tile and beside the date in the bed drawer", async () => {
    const admissionId = setUp();
    const card = (await screen.findAllByTestId(/^ward-bed-card-/)).find(
      (element) => element.getAttribute("data-admission-id") === admissionId,
    )!;
    expect(card).toHaveTextContent("Date moved 3 times");
    fireEvent.click(card);
    fireEvent.click(await screen.findByRole("tab", { name: "Leaving" }));
    expect(document.querySelector('[role="dialog"][aria-labelledby="drawer-bed-title"]')).toHaveTextContent(
      "Date moved 3 times",
    );
  });
});
