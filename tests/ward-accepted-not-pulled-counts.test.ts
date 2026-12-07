import { describe, expect, it } from "vitest";

import {
  acceptedInEdAt,
  acceptedInEdOfService,
  acceptedNotPulled,
  acceptedNotPulledInEd,
  acceptedNotPulledNote,
  type AcceptedAwaitingPull,
} from "@/components/ward-management/referrals/accepted-awaiting-pull";
import { waitingInEds } from "@/components/ward-management/ward-shared-figures";
import { NOW_ANCHOR, siteByCode } from "@/components/ward-management/ward-sites";
import type { Referral } from "@/components/ward-management/ward-model";

const ED_SITE = "RPH";
const item = (source: Referral["source"], originSiteCode: string, movementId?: string): AcceptedAwaitingPull =>
  ({
    referral: { source, originSiteCode } as Referral,
    unitId: "u",
    unitName: "Ward",
    startsJourney: true,
    ...(movementId ? { movementId } : {}),
  }) as AcceptedAwaitingPull;

describe("FLOW-1: accepted, bed not pulled, counts", () => {
  const items = [
    item("ed_medical", ED_SITE),
    item("ambulance", ED_SITE),
    item("community", "RPH"),
    item("ed_medical", ED_SITE, "MOV-1"),
  ];

  it("leaves out released-pull journeys, which are already open movements", () => {
    expect(acceptedNotPulled(items)).toHaveLength(3);
  });

  it("counts only people in an emergency department for Waiting in ED", () => {
    const inEd = acceptedNotPulledInEd(items);
    expect(inEd).toHaveLength(2);
    expect(acceptedInEdAt(inEd, ED_SITE)).toBe(2);
    expect(acceptedInEdAt(inEd, "FSH")).toBe(0);
    expect(acceptedInEdOfService(inEd, siteByCode(ED_SITE)!.service)).toBe(2);
  });

  it("adds them to Waiting in ED, by service, and keeps the services adding up", () => {
    const base = waitingInEds([], NOW_ANCHOR);
    const withAccepted = waitingInEds([], NOW_ANCHOR, items);
    expect(withAccepted.total).toBe(base.total + 2);
    expect([...withAccepted.byService.values()].reduce((a, b) => a + b, 0)).toBe(withAccepted.total);
  });

  it("words the note", () => {
    expect(acceptedNotPulledNote(1)).toBe("Includes 1 accepted, bed not pulled; pull the bed from Home.");
  });
});
