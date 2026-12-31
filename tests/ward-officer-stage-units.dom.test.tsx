// LE-02: a Transport desk job row's time in stage draws its unit quieter than the number.
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { OfficerStageCell } from "@/components/ward-management/officer/officer-stage-cell";

describe("Transport desk stage time", () => {
  it("sets the unit in the quiet units style and keeps the words", () => {
    render(
      <OfficerStageCell
        movementId="m1"
        leg="Accepted"
        stepStatusText="Accepted"
        stageTime="15 min"
        bookedAt={undefined}
        now={0 as never}
        delay={null}
        isPhone={false}
        blocked={false}
        formsToUpload={0}
      />,
    );
    const line = screen.getByTestId("ward-officer-booked-m1");
    expect(line.textContent).toBe("15 min");
    expect(line.querySelector("small")?.textContent).toBe(" min");
  });
});
