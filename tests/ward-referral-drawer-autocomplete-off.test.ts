import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/** NAV-4: every raw field in the New referral sheet opts out of browser autofill (synthetic data only). */
const DIR = join(process.cwd(), "src/components/ward-management/referrals");

function openingTags(source: string): string[] {
  const tags: string[] = [];
  for (const match of source.matchAll(/<(select|input|textarea)\b/g)) {
    let depth = 0;
    let end = match.index!;
    for (; end < source.length; end++) {
      const ch = source[end];
      if (ch === "{") depth++;
      else if (ch === "}") depth--;
      else if (ch === ">" && depth === 0) break;
    }
    tags.push(source.slice(match.index!, end + 1));
  }
  return tags;
}

describe("New referral sheet fields", () => {
  it("every select, input and textarea carries autoComplete off", () => {
    const missing: string[] = [];
    for (const file of readdirSync(DIR).filter((name) => /^ward-referral-drawer.*\.tsx$/.test(name))) {
      for (const tag of openingTags(readFileSync(join(DIR, file), "utf8"))) {
        if (/type="(checkbox|radio|hidden)"/.test(tag)) continue;
        if (!/autoComplete="off"/.test(tag)) missing.push(`${file}: ${tag.slice(0, 80).replace(/\s+/g, " ")}`);
      }
    }
    expect(missing).toEqual([]);
  });
});
