/** @vitest-environment node */
import { describe, expect, it } from "vitest";

import { shortBuildId, wardBuildId } from "@/components/ward-management/help/ward-build-id";
import { reportLines, reportText, type ReportContext } from "@/components/ward-management/help/ward-help-report";

const CONTEXT: ReportContext = {
  path: "/bedchart",
  desk: "Bed coordinator",
  browser: "Chrome on Windows",
  time: "now",
};

describe("item 57: the build number", () => {
  it("shortens a commit to 7 characters and keeps a short label", () => {
    expect(shortBuildId("A".repeat(40))).toBe("aaaaaaa");
    expect(shortBuildId("1.2.3")).toBe("1.2.3");
    expect(shortBuildId(undefined)).toBe("dev");
    expect(shortBuildId("not safe!")).toBe("dev");
  });

  it("reads dev where no build is baked in (tests, local runs)", () => {
    expect(wardBuildId()).toBe("dev");
  });

  it("goes into the report as one Build line, and is left out when not given", () => {
    const withBuild = reportLines({ ...CONTEXT, build: "abc1234" }).find(([label]) => label === "Build");
    expect(withBuild).toEqual(["Build", "abc1234"]);
    expect(reportText("It froze.", { ...CONTEXT, build: "abc1234" })).toContain("Build: abc1234");
    expect(reportLines(CONTEXT).some(([label]) => label === "Build")).toBe(false);
  });
});
