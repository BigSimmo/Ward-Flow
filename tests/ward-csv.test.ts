import { describe, expect, it } from "vitest";
import { csvTextCell } from "@/components/ward-management/ward-csv";

describe("csvTextCell", () => {
  it.each([" =", "\n+", "  ＝", "\tward", " \rward", "\nward", " @"])(
    "keeps cells beginning with spreadsheet markers or control whitespace as text (%j)",
    (text) => expect(csvTextCell(text)).toBe(`"'${text}"`),
  );

  it("preserves ordinary text, quotes and signed numbers", () => {
    expect(csvTextCell('  Ward "Open"')).toBe('"  Ward ""Open"""');
    expect(csvTextCell(-2)).toBe('"-2"');
    expect(csvTextCell("-2")).toBe(`"'-2"`);
  });
});
