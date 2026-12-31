// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { MissingValue } from "@/components/wf/missing-value";
import { Sheet } from "@/components/wf/sheet";
import { cn } from "@/lib/cn";

/**
 * The kit joins class names with a plain `cx` (27 Dec 2026), so no page loads tailwind-merge. That is
 * safe only while no kit element spells two utilities that fight over one property: the stylesheet's
 * own order would then decide. This runs the merge over everything the kit draws, and it must change
 * nothing.
 */
afterEach(cleanup);

const PLACEMENTS = ["default", "left", "right", "responsive-right"] as const;
const MOBILE_PLACEMENTS = ["bottom", "top", "fullscreen"] as const;

function conflicts(): string[] {
  return [...document.body.querySelectorAll<HTMLElement>("[class]")]
    .map((element) => element.getAttribute("class") ?? "")
    .filter((classes) => cn(classes) !== classes.split(/\s+/).filter(Boolean).join(" "));
}

describe("kit class names never need merging", () => {
  it("draws every Sheet layout with no two utilities in conflict", () => {
    for (const placement of PLACEMENTS)
      for (const mobilePlacement of MOBILE_PLACEMENTS)
        for (const mobileSize of ["content", "viewport"] as const)
          for (const mobileHeaderSafeArea of ["none", "padding", "offset"] as const)
            for (const mobilePage of [false, true]) {
              render(
                <Sheet
                  open
                  onClose={() => {}}
                  title="Sheet"
                  description="Words"
                  headerBottom={<p>More</p>}
                  footer={<p>Foot</p>}
                  placement={placement}
                  mobilePlacement={mobilePlacement}
                  mobileSize={mobileSize}
                  mobileHeaderSafeArea={mobileHeaderSafeArea}
                  mobilePage={mobilePage}
                  mobileBreakpoint="phone"
                >
                  <p>Body</p>
                </Sheet>,
              );
              expect(document.querySelector('[role="dialog"]')).not.toBeNull();
              expect(conflicts(), `${placement} ${mobilePlacement} ${mobileSize}`).toEqual([]);
              cleanup();
            }
  });

  it("draws a missing value at each density with no conflict", () => {
    for (const density of ["inline", "cell", "tight"] as const) {
      render(<MissingValue reason="unknown" density={density} />);
      expect(conflicts()).toEqual([]);
      cleanup();
    }
  });
});
