import { describe, expect, it } from "vitest";

import { checkSource } from "../scripts/ward-flow/check-browser-floor.mjs";

// D-372: the nightly older-Safari check parses built scripts as ES2022 (Safari 16.4).
describe("browser floor syntax check", () => {
  it("accepts ES2022 syntax Safari 16.4 supports", () => {
    expect(checkSource("class A { static { this.x = 1; } #p = 1; has(o) { return #p in o; } }")).toBeNull();
    expect(checkSource("const a = b?.c ?? d; x ||= 1;")).toBeNull();
    expect(checkSource("export const v = await Promise.resolve(1);")).toBeNull();
  });

  it("rejects syntax newer than Safari 16.4", () => {
    expect(checkSource("const r = /[\\p{L}--[a-z]]/v;")).toMatch(/flag/u);
  });
});
