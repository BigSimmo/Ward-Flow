import { describe, expect, it } from "vitest";

import {
  patientCareJourney,
  transferReceivingUnitId,
} from "@/components/ward-management/patients/patient-care-journey";
import { handoverPackModel, type HandoverPackInput } from "@/components/ward-management/patients/patient-handover-pack";
import { patientWhereWords } from "@/components/ward-management/patients/patient-now-where";
import { patientNextStep } from "@/components/ward-management/patients/patient-now-ward";
import { referralSafetyFacts } from "@/components/ward-management/patients/patient-referral-safety";
import type { PatientStatusContext } from "@/components/ward-management/patients/patient-status-card";
import { clearanceOutstandingWords } from "@/components/ward-management/referrals/referral-clearance-checks";
import type { TriageSignedRecord } from "@/components/ward-management/triage/triage-record";
import type { Admission } from "@/components/ward-management/ward-admissions";
import { MINUTES_PER_DAY } from "@/components/ward-management/ward-clock";
import type { Movement, Referral } from "@/components/ward-management/ward-model";
import {
  formEndWords,
  recordedFactSource,
  recordedRiskWords,
  referralLegalFact,
} from "@/components/ward-management/ward-recorded-facts";
import { triageFacts } from "@/components/ward-management/ward-triage-facts";
import { rulingsDemoOverlay } from "@/components/ward-management/ward-rulings-demo";

// Clinical sitting 26 Dec 2026, Q1 to Q3: say exactly what is known, with its source and date.
// Synthetic values only.
const dayZero = new Date("2026-12-26T00:00:00+08:00");
const movement = (over: Partial<Movement>) =>
  ({ id: "WF-SYN-1", openedAt: 0, stage: "handover_ready", legalStatus: "Involuntary inpatient", ...over }) as Movement;

describe("recorded facts in words (Q2 and Q3)", () => {
  it("keeps no record, nothing ticked and No known risks apart", () => {
    expect(recordedRiskWords(undefined)).toBe("Not recorded");
    expect(recordedRiskWords([], false)).toBe("None ticked on the referral");
    expect(recordedRiskWords([], true)).toBe("No known risks");
  });

  it("names the source and day, and leaves out a status nobody recorded", () => {
    expect(recordedFactSource(referralLegalFact("Form 1A", 600)!, dayZero)).toBe("From the referral, 26 Dec");
    expect(referralLegalFact("Not recorded", 600)).toBeUndefined();
    const { risk, legal } = triageFacts({ at: 600, legal: "nyr", riskFlags: [] } as unknown as TriageSignedRecord);
    expect(recordedFactSource(risk, dayZero)).toBe("From triage, 26 Dec");
    expect([risk.present, legal.present]).toEqual([false, false]);
  });

  it("reads the open referral only when no placement names one, never past a referral this desk cannot see", () => {
    const open = {
      id: "RF-SYN-1",
      raisedAt: 600,
      intake: { riskFlags: ["suicide"], legalStatus: "Form 1A", noKnownRisks: false },
    } as unknown as Referral;
    expect(referralSafetyFacts(undefined, undefined, open)).toMatchObject({ kind: "shown", riskFlags: ["suicide"] });
    expect(referralSafetyFacts(movement({ referralId: "RF-OTHER" }), undefined, open)).toEqual({ kind: "not_shared" });
  });
});

describe("the typed end of a form (MR-15)", () => {
  it("says ends, ended or that none was typed, and nothing with no form", () => {
    expect(formEndWords(movement({ legalForm: { code: "1A", dueAt: 900 } }), 600, dayZero)).toMatch(/^Ends /u);
    expect(formEndWords(movement({ legalForm: { code: "1A", dueAt: 300 } }), 600, dayZero)).toMatch(/^Ended /u);
    expect(formEndWords(movement({ legalForm: { code: "1A" } }), 600, dayZero)).toBe("No end time recorded");
    expect(formEndWords(movement({}), 600, dayZero)).toBeUndefined();
  });
});

describe("the page never reads as finished or ready when it is not", () => {
  const where = (over: Partial<Movement>) =>
    patientWhereWords({
      mode: "transit",
      isPhone: false,
      movement: movement(over),
      acceptingUnit: { name: "Synthetic Ward" },
      stayUnit: undefined,
      originName: "Synthetic ED",
      notActive: undefined,
    });

  it("does not say ready to go once no treatment order was made (MR-12)", () => {
    expect(where({})).toBe("Ready to go to Synthetic Ward");
    expect(where({ examination: { at: 1, outcome: "revoked" } as Movement["examination"] })).toBe(
      "No treatment order made · Synthetic ED",
    );
  });

  const stay = (over: Partial<Admission>) =>
    ({ id: "AD-SYN", state: "occupied", arrivedAt: 0, leftAt: null, blockReason: null, ...over }) as Admission;
  const step = (now: number, over: Partial<Admission>) =>
    patientNextStep(
      "ward",
      { admission: stay({ dischargeConfirmedAt: 10, ...over }), now, dayZero } as unknown as PatientStatusContext,
      { voluntary: true },
    );

  it("says a confirmed discharge date has passed by calendar day, never on the day (SA-27)", () => {
    expect(step(23 * 60, { expectedDischargeAt: 600 })?.title).toBe("Nothing due now");
    expect(step(MINUTES_PER_DAY + 5, { expectedDischargeAt: 600 })?.title).toBe("Discharge date has passed");
  });

  it("leads with a recorded hold-up (MR-24)", () => {
    const held = step(60, { expectedDischargeAt: 600, blockReason: "Awaiting accommodation" });
    expect(held?.title).toBe("Discharge held up");
    expect(held?.detail).toContain("Awaiting accommodation");
  });

  it("labels a move to another psychiatric ward Transferred, with the ward or not recorded (MR-24)", () => {
    const left = stay({ leftAt: 700, leavingDestination: "transferred-to-another-psychiatric-ward" });
    const end = (receivingWard?: string) =>
      patientCareJourney({ mode: "idle", stay: left, stayCurrent: false, receivingWard, day: () => "26 Dec" }).find(
        (item) => item.id === "discharge",
      );
    expect(end()).toMatchObject({ label: "Transferred", detail: "26 Dec, receiving ward not recorded" });
    expect(end("Synthetic Ward")?.detail).toBe("26 Dec, Synthetic Ward");
    expect(transferReceivingUnitId(left)).toBeUndefined();
  });
});

describe("facts the app already holds", () => {
  it("lists clearance items to follow or not done, never an unanswered one (R2-13-09)", () => {
    expect(clearanceOutstandingWords({ ecg: "to_follow", bloods: "done", drugScreen: "not_done" })).toBe(
      "ECG to follow, Urine drug screen not done",
    );
    expect(clearanceOutstandingWords({ bloods: "done" })).toBeUndefined();
  });

  it("prints No known risks and the attached chart, and keeps the story and diagnosis off paper (R2-13-10, D-562)", () => {
    const pack = handoverPackModel({
      movement: movement({ acceptedUnitId: "U-SYN" }),
      patient: { name: "Testperson, Alex", umrn: "UM100001", ageSex: "41, female" },
      riskFlags: [],
      noKnownRisks: true,
      referralMedicationChart: "attached",
      story: "Synthetic story",
      edContacts: [],
      careContacts: [],
      checklist: [],
      now: 700,
    } as unknown as HandoverPackInput);
    const value = (label: string) => pack.sections.flatMap((s) => s.rows).find((row) => row.label === label)?.value;
    expect(value("Risks")).toBe("No known risks");
    expect(value("Medication chart")).toBe("Attached to the referral");
    // Signed 31 Dec 2026 (D-563, R2-13-10): the free-text story and working diagnosis are not printed.
    expect(value("Patient story")).toBeUndefined();
    expect(value("Working diagnosis")).toBeUndefined();
    expect(JSON.stringify(pack)).not.toContain("Synthetic story");
  });

  it("gives each worked example the status its form goes with (REG-288)", () => {
    const forms = rulingsDemoOverlay(600).movements.filter((item) => item.id.startsWith("WF-RD09-1A"));
    expect(forms.length).toBeGreaterThan(0);
    for (const item of forms) expect(item.legalStatus).toBe("Referred for psychiatric examination");
  });
});
