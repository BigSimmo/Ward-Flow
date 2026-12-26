import { describe, expect, it } from "vitest";

import { homeCatchment } from "@/components/ward-management/referrals/referral-home-catchment";
import { wardIsLocal } from "@/components/ward-management/ward-local";
import { allUnits, byNetworkOrder, siteByCode } from "@/components/ward-management/ward-sites";

/** REG-131 (Josh, 26 Dec 2026): one ward order everywhere, and "Local" as a mark, never an order. */
describe("the one ward order", () => {
  it("is the network's own order, metro before country, with an unknown ward last", () => {
    const ids = allUnits().map((unit) => unit.id);
    const shuffled = [{ id: "not-a-ward" }, ...allUnits().toReversed()];
    expect(shuffled.sort(byNetworkOrder).map((unit) => unit.id)).toEqual([...ids, "not-a-ward"]);
    const services = allUnits().map((unit) => siteByCode(unit.siteCode)?.service ?? "");
    const lastMetro = services.findLastIndex((service) => service.endsWith(" Metro"));
    expect(services.indexOf("WACHS")).toBeGreaterThan(lastMetro);
  });
});

describe("the Local mark", () => {
  it("marks a country ward by home region only", () => {
    expect(wardIsLocal("BRM", { region: "Kimberley" })).toBe(true);
    expect(wardIsLocal("ALB", { region: "Kimberley", service: "WACHS" })).toBe(false);
    expect(wardIsLocal("ALB", { service: "WACHS" })).toBe(false);
  });

  it("marks metro wards by the catchment's health service, and none when nothing is recorded", () => {
    const metro = siteByCode("RPH")!;
    expect(wardIsLocal(metro.code, { region: "Perth Metropolitan", service: "East Metro" })).toBe(true);
    expect(wardIsLocal(metro.code, { region: "Perth Metropolitan", service: "North Metro" })).toBe(false);
    expect(wardIsLocal(metro.code, { region: "Perth Metropolitan" })).toBe(false);
    expect(wardIsLocal(metro.code, {})).toBe(false);
  });

  it("takes a service from a confirmed catchment, and none when the catchment is not known", () => {
    const referral = (catchment: object) =>
      ({ suburb: { kind: "named", name: "Perth" }, intake: { catchment } }) as unknown as Parameters<
        typeof homeCatchment
      >[1];
    expect(homeCatchment("Peel", referral({ confirmed: true, service: "South Metro" }))).toEqual({
      region: "Peel",
      service: "South Metro",
    });
    expect(homeCatchment(undefined, referral({ notKnown: true }))).toEqual({});
    expect(homeCatchment(undefined, undefined)).toEqual({});
  });
});
