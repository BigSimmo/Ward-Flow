import { describe, expect, it } from "vitest";
import {
  JURISDICTION_LABEL,
  JURISDICTION_TIME_ZONE,
  MENTAL_HEALTH_ACT_FULL_NAME,
  MENTAL_HEALTH_ACT_LABEL,
} from "@/components/ward-management/ward-jurisdiction";
import { JURISDICTION_LABEL as SITES_LABEL } from "@/components/ward-management/ward-sites";
import { WARD_TIME_ZONE } from "@/lib/ward-time-zone";

// Admin audit (1 Dec 2026): the jurisdiction's constants have one home, with the wording unchanged.
describe("jurisdiction config", () => {
  it("exports the values the screens already showed", () => {
    expect(JURISDICTION_LABEL).toBe("WA");
    expect(JURISDICTION_TIME_ZONE).toBe("Australia/Perth");
    expect(MENTAL_HEALTH_ACT_LABEL).toBe("Mental Health Act");
    expect(MENTAL_HEALTH_ACT_FULL_NAME).toBe("Mental Health Act 2014");
  });
  it("keeps the older import paths working and the zone single-sourced", () => {
    expect(SITES_LABEL).toBe(JURISDICTION_LABEL);
    expect(JURISDICTION_TIME_ZONE).toBe(WARD_TIME_ZONE);
  });
});
