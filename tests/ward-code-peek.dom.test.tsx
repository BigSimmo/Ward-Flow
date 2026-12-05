import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { SpelledCodes } from "@/components/ward-management/ward-abbreviations";

describe("Site codes on tap (P11)", () => {
  it("keeps the hover title and shows the full name on a tap without a nested button or a row press", async () => {
    const user = userEvent.setup();
    const onRow = vi.fn();
    const { container } = render(
      // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions -- the row press is what the tap must not reach
      <div onClick={onRow}>
        <a href="#row">
          <SpelledCodes text="Sent to NMHS" />
        </a>
      </div>,
    );
    const code = screen.getByTestId("ward-code-peek");
    expect(code).toHaveAttribute("title", "North Metropolitan Health Service");
    expect(container.querySelector("a button")).toBeNull();
    await user.pointer({ keys: "[TouchA]", target: code });
    expect(onRow).not.toHaveBeenCalled();
    expect(screen.getByTestId("ward-code-peek-text")).toHaveTextContent("North Metropolitan Health Service");
    expect(code).toHaveAttribute("aria-describedby", screen.getByTestId("ward-code-peek-text").id);
    await user.keyboard("{Escape}");
    expect(screen.queryByTestId("ward-code-peek-text")).toBeNull();
    await user.pointer({ keys: "[TouchA]", target: code });
    await user.pointer({ keys: "[TouchA]", target: code });
    expect(screen.queryByTestId("ward-code-peek-text")).toBeNull();
  });

  it("leaves a mouse click alone: no bubble, and the row still gets the press", async () => {
    const user = userEvent.setup();
    const onRow = vi.fn();
    render(
      <div onClick={onRow}>
        <SpelledCodes text="Sent to NMHS" />
      </div>,
    );
    const code = screen.getByTestId("ward-code-peek");
    await user.click(code);
    expect(onRow).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId("ward-code-peek-text")).toBeNull();
    expect(code).toHaveAttribute("title", "North Metropolitan Health Service");
  });
});
