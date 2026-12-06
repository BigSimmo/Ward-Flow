import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { PRINT_PAGE_FOOT_NOT_A_RECORD } from "@/components/ward-management/ward-print-marks";

describe("A10-7: one printed page footer", () => {
  it("the shared-clinical-output @page footer is the same text as the shared constant", () => {
    const css = readFileSync(join(process.cwd(), "src/app/ward-flow-print.css"), "utf8");
    const block = css.slice(css.indexOf("@page shared-clinical-output"));
    expect(block).toContain(`content: "${PRINT_PAGE_FOOT_NOT_A_RECORD}"`);
    expect(css).not.toContain("BedChart · synthetic prototype · not a medical record");
  });
});

describe("RL-E7: crash screens say unsaved work may be lost", () => {
  it.each(["src/app/error.tsx", "src/app/bedchart/error.tsx"])("%s", (file) => {
    expect(readFileSync(join(process.cwd(), file), "utf8")).toContain("not yet saved may be lost");
  });
});
