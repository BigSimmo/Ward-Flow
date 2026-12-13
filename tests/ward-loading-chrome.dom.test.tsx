// @vitest-environment jsdom
import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { WardBarPlaceholder, WardRailPlaceholderBody } from "@/components/ward-management/shell/ward-loading-chrome";

// D-442 (SPEED-2): the loading frame shows the app's shape, and never a figure (D-137).
describe("loading frame", () => {
  it("draws no digits or badges in the sidebar or top bar", () => {
    const { container } = render(
      <>
        <WardRailPlaceholderBody />
        <WardBarPlaceholder />
      </>,
    );
    expect(container.textContent).not.toMatch(/\d/u);
    expect(container.querySelector("[data-wf-bar-placeholder]")?.getAttribute("aria-hidden")).toBe("true");
    expect(container.querySelectorAll("a, button")).toHaveLength(0);
  });
});
