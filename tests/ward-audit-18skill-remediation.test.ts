import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { findExplanatoryDisabledButtonViolations } from "../scripts/ward-flow/check-explanatory-buttons.mjs";
import { GET as getHealth } from "../src/app/api/health/route";
import { GET as getLocalProjectId } from "../src/app/api/local-project-id/route";

const rootDir = path.resolve(__dirname, "..");

function readRepoFile(relPath: string): string {
  return readFileSync(path.join(rootDir, relPath), "utf8");
}

describe("18-skill audit remediation invariants", () => {
  it("excludes tmp, .worktrees, .claude, and .next-playwright in root TypeScript configs", () => {
    const tsconfig = readRepoFile("tsconfig.json");
    const typecheckConfig = readRepoFile("tsconfig.typecheck.json");

    for (const pattern of ["tmp/**", ".worktrees/**", ".claude/**", ".next-playwright/**"]) {
      // The root config spells dot-directories as "**/.x/**": the isolated Playwright run rewrites
      // root excludes to "../../" and refuses entries that start with ".".
      const rootEntry = pattern.startsWith(".") ? `"**/${pattern}"` : `"${pattern}"`;
      expect(tsconfig).toContain(rootEntry);
      expect(typecheckConfig).toContain(`"${pattern}"`);
    }
  });

  it("pins the app's time zone (WARD_TIME_ZONE, Perth) in readmissionDetailText date formatting", () => {
    const source = readRepoFile("src/components/ward-management/ward-readmission-flag.tsx");
    expect(source).toMatch(/toLocaleDateString\("en-AU",\s*\{[\s\S]*?timeZone:\s*WARD_TIME_ZONE/);
  });

  it("checks both pathname and search in WardOfflineLinks before allowing same-page navigation", () => {
    const source = readRepoFile("src/components/ward-management/shell/ward-offline-links.tsx");
    expect(source).toContain("url.pathname === window.location.pathname && url.search === window.location.search");
  });

  it("detects both <button disabled aria-describedby> and <Button disabled disabledReason> violations", () => {
    const lowercaseViolation = findExplanatoryDisabledButtonViolations(
      `<button type="button" disabled aria-describedby="reason-id">Save</button>`,
      "src/example.tsx",
    );
    expect(lowercaseViolation).toHaveLength(1);

    const uppercaseViolation = findExplanatoryDisabledButtonViolations(
      `<Button disabled disabledReason="UMRN not recorded">Save</Button>`,
      "src/example.tsx",
    );
    expect(uppercaseViolation).toHaveLength(1);
  });

  it("emits explicit nosniff and no-store headers from health and local-project-id routes", () => {
    const healthRes = getHealth();
    expect(healthRes.headers.get("Cache-Control")).toBe("no-store");
    expect(healthRes.headers.get("X-Content-Type-Options")).toBe("nosniff");

    const projectRes = getLocalProjectId(
      new Request("http://localhost:3000/api/local-project-id", { headers: { host: "localhost:3000" } }),
    );
    expect(projectRes.headers.get("Cache-Control")).toBe("no-store");
    expect(projectRes.headers.get("X-Content-Type-Options")).toBe("nosniff");
  });

  it("preserves monotonic notice counts in appendNotices and D-38 AWOL danger tone in the bed list", () => {
    // appendNotices moved unchanged into ward-flow-notice-steps.ts for the reducer line cap (14 Nov 2026).
    const reducerSource = readRepoFile("src/components/ward-management/ward-flow-notice-steps.ts");
    expect(reducerSource).toContain("return { ...state, notices: [...state.notices, ...notifiable] };");

    // Clinical sitting 26 Dec 2026, Q28a: the bed list keeps no second leave list, so its one tone rule is guarded.
    const bedToneSource = readRepoFile("src/components/ward-management/ward/ward-bed-tone.ts");
    expect(bedToneSource).toContain(
      'if (bed.status === "leave" && bed.statusText === "Absent without leave") return "danger";',
    );
    expect(readRepoFile("src/components/ward-management/ward/ward-beds-matrix.tsx")).toContain("bedGlyphTone");
  });
});
