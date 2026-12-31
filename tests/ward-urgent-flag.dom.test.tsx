import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { MovementDrawer } from "@/components/ward-management/movements/movement-drawer";
import { URGENT_MARK_REASONS, changeReasonLabels } from "@/components/ward-management/ward-change-reasons";
import { wardMovements } from "@/components/ward-management/ward-movements";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import { ED_ACCESS_TARGET_MINUTES, type Movement } from "@/components/ward-management/ward-model";

// r10: the person drawer is the shared movement drawer, which reads the App Router.
vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/navigation")>()),
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    back: vi.fn(),
    forward: vi.fn(),
    refresh: vi.fn(),
    prefetch: vi.fn(),
  }),
}));

/**
 * THE REASON PICKER ON SCREEN — item 37's own failing-test list names this: "the reasons are
 * offered on screen." `MovementDrawer` is the simplest of the two controls to render standalone
 * (it takes `dispatch` as a plain prop), so it carries this proof; `ward-console-controls.dom.test.tsx`
 * covers the same control shape on the movements-workspace page.
 */
describe("the urgent-flag reason picker in the movement drawer", () => {
  function anOpenUnflagged(): Movement {
    const found = wardMovements.find((movement) => !movement.flaggedUrgent && !movement.closure);
    if (!found) throw new Error("fixture has no open unflagged movement");
    return found;
  }

  function renderDrawer(movement: Movement, dispatch: (event: unknown) => void) {
    render(
      <MovementDrawer
        movement={movement}
        now={NOW_ANCHOR}
        units={[]}
        referrals={[]}
        patients={[]}
        edAccessTargetMinutes={ED_ACCESS_TARGET_MINUTES}
        dispatch={dispatch as never}
        onClose={() => {}}
      />,
    );
    // DA-021: the reasons sit in the foot band's one More menu.
    fireEvent.click(screen.getByRole("button", { name: "More" }));
  }

  // Audit four item 5: the flag is a reason menu, so the reason is still mandatory (the menu IS the
  // reason) and there is no separate select or disabled button.
  it("offers every URGENT_MARK_REASONS member as a menu item", () => {
    renderDrawer(anOpenUnflagged(), vi.fn());
    const labels = screen.getAllByRole("menuitem").map((item) => item.textContent?.trim());
    expect(labels).toEqual(URGENT_MARK_REASONS.map((reason) => changeReasonLabels[reason]));
  });

  it("flags only by choosing a reason, and dispatches the chosen reason", () => {
    const dispatch = vi.fn(() => Promise.resolve({ commandId: "c1", status: "accepted" }));
    const target = anOpenUnflagged();
    renderDrawer(target, dispatch);

    expect(dispatch, "opening the menu alone must not dispatch anything").not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("menuitem", { name: changeReasonLabels.safety_of_others_in_this_setting }));
    expect(dispatch).toHaveBeenCalledWith(
      expect.objectContaining({
        type: "FLAG_MOVEMENT_URGENT",
        role: "coordinator",
        movementId: target.id,
        reason: "safety_of_others_in_this_setting",
      }),
    );
  });
});
