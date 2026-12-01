import { describe, expect, it } from "vitest";

import { onPath } from "@/components/ward-management/tools/ward-tool-log-delay";

// Fable SF6 (30 Nov 2026): Log a delay pre-picks the person whose page is open by the whole path
// segment, so one synthetic address code is never read as a prefix of another.
describe("Log a delay matches the open page by whole path segment", () => {
  it("matches the page and pages below it, never a longer code", () => {
    expect(onPath("/bedchart/people/AB1", "/bedchart/people/AB1")).toBe(true);
    expect(onPath("/bedchart/people/AB1/history", "/bedchart/people/AB1")).toBe(true);
    expect(onPath("/bedchart/people/AB12", "/bedchart/people/AB1")).toBe(false);
    expect(onPath("/bedchart/people", "/bedchart/people/AB1")).toBe(false);
  });
});
