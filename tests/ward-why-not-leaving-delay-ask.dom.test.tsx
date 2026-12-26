import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { createRef } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { Admission } from "@/components/ward-management/ward-admissions";
import { WhyNotLeavingPicker } from "@/components/ward-management/ward/ward-why-not-leaving-picker";

/*
 * Josh, 6 Dec 2026: a clinically ready stay is never saved without a delay reason. A word that is not
 * a delay reason, or Clear, asks "What is holding them up?" instead of keeping the old reason silently.
 * Synthetic admission.
 */

afterEach(cleanup);

function setup(
  admission: Partial<Admission>,
  submit?: (blocker: string | null) => void,
  onAsking?: (asking: boolean) => void,
) {
  const onSetBarrier = vi.fn();
  const setOpen = vi.fn();
  render(
    <WhyNotLeavingPicker
      open
      setOpen={setOpen}
      admissionId="ADM-SYN-1"
      admission={{ id: "ADM-SYN-1", ...admission } as Admission}
      stored={{ dischargeBarrier: "NDIS", blockReason: null }}
      blockerSave={{ submit, pending: false, status: null } as never}
      onAsking={onAsking}
      onSetBarrier={onSetBarrier}
      groupRef={createRef<HTMLDivElement>()}
    />,
  );
  return { onSetBarrier, setOpen };
}

const ready = { clinicallyReadySince: 100_000, delayedDischargeReason: "NDIS" as const };

describe("Why are they not leaving: a clinically ready stay asks for a delay reason", () => {
  it("a non-delay word asks once with only the delay chips, holds the word, and a delay chip saves", () => {
    const { onSetBarrier } = setup(ready);
    expect(screen.queryByTestId("ward-why-not-leaving-ask")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Clinical / Treatment" }));
    expect(screen.getByTestId("ward-why-not-leaving-ask")).toHaveTextContent(
      "What is holding them up? Only this is saved, not Clinical / Treatment.",
    );
    // Only the delay chips: the full list (and its heading) is gone.
    expect(screen.queryByTestId("ward-why-not-leaving-choice")).toBeNull();
    expect(screen.queryByRole("button", { name: "Awaiting pharmacy" })).toBeNull();
    expect(screen.getByRole("group", { name: /What is holding them up/ })).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("What is holding them up?");
    expect(screen.getByTestId("ward-why-not-leaving-delay-choice").querySelector("button")).toHaveFocus();
    expect(onSetBarrier).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Accommodation / Housing" }));
    expect(onSetBarrier).toHaveBeenCalledWith("ADM-SYN-1", "Accommodation / Housing", "Accommodation / Housing");
    expect(onSetBarrier).toHaveBeenCalledTimes(1);
  });

  it("a hold-up word with its own field is held and saved with the delay reason", () => {
    const submit = vi.fn();
    const { onSetBarrier } = setup(ready, submit);
    fireEvent.click(screen.getByRole("button", { name: "Awaiting pharmacy" }));
    expect(screen.getByTestId("ward-why-not-leaving-ask")).toHaveTextContent(
      "Awaiting pharmacy \u2014 and what is holding them up?",
    );
    expect(submit).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "SAT / Public Guardian" }));
    // PJ-10, REG-52: one save carries both, so neither can be lost and one Undo brings both back.
    expect(submit).toHaveBeenCalledExactlyOnceWith("Awaiting pharmacy", {
      barrier: "SAT / Public Guardian",
      readyReason: "SAT / Public Guardian",
    });
    expect(onSetBarrier).not.toHaveBeenCalled();
  });

  it("Clear asks once, saves nothing, and Back returns to the full list", () => {
    const { onSetBarrier } = setup(ready);
    fireEvent.click(screen.getByRole("button", { name: "Clear the reason" }));
    expect(screen.getByTestId("ward-why-not-leaving-ask")).toBeInTheDocument();
    expect(onSetBarrier).not.toHaveBeenCalled();
    fireEvent.click(screen.getByTestId("ward-why-not-leaving-back"));
    expect(screen.queryByTestId("ward-why-not-leaving-ask")).toBeNull();
    expect(screen.getByTestId("ward-why-not-leaving-choice")).toBeInTheDocument();
    expect(onSetBarrier).not.toHaveBeenCalled();
  });

  it("a ready stay with no delay reason asks at once, Back leaves it; a stay not ready never asks", () => {
    const asked = vi.fn();
    setup({ clinicallyReadySince: 100_000 }, undefined, asked);
    expect(screen.getByTestId("ward-why-not-leaving-ask")).toBeInTheDocument();
    expect(asked).toHaveBeenLastCalledWith(true);
    fireEvent.click(screen.getByTestId("ward-why-not-leaving-back"));
    expect(screen.queryByTestId("ward-why-not-leaving-ask")).toBeNull();
    expect(asked).toHaveBeenLastCalledWith(false);
    cleanup();
    const { onSetBarrier } = setup({});
    fireEvent.click(screen.getByRole("button", { name: "Clinical / Treatment" }));
    expect(screen.queryByTestId("ward-why-not-leaving-ask")).toBeNull();
    expect(onSetBarrier).toHaveBeenCalledTimes(1);
  });

  it("hides Clear from a desk that records only hold-ups when only a long-stay reason is stored (R2-6-2)", () => {
    const picker = (blockReason: string | null) => (
      <WhyNotLeavingPicker
        open
        setOpen={vi.fn()}
        admissionId="ADM-SYN-1"
        admission={{ id: "ADM-SYN-1" } as Admission}
        stored={{ dischargeBarrier: "NDIS", blockReason }}
        blockerSave={{ submit: vi.fn(), pending: false, status: null } as never}
        groupRef={createRef<HTMLDivElement>()}
      />
    );
    const { rerender } = render(picker(null));
    expect(screen.queryByRole("button", { name: "Clear the reason" })).toBeNull();
    rerender(picker("Awaiting pharmacy"));
    expect(screen.getByRole("button", { name: "Clear the reason" })).toBeInTheDocument();
  });

  // FE-06: the site bed manager writes hold-ups only, so the ready record is neither asked about nor sent.
  it("a desk that only records hold-ups saves and clears the chosen hold-up, with no clinically ready save", () => {
    const submit = vi.fn();
    const onSetBarrier = vi.fn();
    const picker = (blockReason: string | null, dischargeBarrier: string | null) => (
      <WhyNotLeavingPicker
        open
        setOpen={vi.fn()}
        admissionId="ADM-SYN-1"
        admission={{ id: "ADM-SYN-1", clinicallyReadySince: 100_000 } as Admission}
        stored={{ dischargeBarrier, blockReason }}
        blockerSave={{ submit, pending: false, status: null } as never}
        onSetBarrier={onSetBarrier}
        groupRef={createRef<HTMLDivElement>()}
      />
    );
    const view = render(picker(null, "NDIS"));
    expect(screen.queryByTestId("ward-why-not-leaving-ask")).toBeNull();
    // The long-stay reason is not this desk's to clear.
    expect(screen.queryByRole("button", { name: "Clear the reason" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Accommodation / Housing" }));
    expect(submit).toHaveBeenLastCalledWith("Awaiting accommodation", undefined);
    view.rerender(picker("Awaiting pharmacy", null));
    fireEvent.click(screen.getByRole("button", { name: "Clear the reason" }));
    expect(submit).toHaveBeenLastCalledWith(null, undefined);
    expect(onSetBarrier).not.toHaveBeenCalled();
  });
});
