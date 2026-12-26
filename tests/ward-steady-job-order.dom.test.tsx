// @vitest-environment jsdom
import { renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { useSteadyJobOrder } from "@/components/ward-management/officer/use-steady-job-order";
import { swallowClickAfterPress } from "@/components/wf/swallow-click";

const jobs = (...ids: string[]) => ids.map((id) => ({ id }));
const ids = (rows: readonly { id: string }[]) => rows.map((row) => row.id).join("");

describe("REG-265: an open transport job keeps its place", () => {
  it("holds the order while the panel is open, and lets go when it closes", () => {
    const { result, rerender } = renderHook(({ rows, open }) => useSteadyJobOrder(rows, open), {
      initialProps: { rows: jobs("a", "b", "c"), open: false },
    });
    rerender({ rows: jobs("a", "b", "c"), open: true });
    rerender({ rows: jobs("b", "d", "a"), open: true });
    expect(ids(result.current)).toBe("abd");
    rerender({ rows: jobs("b", "d", "a"), open: false });
    expect(ids(result.current)).toBe("bda");
  });
});

describe("FE-29: Carry on works first time with a menu left open", () => {
  it("does not swallow a press on the idle lock, but does elsewhere", () => {
    document.body.innerHTML = `<button id="out"></button><div aria-labelledby="ward-idle-lock-title"><button id="go"></button></div>`;
    let clicks = 0;
    for (const id of ["out", "go"]) {
      const button = document.getElementById(id)!;
      button.addEventListener("click", () => (clicks += 1));
      button.addEventListener("pointerdown", swallowClickAfterPress);
      button.dispatchEvent(new Event("pointerdown", { bubbles: true }));
      button.click();
    }
    expect(clicks).toBe(1);
  });
});
