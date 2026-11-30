import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const repoRoot = path.resolve(import.meta.dirname, "..");

describe("Ward Flow handover print lazy loading & synthetic boundary", () => {
  it("lazy-loads HandoverPrintSheet from handover-page.tsx so initial mobile bundle excludes print layout", () => {
    const page = readFileSync(path.join(repoRoot, "src/components/ward-management/handover/handover-page.tsx"), "utf8");
    expect(page).toContain('import("./handover-print-sheet")');
    expect(page).toContain("dynamic(");
    expect(page).not.toMatch(/import\s*\{[^}]*HandoverPrintSheet[^}]*\}\s*from\s*"\.\/handover-print-sheet"/);
  });

  it("stamps Synthetic prototype on the printable handover sheet header", () => {
    const sheet = readFileSync(
      path.join(repoRoot, "src/components/ward-management/handover/handover-print-sheet.tsx"),
      "utf8",
    );
    expect(sheet).toContain("Synthetic prototype.");
  });
});
