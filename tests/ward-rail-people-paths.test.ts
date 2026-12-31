import { describe, expect, it } from "vitest";

import { isActiveRailEntry, railEntries } from "@/components/ward-management/shell/ward-rail-entries";

describe("F17: a person's pages and Start a triage light Find", () => {
  const entries = railEntries().filter((entry) => entry.id === "hub" || entry.id === "search");

  it.each(["/bedchart/triage/new", "/bedchart/people/abc123", "/bedchart/people/abc123/triage"])("%s", (path) => {
    expect(entries.map((entry) => isActiveRailEntry(path, entry))).toEqual([true, true]);
  });
});
