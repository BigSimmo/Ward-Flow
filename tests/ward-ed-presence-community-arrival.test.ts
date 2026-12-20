import { describe, expect, it } from "vitest";
import { referralPersonInEd } from "@/components/ward-management/ward-ed-presence";

describe("referralPersonInEd community-sourced referrals", () => {
  const base = { originSiteCode: "FSH-ED" as const, inDepartmentAt: undefined, triagedAt: undefined };
  it("excludes a community referral with no recorded arrival", () => {
    expect(referralPersonInEd({ ...base, source: "community" })).toBe(false);
  });
  it("includes a community-sourced referral once arrival is recorded", () => {
    expect(referralPersonInEd({ ...base, source: "community", inDepartmentAt: 1000 })).toBe(true);
  });
  it("still excludes a CMHT-origin referral with no arrival", () => {
    expect(referralPersonInEd({ ...base, originSiteCode: "Armadale CMHT" as never, source: "community" })).toBe(false);
  });
});
