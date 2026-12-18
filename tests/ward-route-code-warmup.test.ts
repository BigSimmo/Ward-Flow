import { describe, expect, it } from "vitest";
import { startRouteCodeWarmup, warmupLoadersFor } from "@/components/ward-management/shell/ward-route-code-warmup";

describe("route code warm-up (item 3)", () => {
  it("starts nothing for a route that is not listed", () => {
    expect(warmupLoadersFor("/bedchart/capacity", true)).toHaveLength(0);
    expect(warmupLoadersFor("/bedchart/people/new", true)).toHaveLength(0);
  });
  it("lists each busy route, with a trailing slash too", () => {
    expect(warmupLoadersFor("/bedchart", true).length).toBeGreaterThan(0);
    expect(warmupLoadersFor("/bedchart/waiting/", true).length).toBeGreaterThan(0);
    expect(warmupLoadersFor("/bedchart/settings", false).length).toBeGreaterThan(0);
    expect(warmupLoadersFor("/bedchart/people/abc123", true).length).toBeGreaterThan(0);
  });
  it("adds the rail only when the screen is not a phone", () => {
    expect(warmupLoadersFor("/bedchart", false).length).toBe(warmupLoadersFor("/bedchart", true).length + 1);
  });
  it("starts nothing on Data Saver or a slow connection", () => {
    expect(startRouteCodeWarmup("/bedchart", true, { saveData: true })).toBe(0);
    expect(startRouteCodeWarmup("/bedchart", true, { effectiveType: "2g" })).toBe(0);
  });
  it("every listed loader resolves to a module", async () => {
    for (const path of ["/bedchart", "/bedchart/waiting", "/bedchart/settings", "/bedchart/people/x"]) {
      for (const load of warmupLoadersFor(path, false)) await expect(load()).resolves.toBeTruthy();
    }
  }, 60000);
});
