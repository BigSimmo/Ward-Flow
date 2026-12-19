// @vitest-environment jsdom
import { render } from "@testing-library/react";
import { Check } from "lucide-react";
import { describe, expect, it } from "vitest";
import { EmptyState } from "@/components/wf";

describe("EmptyState icon (item 18)", () => {
  it("defaults to a neutral icon, never a tick that implies all clear", () => {
    const { container } = render(<EmptyState title="No drafts kept" />);
    expect(container.querySelector("svg.lucide-check")).toBeNull();
    expect(container.querySelector("svg")).not.toBeNull();
  });

  it("shows a tick only when passed explicitly", () => {
    const { container } = render(<EmptyState icon={Check} title="Nothing to confirm" />);
    expect(container.querySelector("svg.lucide-check")).not.toBeNull();
  });
});
