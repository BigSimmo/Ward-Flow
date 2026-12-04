import { describe, expect, it } from "vitest";
import { browserBelowFloor } from "@/components/ward-management/shell/ward-browser-floor";

const modern = {
  cssSupports: () => true,
  regexLookbehind: true,
  userAgent: "Mozilla/5.0 Chrome/131.0 Safari/537.36",
};

describe("browserBelowFloor", () => {
  it("accepts a current browser", () => expect(browserBelowFloor(modern)).toBe(false));
  it("flags a browser without color-mix (before Chrome and Edge 111)", () =>
    expect(browserBelowFloor({ ...modern, cssSupports: () => false })).toBe(true));
  it("flags a browser without CSS.supports", () =>
    expect(browserBelowFloor({ ...modern, cssSupports: undefined })).toBe(true));
  it("flags a browser without regex look-behind (before Safari 16.4)", () =>
    expect(browserBelowFloor({ ...modern, regexLookbehind: false })).toBe(true));
  it("flags Firefox below 128 and accepts 128", () => {
    expect(browserBelowFloor({ ...modern, userAgent: "Mozilla/5.0 Gecko/20100101 Firefox/127.0" })).toBe(true);
    expect(browserBelowFloor({ ...modern, userAgent: "Mozilla/5.0 Gecko/20100101 Firefox/128.0" })).toBe(false);
  });
});
