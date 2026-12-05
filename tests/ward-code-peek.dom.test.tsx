// P11 (psychology audit, mock-up): a tap on a site code shows its full name and never opens the row around it.
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { SpelledCodes } from "@/components/ward-management/ward-abbreviations";

describe("a site code explains itself on a tap", () => {
  it("opens a peek with the full name, and the press does not reach the row", () => {
    const onRow = vi.fn();
    render(
      <div role="presentation" onClick={onRow}>
        <SpelledCodes text="SCGH Adult Acute" />
      </div>,
    );
    const code = screen.getByTestId("code-peek");
    fireEvent.click(code);
    expect(onRow).not.toHaveBeenCalled();
    expect(screen.getByTestId("code-peek-text").textContent).toContain("Sir Charles Gairdner Hospital");
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByTestId("code-peek-text")).toBeNull();
  });
});
