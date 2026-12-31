import { describe, expect, it } from "vitest";
import {
  lockedWardReminder,
  neededWardChoiceReasons,
  readsLocked,
  wardChoiceAnswered,
  wardChoiceChecks,
  wardIsForOtherSex,
} from "@/components/ward-management/ward-choice-checks";
import { OTHER_SEX_WARD_REASONS, UNAUTHORISED_WARD_REASONS } from "@/components/ward-management/ward-clinical-reasons";
import { seedWardFlowState, wardFlowReducer } from "@/components/ward-management/ward-flow-reducer";
import type { WardFlowEvent } from "@/components/ward-management/ward-flow-events";
import type { Unit } from "@/components/ward-management/ward-model";
import { unitAuthorisation } from "@/components/ward-management/ward-authorisation";
import { allUnits, NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import { DOUBLE_RECORD_REFUSAL } from "@/components/ward-management/ward-double-record";
import { FIXTURE_HISTORY } from "./helpers/ward-referral-history";

/* Clinical sitting 26 Dec 2026: Q27b, Q27d, Q28c and P6. Synthetic records only. */
const base = allUnits().find((unit) => unit.cohort === "Adult")!;
const femaleOnly: Unit = { ...base, sexDesignation: "Female only" };
const man = { sex: "Male", gender: "Male", involuntaryBedNeeded: false } as const;

describe("a ward for the other sex (Q27b)", () => {
  it("warns and needs a listed reason, and never a ward for this person's own gender or a mixed ward", () => {
    expect(wardIsForOtherSex(femaleOnly, man)).toBe(true);
    expect(wardIsForOtherSex(femaleOnly, { sex: "Male", gender: "Female" })).toBe(false);
    expect(wardIsForOtherSex({ ...base, sexDesignation: "Undesignated" }, man)).toBe(false);
    const checks = wardChoiceChecks(femaleOnly, man);
    expect(checks.map((check) => check.title)).toEqual(["Female-only ward"]);
    expect(wardChoiceAnswered(checks, undefined)).toBe(false);
    expect(wardChoiceAnswered(checks, { otherSex: OTHER_SEX_WARD_REASONS[0] })).toBe(true);
    expect(neededWardChoiceReasons([], { otherSex: OTHER_SEX_WARD_REASONS[0] })).toBeUndefined();
  });

  it("is refused by the engine without a reason and kept with one", () => {
    const seed = seedWardFlowState();
    const state = {
      ...seed,
      units: seed.units.map((unit) => (unit.id === base.id ? { ...unit, ...femaleOnly } : unit)),
    };
    const send = (choiceReasons?: object) =>
      wardFlowReducer(state, {
        type: "RECEIVE_REFERRAL",
        role: "community",
        now: NOW_ANCHOR,
        ageBand: "Adult",
        destinations: [
          {
            kind: "psychiatric_ward",
            unitId: base.id,
            ...man,
            secureBedNeeded: false,
            highAcuityNursingNeeded: false,
            ...(choiceReasons ? { choiceReasons } : {}),
          },
        ],
        homeRegion: "Perth Metropolitan",
        suburb: { kind: "named", name: "Armadale" },
        source: "community",
        urgency: 2,
        originSiteCode: "RPH",
        transportNeeded: false,
        ...FIXTURE_HISTORY,
      } as WardFlowEvent);
    expect(send().rejections.length).toBe(state.rejections.length + 1);
    expect(send({ otherSex: "Typed words" }).rejections.length).toBe(state.rejections.length + 1);
    const sent = send({ otherSex: OTHER_SEX_WARD_REASONS[1] });
    expect(sent.rejections).toEqual(state.rejections);
    expect(sent.referrals.at(-1)!.destinations[0]!.destination).toMatchObject({
      choiceReasons: { otherSex: OTHER_SEX_WARD_REASONS[1] },
    });
  });
});

describe("a locked ward for a voluntary person (Q27d)", () => {
  it("reminds only, for a voluntary person only, and reads Locked on lists", () => {
    const real = allUnits().find((unit) => readsLocked({ legalStatus: "Voluntary" }, unit))!;
    expect(lockedWardReminder("Voluntary", real)).toBe(true);
    expect(lockedWardReminder("Involuntary inpatient", real)).toBe(false);
    expect(readsLocked({ legalStatus: "Involuntary inpatient", security: "Secure" }, real)).toBe(false);
    expect(wardChoiceChecks({ ...real, sexDesignation: "Undesignated" }, man)).toEqual([]);
  });
});

describe("a ward not on the register, for an involuntary person (P6)", () => {
  const unlisted: Unit = {
    ...allUnits().find((unit) => unitAuthorisation(unit) === "not_on_register")!,
    sexDesignation: "Undesignated",
  };
  const needs = { ...man, involuntaryBedNeeded: true };
  it("is off while the data is made up, and asks for a listed reason once the switch is on", () => {
    expect(wardChoiceChecks(unlisted, needs)).toEqual([]);
    const checks = wardChoiceChecks(unlisted, needs, true);
    expect(checks.map((check) => check.kind)).toEqual(["notAuthorised"]);
    expect(wardChoiceAnswered(checks, { notAuthorised: UNAUTHORISED_WARD_REASONS[0] })).toBe(true);
    expect(wardChoiceChecks(unlisted, man, true)).toEqual([]);
  });
});

describe("a possible double record (Q28c)", () => {
  it("asks once over every record, then adds after the check", () => {
    const seed = seedWardFlowState();
    const held = seed.patients.find((patient) => patient.dateOfBirth && patient.givenName && patient.familyName)!;
    const add = (extra: object) =>
      wardFlowReducer(seed, {
        type: "ADD_PATIENT",
        role: "coordinator",
        now: NOW_ANCHOR,
        umrn: "UM990001",
        givenName: held.givenName.toUpperCase(),
        familyName: held.familyName,
        dateOfBirth: held.dateOfBirth,
        ...extra,
      } as WardFlowEvent);
    const asked = add({});
    expect(asked.patients).toHaveLength(seed.patients.length);
    expect(asked.rejections.at(-1)?.reason).toBe(DOUBLE_RECORD_REFUSAL);
    expect(add({ doubleRecordChecked: true }).patients).toHaveLength(seed.patients.length + 1);
    expect(add({ dateOfBirth: "1901-01-01" }).patients).toHaveLength(seed.patients.length + 1);
  });
});
