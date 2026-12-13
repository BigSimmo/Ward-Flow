import { describe, expect, it } from "vitest";
import { SCREEN_HELP } from "@/components/ward-management/help/ward-help-content";
import { CLINICAL_VALUES } from "@/components/ward-management/ward-clinical-values";

describe("Explain this number: Home's figures in Help", () => {
  it("names all three figures and takes the bed alert line from its one source", () => {
    const entry = SCREEN_HELP.command?.questions?.find((each) => /figures at the top of Home/u.test(each.question));
    expect(entry).toBeDefined();
    // Wave 4 (D-191, ruling 4): the figures read "Open movements", "Ready" and "In use", with an amber dot at the line.
    for (const words of ["Open movements", "Ready", "In use", "amber dot"]) {
      expect(entry?.answer).toContain(words);
    }
    expect(entry?.answer).toContain(`${CLINICAL_VALUES.bedAlertLine.value}% or more`);
  });
});

describe("bed alert line tests the whole number shown (D-109; 95% from D-438)", () => {
  it("alerts at 94.5% (shown as 95%) and not at 94.4% (shown as 94%)", async () => {
    const { isBedAlert, formatOccupancyPercent } =
      await import("@/components/ward-management/shell/ward-service-bed-alerts");
    expect(formatOccupancyPercent(94.5)).toBe("95%");
    expect(isBedAlert(94.5)).toBe(true);
    expect(formatOccupancyPercent(94.4)).toBe("94%");
    expect(isBedAlert(94.4)).toBe(false);
    // D-438: 85% is a marker tick only, never amber.
    expect(isBedAlert(88)).toBe(false);
  });
});
