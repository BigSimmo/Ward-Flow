import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { createRef } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { Admission } from "@/components/ward-management/ward-admissions";
import { WhyNotLeavingPicker } from "@/components/ward-management/ward/ward-why-not-leaving-picker";
import type { WardBedBoardTools } from "@/components/ward-management/ward/ward-bed-board-tools";

/*
 * Josh, 6 Dec 2026: a clinically ready stay is never saved without a delay reason. A word that is not
 * a delay reason, or Clear, asks "What is holding them up?" instead of keeping the old reason silently.
 * Synthetic admission.
 */

afterEach(cleanup);

function setup(admission: Partial<Admission>) {
  const onSetBarrier = vi.fn();
  const setOpen = vi.fn();
  const raise = vi.fn();
  const boardTools = { record: (run: () => unknown) => run(), raise } as unknown as WardBedBoardTools;
  render(
    <WhyNotLeavingPicker
      open
      setOpen={setOpen}
      admissionId="ADM-SYN-1"
      admission={{ id: "ADM-SYN-1", ...admission } as Admission}
      stored={{ dischargeBarrier: "NDIS", blockReason: null }}
      blockerSave={{ submit: undefined, pending: false, status: null } as never}
      onSetBarrier={onSetBarrier}
      boardTools={boardTools}
      unitId="unit-syn"
      groupRef={createRef<HTMLDivElement>()}
    />,
  );
  return { onSetBarrier, setOpen, raise };
}

const ready = { clinicallyReadySince: 100_000, delayedDischargeReason: "NDIS" as const };

describe("Why are they not leaving: a clinically ready stay asks for a delay reason", () => {
  it("a non-delay word asks, saves nothing, and a delay chip then saves it", () => {
    const { onSetBarrier, raise } = setup(ready);
    expect(screen.queryByTestId("ward-why-not-leaving-ask")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Clinical / Treatment" }));
    expect(screen.getByTestId("ward-why-not-leaving-ask")).toHaveTextContent(
      "They're clinically ready. What is holding them up?",
    );
    expect(onSetBarrier).not.toHaveBeenCalled();
    expect(raise).not.toHaveBeenCalled();
    fireEvent.click(
      screen.getByTestId("ward-why-not-leaving-delay-choice").querySelector('button[aria-pressed="false"]')!,
    );
    expect(onSetBarrier).toHaveBeenCalledTimes(1);
    expect(raise).toHaveBeenCalledWith("SET_CLINICALLY_READY", expect.anything());
  });

  it("Clear asks too, and keeps the old reason", () => {
    const { onSetBarrier } = setup(ready);
    fireEvent.click(screen.getByRole("button", { name: "Clear the reason" }));
    expect(screen.getByTestId("ward-why-not-leaving-ask")).toBeInTheDocument();
    expect(onSetBarrier).not.toHaveBeenCalled();
  });

  it("a ready stay with no delay reason asks at once; a stay not ready never asks", () => {
    setup({ clinicallyReadySince: 100_000 });
    expect(screen.getByTestId("ward-why-not-leaving-ask")).toBeInTheDocument();
    cleanup();
    const { onSetBarrier } = setup({});
    fireEvent.click(screen.getByRole("button", { name: "Clinical / Treatment" }));
    expect(screen.queryByTestId("ward-why-not-leaving-ask")).toBeNull();
    expect(onSetBarrier).toHaveBeenCalledTimes(1);
  });
});
