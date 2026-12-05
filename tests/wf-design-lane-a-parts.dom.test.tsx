/** @vitest-environment jsdom */

import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { MissingValue } from "@/components/wf/missing-value";
import { StateLine } from "@/components/wf";

describe("MissingValue", () => {
  it("cell density is grey, wraps and never says undefined", () => {
    // @ts-expect-error deliberately missing reason
    render(<MissingValue reason={undefined} density="cell" />);
    const el = screen.getByTestId("missing-value");
    expect(el.textContent).toBe("Unknown");
    expect(el.className).toContain("--wf-ink-3");
    expect(el.className).toContain("whitespace-normal");
    expect(el.className).not.toMatch(/nowrap|truncate/);
  });
});

describe("StateLine empty", () => {
  it("is one short line with no helper text by default", () => {
    render(<StateLine kind="empty" title="No patients waiting" />);
    expect(screen.getByRole("status").textContent).toBe("No patients waiting");
  });
});
