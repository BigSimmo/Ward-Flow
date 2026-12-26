import { describe, expect, it } from "vitest";

import { wardClinicalRows } from "@/components/ward-management/bed-meeting/tv-clinical-derivations";
import { absenceSummaryItems } from "@/components/ward-management/bed-meeting/tv-clinical-views";
import { notBackFromLeaveLine } from "@/components/ward-management/board/ward-daily-sheet-model";
import { leaveShiftTiles } from "@/components/ward-management/board/ward-board-leave-tiles";
import { buildOccupants, buildTiles } from "@/components/ward-management/board/ward-board-model";
import { leaveTrackerRows } from "@/components/ward-management/leave/leave-tracker";
import { nightMovementChanges } from "@/components/ward-management/night-movement-changes";
import { patientStateTag } from "@/components/ward-management/patients/patient-glance";
import { downtimePack } from "@/components/ward-management/reports/downtime-pack";
import { buildCensus } from "@/components/ward-management/search/patient-census";
import { answerQuestion } from "@/components/ward-management/search/search-answers";
import { projectExecutiveReportingFoundation } from "@/components/ward-management/statistics/executive-statistics-projector";
import { journeyStages } from "@/components/ward-management/statistics/statistics-journey-view";
import { rosterStatus } from "@/components/ward-management/statistics/statistics-ward-phone";
import { splitAbsences, voluntaryAbsenceIds } from "@/components/ward-management/ward-absence-words";
import { wardPlaceLookup } from "@/components/ward-management/ward-access-places";
import { demoDayZero, dueSoonThresholdsOf } from "@/components/ward-management/ward-clock";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import type { LeaveBed } from "@/components/ward-management/ward-model";
import { staySignOffAloneReason } from "@/components/ward-management/ward-sign-off-alone";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

/**
 * D-493 item 1 on every screen (NEW-2): a recorded absence reads "Not back from leave", amber, only
 * for a patient recorded Voluntary. On an order, or with no status recorded (D-332), it stays "Absent
 * without leave", red. The counts split in two and still add up. Synthetic seed only.
 */
const NOW = NOW_ANCHOR;
const ABSENT = "Absent without leave";
const NOT_BACK = "Not back from leave";

function world() {
  const seed = seedWardFlowState();
  const free = seed.admissions.filter(
    (stay) =>
      stay.state === "occupied" &&
      stay.awayAtEmergencyDepartmentSince === null &&
      stay.patientId &&
      seed.patients.some((patient) => patient.id === stay.patientId) &&
      !seed.leaveBeds.some((bed) => bed.admissionId === stay.id),
  );
  const unitId = free.map((stay) => stay.unitId).find((id) => free.filter((stay) => stay.unitId === id).length >= 3)!;
  const [voluntary, onOrder, unknown] = free.filter((stay) => stay.unitId === unitId);
  const stays = { voluntary: voluntary!, onOrder: onOrder!, unknown: unknown! };
  const status = new Map<string, string | undefined>([
    [stays.voluntary.patientId!, "Voluntary"],
    [stays.onOrder.patientId!, "Involuntary inpatient"],
    [stays.unknown.patientId!, undefined],
  ]);
  const ids = new Set(Object.values(stays).map((stay) => stay.id));
  // Only these three are away, and only the patient record holds a legal status for them.
  const leaveBeds: LeaveBed[] = Object.values(stays).map((stay) => ({
    id: `leave-${stay.id}`,
    unitId,
    admissionId: stay.id,
    expectedReturn: NOW - 60,
    confirmedAt: NOW - 300,
    confirmedBy: "Ward",
    absentWithoutLeave: { since: NOW - 30, steps: [] },
  }));
  const state = {
    ...seed,
    leaveBeds,
    admissions: seed.admissions.map((stay) =>
      ids.has(stay.id) ? { ...stay, movementId: null, plannedLegalStatus: undefined } : stay,
    ),
    movements: seed.movements.filter(
      (movement) => !ids.has(movement.admissionId ?? "") && !status.has(movement.patientId ?? ""),
    ),
    referrals: seed.referrals.filter((referral) => !status.has(referral.patientId ?? "")),
    patients: seed.patients.map((patient) =>
      status.has(patient.id) ? { ...patient, legalStatus: status.get(patient.id) } : patient,
    ),
  } as typeof seed;
  const unit = state.units.find((candidate) => candidate.id === unitId)!;
  return { state, unit, stays, voluntaryIds: voluntaryAbsenceIds(leaveBeds, state) };
}

const { state, unit, stays, voluntaryIds } = world();
const each = <T>(read: (stayId: string) => T) => ({
  voluntary: read(stays.voluntary.id),
  onOrder: read(stays.onOrder.id),
  unknown: read(stays.unknown.id),
});
const WORDS = { voluntary: NOT_BACK, onOrder: ABSENT, unknown: ABSENT };
const TONES = { voluntary: "warning", onOrder: "danger", unknown: "danger" };

describe("a voluntary patient's absence is never called absent without leave (D-493 item 1)", () => {
  it("only a recorded Voluntary counts, and with no source at all the stronger count stays", () => {
    expect([...voluntaryIds]).toEqual([stays.voluntary.id]);
    expect(splitAbsences(state.leaveBeds, state)).toEqual({ absent: 2, notBack: 1 });
    expect(splitAbsences(state.leaveBeds, undefined)).toEqual({ absent: 3, notBack: 0 });
  });

  it("patient search words each row, and still finds all three as absent", () => {
    const census = buildCensus({
      ...state,
      now: NOW,
      thresholds: dueSoonThresholdsOf(state.configuration),
      dayZero: demoDayZero(new Date("2026-10-19T00:00:00Z")),
    });
    expect(each((id) => census.rows.find((row) => row.key === `adm:${id}`)?.where)).toEqual(WORDS);
    expect(answerQuestion("awol", census)?.rows).toHaveLength(3);
  });

  it("the board tile, person panel and Before handover band", () => {
    const tiles = buildTiles(unit, state.admissions, state.bedReleases, NOW, {
      leaveBeds: state.leaveBeds,
      voluntaryIds,
    });
    const occupants = buildOccupants(unit, state.admissions, NOW, state.leaveBeds, voluntaryIds);
    const marked = { voluntary: true, onOrder: undefined, unknown: undefined };
    expect(
      each((id) => {
        const tile = tiles.find((candidate) => candidate.key === id);
        return tile?.kind === "occupied" && tile.absentWithoutLeave ? tile.absenceVoluntary : "missing";
      }),
    ).toEqual(marked);
    expect(each((id) => occupants.find((person) => person.key === id)?.absenceVoluntary)).toEqual(marked);
    const band = leaveShiftTiles(unit, state.leaveBeds, NOW, {
      subjectOf: (id) => id,
      onOrder: (id) => id !== stays.voluntary.id,
      voluntaryIds,
    });
    const item = (id: string) => band.first.find((tile) => tile.selectableKey === id);
    expect(each((id) => item(id)?.label)).toEqual(WORDS);
    expect(each((id) => item(id)?.tone)).toEqual({ voluntary: "warn", onOrder: "danger", unknown: "danger" });
  });

  it("activity and the handover digest read the same change lines", () => {
    const moves = nightMovementChanges({ ...state, voluntaryIds }, NOW - 60, NOW).filter(
      (move) => move.kind === "absence",
    );
    const move = (id: string) => moves.find((candidate) => candidate.admissionId === id);
    expect(each((id) => move(id)?.text)).toEqual({
      voluntary: `not back from leave, ${unit.name}`,
      onOrder: `absent without leave from ${unit.name}`,
      unknown: `absent without leave from ${unit.name}`,
    });
    expect(each((id) => move(id)?.voluntary)).toEqual({ voluntary: true, onOrder: undefined, unknown: undefined });
  });

  it("the Leave row keeps all three, amber only for the voluntary patient", () => {
    const rows = leaveTrackerRows(state, NOW, () => true);
    const row = (id: string) => rows.find((candidate) => candidate.admission?.id === id);
    expect(each((id) => row(id)?.statusWords)).toEqual(WORDS);
    expect(each((id) => row(id)?.statusTone)).toEqual(TONES);
    expect(each((id) => row(id)?.status)).toEqual({ voluntary: "absent", onOrder: "absent", unknown: "absent" });
  });

  it("the TV rows, their handover groups and their two counts", () => {
    const rows = wardClinicalRows({ ...state, unit, now: NOW, nameOf: (subject) => subject.id });
    const row = (id: string) => rows.find((candidate) => candidate.key === id);
    expect(each((id) => row(id)?.whereabouts?.text.split(" since ")[0])).toEqual(WORDS);
    expect(each((id) => row(id)?.whereabouts?.tone)).toEqual(TONES);
    expect(each((id) => row(id)?.attention[0]?.group)).toEqual({
      voluntary: "not-back",
      onOrder: "missing",
      unknown: "missing",
    });
    expect(absenceSummaryItems(rows).map((item) => [item.label, item.value])).toEqual([
      ["absent without leave", 2],
      ["not back from leave", 1],
    ]);
  });

  it("the roster, outage pack, group sign-off and patient tag", () => {
    expect(each((id) => rosterStatus({ id, state: "occupied" }, state.leaveBeds, voluntaryIds))).toEqual(WORDS);
    const pack = downtimePack({ ...state, bedUnits: [unit], now: NOW, identify: () => "Synthetic person" });
    const lines = pack.wards[0]!.absentWithoutLeave!;
    expect(lines).toHaveLength(3);
    expect(lines.filter((line) => line.voluntary).map((line) => line.admissionId)).toEqual([stays.voluntary.id]);
    expect(
      each((id) => staySignOffAloneReason(state, { admissionId: id, expectedAt: NOW + 60 }, NOW)?.split(",")[0]),
    ).toEqual(WORDS);
    const tag = (voluntary: boolean) => patientStateTag({ mode: "awol", communityActive: false, voluntary }).tone;
    expect([tag(true), tag(false)]).toEqual(["warning", "danger"]);
  });

  it("the sheet's Not back from leave line adds the voluntary absence and nobody else", () => {
    expect(notBackFromLeaveLine(state.leaveBeds, unit.id, NOW, voluntaryIds)).toMatch(
      /^1 person, marked absent since .+\. No return recorded\.$/u,
    );
    const late = { ...state.leaveBeds[1]!, absentWithoutLeave: undefined };
    expect(notBackFromLeaveLine([state.leaveBeds[0]!, late], unit.id, NOW, voluntaryIds)).toMatch(
      /^2 people: 1 due back .+ as typed by the ward, 1 marked absent since .+\. No return recorded\.$/u,
    );
  });

  it("Statistics shows two counts that add up to everyone absent", () => {
    const breakdown = journeyStages({ ...state, now: NOW }).find((stage) => stage.id === "ward")!.breakdown;
    const part = (label: string) => breakdown.find((row) => row.label === label);
    expect(part(ABSENT)).toMatchObject({ value: 2, tone: "danger" });
    expect(part(NOT_BACK)).toMatchObject({ value: 1, tone: "warning" });
  });

  it("the executive view splits them too, and never prints a small count", () => {
    const report = projectExecutiveReportingFoundation(
      state,
      { role: "executive", scope: { kind: "statewide" } },
      {
        now: NOW,
        dayZero: "2026-10-24T00:00:00.000Z",
        startedAt: "2026-10-24T00:00:00.000Z",
        places: wardPlaceLookup(state.units),
      },
    );
    const { breakdown } = report.journey.find((stage) => stage.id === "ward")!;
    for (const label of [ABSENT, NOT_BACK]) {
      const figure = breakdown.find((row) => row.label === label)!.figure;
      expect(figure.kind === "count" ? figure.count.kind : figure.kind, label).toMatch(/^(small|withheld)$/u);
    }
  });
});
