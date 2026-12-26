import { afterEach, describe, expect, it, vi } from "vitest";
import {
  safeScreenReturn,
  authorisedScreenReturn,
  rememberScreenReturn,
  takeScreenReturn,
} from "../src/components/ward-management/ward-screen-return";
import type { PlaceLookup } from "../src/components/ward-management/ward-role-access";

const places: PlaceLookup = {
  unitSiteCode: () => undefined,
  unitService: () => undefined,
  edSiteCode: () => undefined,
  edService: () => undefined,
  teamSlug: () => "synthetic-team",
};
describe("safe sign-in return", () => {
  it("keeps a screen but strips queries, hashes and all record addresses", () => {
    expect(safeScreenReturn("/bedchart/alerts?person=SYNTHETIC_PRIVATE_SENTINEL#row")).toBe("/bedchart/alerts");
    for (const path of [
      "https://foreign.invalid/bedchart",
      "//foreign.invalid/bedchart",
      "/bedchart/patients/private",
      "/bedchart/movements/private",
      "/bedchart/ed/%2fprivate",
      "/bedchart/unknown",
    ])
      expect(safeScreenReturn(path)).toBeUndefined();
  });
  it("rechecks the destination against the newly authenticated desk", () => {
    const access = { role: "ward" as const, scope: { kind: "ward" as const, unitIds: ["synthetic-ward"] } };
    expect(authorisedScreenReturn("/bedchart/capacity", access, places)).toBe("/bedchart/ward/synthetic-ward");
    expect(authorisedScreenReturn("/bedchart/ward/other-ward", access, places)).toBe("/bedchart/ward/synthetic-ward");
  });
});

describe("remembered sign-out return", () => {
  afterEach(() => vi.unstubAllGlobals());
  function storage(refuseWrites = false) {
    const data = new Map<string, string>();
    return {
      data,
      getItem: (key: string) => data.get(key) ?? null,
      setItem: (key: string, value: string) => {
        if (refuseWrites) throw new Error("Synthetic quota denial");
        data.set(key, value);
      },
      removeItem: (key: string) => void data.delete(key),
    };
  }
  it("does not bring back a return that its session storage no longer holds", () => {
    const held = storage();
    vi.stubGlobal("sessionStorage", held);
    rememberScreenReturn("/bedchart/alerts");
    held.data.clear();
    expect(takeScreenReturn()).toBeUndefined();
  });
  it("reopens the page for the same account only; anyone else starts at home (REG-298)", () => {
    vi.stubGlobal("sessionStorage", storage());
    rememberScreenReturn("/bedchart/alerts", "account-a");
    expect(takeScreenReturn("account-a")).toBe("/bedchart/alerts");
    rememberScreenReturn("/bedchart/alerts", "account-a");
    expect(takeScreenReturn("account-b")).toBe("/bedchart");
    expect(takeScreenReturn("account-a")).toBeUndefined();
  });
  it("keeps the return in memory only when storage could not hold it, and gives it once", () => {
    vi.stubGlobal("sessionStorage", storage(true));
    rememberScreenReturn("/bedchart/alerts?person=SYNTHETIC#row");
    expect(takeScreenReturn()).toBe("/bedchart/alerts");
    expect(takeScreenReturn()).toBeUndefined();
  });
});
