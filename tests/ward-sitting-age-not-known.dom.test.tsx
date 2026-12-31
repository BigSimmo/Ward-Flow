import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ReferralConfirmSafetyFacts } from "@/components/ward-management/referrals/ward-referral-confirm-facts";
import type { WardReferralDrawerState } from "@/components/ward-management/referrals/use-ward-referral-drawer-state";
import { referralEligibility } from "@/components/ward-management/ward-eligibility";
import type { WardFlowEvent } from "@/components/ward-management/ward-flow-events";
import { seedWardFlowState, wardFlowReducer } from "@/components/ward-management/ward-flow-reducer";
import { AGE_NOT_KNOWN } from "@/components/ward-management/ward-model-vocabulary";
import { cohortOffered, journeyCohort } from "@/components/ward-management/ward-referrals";
import { allUnits, NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import { FIXTURE_HISTORY } from "./helpers/ward-referral-history";

/* Clinical sitting 26 Dec 2026: Q28b (age not known) and DA-054 (the final check's safety facts). */
const adult = allUnits().find((unit) => unit.cohort === "Adult")!;
const youth = allUnits().find((unit) => unit.cohort === "Youth")!;
const send = (extra: object) =>
  wardFlowReducer(seedWardFlowState(), {
    type: "RECEIVE_REFERRAL",
    role: "community",
    now: NOW_ANCHOR,
    ageBand: AGE_NOT_KNOWN,
    destinations: [
      {
        kind: "psychiatric_ward",
        unitId: adult.id,
        sex: "Female",
        gender: "Female",
        secureBedNeeded: false,
        involuntaryBedNeeded: false,
        highAcuityNursingNeeded: false,
      },
    ],
    homeRegion: "Perth Metropolitan",
    suburb: { kind: "named", name: "Armadale" },
    source: "community",
    urgency: 2,
    originSiteCode: "RPH",
    transportNeeded: false,
    ...FIXTURE_HISTORY,
    ...extra,
  } as WardFlowEvent);

describe("an unidentified person whose age is not known (Q28b)", () => {
  it("offers every age group's wards and never guesses one", () => {
    expect(cohortOffered(adult, AGE_NOT_KNOWN)).toBe(true);
    expect(cohortOffered(youth, AGE_NOT_KNOWN)).toBe(true);
    expect(cohortOffered(youth, "Adult")).toBe(false);
    expect(journeyCohort(AGE_NOT_KNOWN, youth)).toBe("Youth");
    expect(journeyCohort("Adult", youth)).toBe("Adult");
  });

  it("is refused for a person whose record is known", () => {
    const seed = seedWardFlowState();
    const known = send({ patientId: seed.patients[0]!.id });
    expect(known.rejections.length).toBe(seed.rejections.length + 1);
  });

  it("is kept in those words, and a ward can accept with no reason (D-562 item 6)", () => {
    const seed = seedWardFlowState();
    const sent = send({});
    expect(sent.rejections).toEqual(seed.rejections);
    const referral = sent.referrals.at(-1)!;
    expect(referral.ageBand).toBe(AGE_NOT_KNOWN);
    const accepted = wardFlowReducer(sent, {
      type: "ACCEPT_REFERRAL",
      role: "ward",
      now: NOW_ANCHOR + 5,
      referralId: referral.id,
      destinationKind: "psychiatric_ward",
      unitId: adult.id,
      actingUnitId: adult.id,
    } as WardFlowEvent);
    expect(accepted.rejections).toEqual(seed.rejections);
    expect(accepted.referrals.at(-1)!.destinations[0]!.state).toBe("accepted");
    expect(accepted.referrals.at(-1)!.ageBand).toBe(AGE_NOT_KNOWN);
    const ward = sent.referrals.at(-1)!.destinations[0]!.destination;
    if (ward.kind !== "psychiatric_ward") throw new Error("ward referral expected");
    for (const unit of [adult, youth]) {
      const age = referralEligibility(referral, ward, unit, NOW_ANCHOR).gates.find((gate) => gate.gate === "age")!;
      expect(age).toMatchObject({ pass: true, info: true, need: true });
      expect(age.detail).toMatch(/^Check age/);
    }
  });
});

describe("the final check's safety facts (DA-054)", () => {
  const drawer = {
    patientRecord: { id: "PT-T01" },
    currentPatient: { name: "Synthetic, Person", umrn: "UM990002", dob: "1980-02-03" },
    unidentifiedName: "",
    riskFlags: {},
    recordedFlags: [],
    legalStatus: "",
    liveMovement: undefined,
    documentation: { medical: "" },
    clearance: { label: "" },
  };
  it("names the UMRN and date of birth, and says when a fact is not recorded", () => {
    render(<ReferralConfirmSafetyFacts s={drawer as unknown as WardReferralDrawerState} />);
    expect(screen.getByText("UM990002")).toBeVisible();
    expect(screen.getByText(/Born .*1980/)).toBeVisible();
    for (const label of ["Risk", "Legal status", "Observation level", "Clearance"])
      expect(screen.getByText(label).nextElementSibling).toHaveTextContent("Not recorded");
  });
});
