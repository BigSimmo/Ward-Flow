import { describe, expect, it } from "vitest";

import { deriveEdScreen } from "@/components/ward-management/ed/ed-screen-derivations";
import { buildCensus, type CensusRow } from "@/components/ward-management/search/patient-census";
import { patientStateOf } from "@/components/ward-management/search/patient-states";
import { DEFAULT_DUE_SOON_THRESHOLDS, MINUTES_PER_DAY, type Instant } from "@/components/ward-management/ward-clock";
import { isEdOriginJourney, isWaitingInEd, recordedEdDeparture } from "@/components/ward-management/ward-ed-presence";
import { seedWardFlowState, type WardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { legalFormNowWords } from "@/components/ward-management/ward-legal-form-progression";
import { classifyLegalStatus } from "@/components/ward-management/ward-legal-status";
import { LONG_WAIT_TEXT } from "@/components/ward-management/ward-operational-defaults";
import { resolveSubjectPatient } from "@/components/ward-management/ward-patient-resolver";
import { minutesInEdToDeparture } from "@/components/ward-management/ward-shared-figures";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import { durMinutes } from "@/components/wf";

/**
 * Review 20 Dec 2026 (ED desk, demo and live, Royal Perth ED): the ED board and Find (the Patients
 * census) disagreed about who is at RPH ED, how many waited over 24 hours, how long a person had been
 * in ED and what their legal status was. Every figure below is read through the selector each screen
 * calls, from the seeded synthetic workspace. Synthetic records only.
 */
const ED_ID = "rph-ed";
const DAY_ZERO = new Date("2026-10-01T00:00:00+08:00");
const noop = () => {};

function screens(state: WardFlowState, now: Instant) {
  const board = deriveEdScreen({
    movements: state.movements,
    units: state.units,
    referrals: state.referrals,
    registryPatients: state.patients,
    configuration: state.configuration,
    inboxSnoozes: state.inboxSnoozes,
    admissions: state.admissions,
    now,
    accessTarget: state.configuration.edAccessTargetMinutes,
    thisEdId: ED_ID,
    boardFilter: "all",
    patientQuery: "",
    patientSort: "longest",
    heroHighlight: null,
    selectedPatientId: null,
    arrivalPlanOpenFor: undefined,
    setSelectedPatientId: noop,
    setPhoneSheetFor: noop,
    setArrivalPlanOpenFor: noop,
    toggleBookTransport: noop,
    recordEdStep: noop,
  });
  const find = buildCensus({ ...state, now, thresholds: DEFAULT_DUE_SOON_THRESHOLDS, dayZero: DAY_ZERO });
  const resolveState = { patients: state.patients, referrals: state.referrals, movements: state.movements };
  const umrnOf = (subject: Parameters<typeof resolveSubjectPatient>[0]) =>
    resolveSubjectPatient(subject, resolveState).umrn;
  const nameOf = (subject: Parameters<typeof resolveSubjectPatient>[0]) =>
    resolveSubjectPatient(subject, resolveState).formalName;
  const rowOf = (key: string): CensusRow => {
    const row = find.rows.find((candidate) => candidate.key === key);
    if (!row) throw new Error(`Find has no row ${key}`);
    return row;
  };
  return { board, find, umrnOf, nameOf, rowOf };
}

describe("the ED board and Find agree about Royal Perth ED (review 20 Dec 2026)", () => {
  const state = seedWardFlowState();

  it("places at RPH ED exactly the people the RPH ED screen holds in the department", () => {
    const { board, find, umrnOf } = screens(state, NOW_ANCHOR);
    const onTheScreen = new Set([
      ...board.patients.filter(isWaitingInEd).map(umrnOf),
      ...board.sentForBed.map((sent) => sent.person.umrn),
      ...board.inbox.map(({ referral }) => umrnOf(referral)),
    ]);
    const atRphOnFind = new Set(find.rows.filter((row) => row.where === "RPH ED").map((row) => row.umrn));
    expect(onTheScreen.size).toBeGreaterThan(0);
    expect([...atRphOnFind].sort()).toEqual([...onTheScreen].sort());
  });

  it("lists a person waiting at RPH ED for a ward's answer with no journey on the RPH ED screen", () => {
    const { board, find } = screens(state, NOW_ANCHOR);
    const sentIds = new Set(board.sentForBed.map((sent) => sent.id));
    const referralRowsAtRph = find.rows.filter((row) => row.kind === "referral" && row.where === "RPH ED");
    const inboxIds = new Set(board.inbox.map(({ referral }) => referral.id));
    expect(referralRowsAtRph.length).toBeGreaterThan(0);
    for (const row of referralRowsAtRph) expect(sentIds.has(row.key) || inboxIds.has(row.key)).toBe(true);
    // Both read the wait from when the request was sent.
    for (const sent of board.sentForBed) {
      const row = find.rows.find((candidate) => candidate.key === sent.id);
      expect(row?.waitMinutes).toBe(sent.waitedMinutes);
    }
  });

  it("never places a person who has not arrived yet (an expect) at RPH ED or In ED, at any age", () => {
    const later = NOW_ANCHOR + 3 * MINUTES_PER_DAY;
    const { board, rowOf } = screens(state, later);
    expect(board.expects.length).toBeGreaterThan(0);
    for (const { referral } of board.expects) {
      const row = rowOf(referral.id);
      expect(row.where).not.toBe("RPH ED");
      expect(patientStateOf(row)).not.toBe("ed");
      // Waiting three days since the referral, but not in an ED, so not over 24 hours in ED.
      expect(row.longWait).toBe(false);
    }
  });

  it("counts the same people over 24 hours in ED on the board and on Find", () => {
    const later = NOW_ANCHOR + MINUTES_PER_DAY;
    const { board, find, nameOf } = screens(state, later);
    const boardOver = board.needsYouItems
      .filter((item) => item.kind === `Waiting ${LONG_WAIT_TEXT}`)
      .map((item) => item.person)
      .sort();
    const boardIds = new Set<string>(board.patients.map((movement) => movement.id));
    const findOver = find.rows
      .filter((row) => row.kind === "movement" && boardIds.has(row.key) && row.longWait)
      .map((row) => row.name)
      .sort();
    expect(boardOver.length).toBeGreaterThan(0);
    expect(findOver).toEqual(boardOver);
    // A person already in transit is on the board, never over 24 hours in ED on either screen.
    const inTransit = board.patients.filter((movement) => movement.stage === "moving");
    expect(inTransit.length).toBeGreaterThan(0);
    for (const movement of inTransit) {
      expect(find.rows.find((row) => row.key === movement.id)?.longWait).toBe(false);
      expect(boardOver).not.toContain(nameOf(movement));
    }
  });

  it("prints the board's own in-ED time on Find, stopped when the person left, and says in ED", () => {
    const later = NOW_ANCHOR + MINUTES_PER_DAY;
    const { board, rowOf } = screens(state, later);
    for (const movement of board.patients) {
      const minutes = minutesInEdToDeparture(movement, later);
      const row = rowOf(movement.id);
      if (minutes === undefined) {
        expect(row.waitMinutes).toBeNull();
        continue;
      }
      expect(row.waitMinutes).toBe(minutes);
      expect(row.timeText).toBe(durMinutes(minutes));
      expect(row.timeSub).toBe("in ED");
    }
    const departed = board.patients.find((movement) => recordedEdDeparture(movement) !== undefined);
    expect(departed).toBeDefined();
    // The clock stopped at the departure: a day later Find prints the same time.
    expect(rowOf(departed!.id).timeText).toBe(screens(state, NOW_ANCHOR).rowOf(departed!.id).timeText);
  });

  it("counts a community team's ED expect once it is recorded as arrived (RF-014)", () => {
    const later = NOW_ANCHOR + 2 * MINUTES_PER_DAY;
    const arrived: WardFlowState = {
      ...state,
      referrals: state.referrals.map((referral) =>
        referral.id === "RF-014" ? { ...referral, inDepartmentAt: NOW_ANCHOR - 60 } : referral,
      ),
    };
    const row = screens(arrived, later).rowOf("RF-014");
    expect(row.where).toBe("RPH ED");
    expect(patientStateOf(row)).toBe("ed");
    expect(row.longWait).toBe(true);
  });

  it("never says in ED on a community journey or ward transfer row (D-76)", () => {
    // The seed has no such journey with an arrival time, so turn a timed RPH ED journey into a
    // community journey (no ED) and another into a ward transfer, and read Find's rows for both.
    const timed = state.movements.filter(
      (movement) =>
        isEdOriginJourney(movement) &&
        movement.closure === undefined &&
        minutesInEdToDeparture(movement, NOW_ANCHOR) !== undefined,
    );
    expect(timed.length).toBeGreaterThan(1);
    const [community, transfer] = timed;
    const admissionId = state.admissions[0]?.id;
    expect(admissionId).toBeDefined();
    const changed: WardFlowState = {
      ...state,
      movements: state.movements.map((movement) =>
        movement.id === community!.id
          ? { ...movement, originEdId: undefined }
          : movement.id === transfer!.id
            ? { ...movement, sourceAdmissionId: admissionId }
            : movement,
      ),
    };
    const { find } = screens(changed, NOW_ANCHOR);
    for (const id of [community!.id, transfer!.id]) {
      const row = find.rows.find((candidate) => candidate.key === id);
      expect(row).toBeDefined();
      expect(row!.timeSub).not.toBe("in ED");
    }
  });

  it("reads one legal status: Find says Voluntary only where the board's form cell says None", () => {
    const { board, rowOf } = screens(state, NOW_ANCHOR);
    for (const movement of board.patients) {
      const row = rowOf(movement.id);
      const formWords = legalFormNowWords(movement);
      if (formWords !== undefined) {
        expect(row.legal).toBe(formWords);
        continue;
      }
      // CS-14: the board's Form cell reads "None" only for a recorded Voluntary status.
      const boardSaysNone = movement.legalStatus === "Voluntary";
      expect(row.legal === "Voluntary").toBe(boardSaysNone);
      expect(classifyLegalStatus(row.legal)).toBe(classifyLegalStatus(movement.legalStatus));
    }
  });
});
