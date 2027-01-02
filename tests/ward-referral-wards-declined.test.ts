import { describe, expect, it } from "vitest";

import { wardsAlreadyDeclined } from "@/components/ward-management/referrals/referral-wards-declined";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import type { Movement, Referral, ReferralAddressing } from "@/components/ward-management/ward-model";

/** D-812: the referral form marks wards that already declined this person's open bed request. Synthetic data only. */
const BASE = seedWardFlowState();
const PERSON = BASE.patients[0]!.id;

const arm = (unitId: string, extra: Partial<ReferralAddressing> = {}): ReferralAddressing => ({
  destination: {
    kind: "psychiatric_ward",
    unitId,
    sex: "Female",
    gender: "Female",
    secureBedNeeded: false,
    involuntaryBedNeeded: false,
    highAcuityNursingNeeded: false,
  },
  state: "queued",
  ...extra,
});
const declined = (unitId: string, decidedAt: number) => arm(unitId, { state: "declined", decidedAt });
const referral = (destinations: ReferralAddressing[], extra: Partial<Referral> = {}): Referral => ({
  ...BASE.referrals[0]!,
  id: "RF-DECLINED",
  patientId: PERSON,
  raisedAt: 100,
  closedAfterDeclines: undefined,
  destinations,
  ...extra,
});
const journey = (extra: object = {}) =>
  ({
    ...BASE.movements[0]!,
    referralId: "RF-DECLINED",
    closure: undefined,
    waitlistedUnitIds: [],
    referredUnitIds: [],
    declines: [],
    ...extra,
  }) as unknown as Movement;
const marks = (referrals: Referral[], movement: Movement | undefined = journey()) =>
  Object.fromEntries(wardsAlreadyDeclined(movement, referrals));

describe("wards that already declined this person's open request", () => {
  it("marks each ward that declined, and not one still to answer", () => {
    expect(marks([referral([declined("a", 120), arm("b")])])).toEqual({ a: 120 });
  });

  it("never reads another referral of the same person, or anything with no open journey", () => {
    expect(marks([referral([declined("a", 120)], { id: "RF-2" })])).toEqual({});
    expect(wardsAlreadyDeclined(undefined, [referral([declined("a", 120)])]).size).toBe(0);
  });

  it("leaves out an earlier search a ward accepted or a person closed", () => {
    expect(marks([referral([declined("a", 120), arm("b", { state: "accepted", decidedAt: 130 })])])).toEqual({});
    expect(
      marks([referral([declined("a", 120)], { closedAfterDeclines: { at: 140 } as Referral["closedAfterDeclines"] })]),
    ).toEqual({});
  });

  it("drops the mark once the ward is asked again", () => {
    const asked = journey({ declines: [{ unitId: "a", at: 120, reason: "Clinical needs cannot be met" }] });
    expect(marks([referral([arm("a")], { raisedAt: 160 })], asked)).toEqual({});
    expect(marks([], journey({ declines: asked.declines, referredUnitIds: ["a"] }))).toEqual({});
  });

  it("reads an open ED movement's declines, and not a closed one's", () => {
    const declines = [{ unitId: "c", at: 200, reason: "Clinical needs cannot be met" }];
    expect(marks([], journey({ declines }))).toEqual({ c: 200 });
    expect(marks([], journey({ declines, closure: { at: 210 } }))).toEqual({});
  });
});
