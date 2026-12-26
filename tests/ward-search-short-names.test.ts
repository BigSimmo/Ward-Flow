import { describe, expect, it } from "vitest";
import { wardShortNames } from "@/components/ward-management/search/ward-short-names";
import { searchWardFlow } from "@/components/ward-management/search/ward-smart-search";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

/** Item 69 (18 Dec 2026): a ward is found by the short name its code gives; no suburb-to-hospital match. */
describe("ward short names", () => {
  it("come from the code: the site, then the first letter of each later word", () => {
    expect(wardShortNames({ id: "gry-older-adult", siteCode: "GRY" })).toEqual(["gry oa", "gryoa"]);
    expect(wardShortNames({ id: "rph-adult-secure", siteCode: "RPH" })).toEqual(["rph as", "rphas"]);
    expect(wardShortNames({ id: "bty-youth", siteCode: "BTY" })).toEqual([]);
  });

  it("find the ward in search", () => {
    const seed = seedWardFlowState();
    const find = (query: string) =>
      searchWardFlow({
        query,
        patients: seed.patients,
        movements: seed.movements,
        units: seed.units,
        referrals: seed.referrals,
        admissions: seed.admissions,
        now: NOW_ANCHOR,
      }).wards.map((result) => result.unit.id);
    expect(find("gry oa")).toContain("gry-older-adult");
    expect(find("GryOA")).toContain("gry-older-adult");
    expect(find("gry oa")).not.toContain("gry-adult-secure");
    expect(find("rph as")).toContain("rph-adult-secure");
  });

  it("finds a ward by its printed number, and never one of two wards as if it were the only one (R2-30-6)", () => {
    const seed = seedWardFlowState();
    const find = (query: string) =>
      searchWardFlow({
        query,
        patients: seed.patients,
        movements: seed.movements,
        units: seed.units,
        referrals: seed.referrals,
        admissions: seed.admissions,
        now: NOW_ANCHOR,
      });
    const printed = find("ward 4.2");
    expect(printed.wards.map((result) => result.unit.id)).toEqual(["fre-adult-open"]);
    // Only the ward's own lines, never a number that happens to hold the digits 42.
    for (const contact of printed.contacts) expect(JSON.stringify(contact.entry)).toContain("Ward 4.2");
    // "Freo" is a nickname, not a printed name: no ward, rather than one of the two as if it were the only one.
    expect(find("freo").wards).toEqual([]);
    expect(find("fremantle").wards.map((result) => result.unit.id)).toHaveLength(2);
    expect(find("freoa").wards.map((result) => result.unit.id)).toEqual(["fre-older-adult"]);
  });
});
