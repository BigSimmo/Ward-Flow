import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { PhoneFormRow } from "@/components/ward-management/legal-forms/legal-form-rows";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import { LEFT_ED_WAIT } from "@/components/ward-management/ward-shared-figures";

/** DA-098 (clinical sitting, 26 Dec 2026): the long words for someone who has left the ED squeezed the
 *  name into a sliver on a phone. They sit under the figure, never beside it. */
describe("a Legal forms phone row for someone who has left the ED", () => {
  it("shows the figure alone, with the words for leaving on their own line", () => {
    const template = seedWardFlowState().movements.find((movement) => movement.id === "WF-312")!;
    const movement = {
      ...structuredClone(template),
      stageChanges: [],
      openedAt: NOW_ANCHOR - 560,
      leftDepartmentAt: NOW_ANCHOR,
    };
    render(
      <ul>
        <PhoneFormRow
          movement={movement}
          now={NOW_ANCHOR}
          name="Example, Person"
          umrn="UM000000"
          edName="RPH ED"
          wardName={null}
          dimmed={false}
          selected={false}
          highlighted={false}
          onSelect={() => {}}
          onAddTime={() => {}}
        />
      </ul>,
    );
    const words = screen.getByText(LEFT_ED_WAIT);
    expect(words).toHaveTextContent(/^In transit, was in ED$/);
    expect(words.previousElementSibling?.textContent ?? "").toBe("");
    expect(screen.getByText("9 h 20 min").textContent).not.toContain(LEFT_ED_WAIT);
    expect(screen.getAllByText("No end time recorded").length).toBeGreaterThan(0);
  });
});
