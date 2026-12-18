import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/** Item 62 (18 Dec 2026): Referrals and Capacity desktop tables keep their headings in view, like Waiting. */
const rule = (file: string, selector: string) => {
  const css = readFileSync(file, "utf8");
  const at = css.indexOf(selector);
  expect(at, `${selector} in ${file}`).toBeGreaterThan(-1);
  return css.slice(at, css.indexOf("}", at));
};

describe("sticky column headings", () => {
  it.each([
    ["src/components/ward-management/referrals/referral-queue.module.css", ".tableScroll thead th {"],
    ["src/components/ward-management/capacity/capacity-page.module.css", ".wardTable thead th {"],
  ])("%s pins its heading cells", (file, selector) => {
    const body = rule(file, selector);
    expect(body).toContain("position: sticky");
    expect(body).toContain("top: 0");
    expect(body).toContain("background: var(--wf-surface)");
  });
});
