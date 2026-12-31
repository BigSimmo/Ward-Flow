import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { MissingValue } from "@/components/wf/missing-value";
import { Sheet } from "@/components/wf/sheet";
import { Tooltip } from "@/components/wf/tooltip";
import { cn } from "@/lib/cn";
import { primaryControl } from "@/components/primitive-recipes/recipes";
import { RETRY_BUTTON_CLASSES } from "@/components/route-error-boundary";

/**
 * The sheet, tooltip and missing value join their classes plainly, so the class merger (8.5 KB) stays
 * off every page's first load. That is only safe while no element carries two classes that disagree,
 * so every combination is drawn here and put through the merger: it must change nothing.
 */
afterEach(cleanup);

function disagreeing(root: ParentNode): string[] {
  return [...root.querySelectorAll<HTMLElement>("[class]")]
    .map((element) => element.getAttribute("class") ?? "")
    .filter((classes) => cn(classes) !== classes.trim());
}

const noop = () => undefined;

describe("plainly joined classes never disagree", () => {
  it("in any sheet", () => {
    let drawn = 0;
    for (const placement of ["default", "left", "right", "responsive-right"] as const)
      for (const mobilePlacement of [undefined, "fullscreen", "top"] as const)
        for (const viewport of [false, true])
          for (const mobilePage of [false, true])
            for (const contentClassName of [undefined, "max-h-96", "sm:max-h-96"]) {
              // The plain bottom sheet is the one shape that gives way to a caller's own height.
              if (contentClassName && (placement !== "default" || mobilePlacement || viewport)) continue;
              render(
                <Sheet
                  open
                  onClose={noop}
                  title="Title"
                  description="Words"
                  footer="Foot"
                  placement={placement}
                  {...(mobilePlacement ? { mobilePlacement } : {})}
                  {...(viewport ? { mobileSize: "viewport" as const } : {})}
                  mobilePage={mobilePage}
                  contentClassName={contentClassName}
                >
                  Body
                </Sheet>,
              );
              expect(document.querySelector("[data-sheet-body]")).not.toBeNull();
              expect(disagreeing(document), `${placement} ${mobilePlacement} ${viewport} ${mobilePage}`).toEqual([]);
              drawn += 1;
              cleanup();
            }
    expect(drawn).toBe(52);
  });

  it("in the error page's Try again button, which is the shared main button at a smaller size", () => {
    expect(RETRY_BUTTON_CLASSES).toBe(
      cn(primaryControl, "flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium"),
    );
  });

  it("in a tooltip or a missing value", () => {
    render(
      <>
        <Tooltip content="Words">
          <button type="button">Press</button>
        </Tooltip>
        <MissingValue reason="not_recorded" />
        <MissingValue reason="not_recorded" density="cell" />
        <MissingValue reason="not_recorded" density="tight" />
      </>,
    );
    expect(document.querySelectorAll('[data-testid="missing-value"]')).toHaveLength(3);
    expect(disagreeing(document)).toEqual([]);
  });
});
