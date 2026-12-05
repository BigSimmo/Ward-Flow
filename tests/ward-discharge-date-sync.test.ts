import { describe, expect, it } from "vitest";
import {
  seedWardFlowState,
  wardFlowReducer,
  type WardFlowState,
} from "../src/components/ward-management/ward-flow-reducer";
import { BED_PREPARATION_NOTES, BED_RELEASE_BLOCKERS } from "../src/components/ward-management/ward-change-reasons";
import type { BedRelease } from "../src/components/ward-management/ward-model";
import { NOW_ANCHOR } from "../src/components/ward-management/ward-sites";
import { derivedBedReleases } from "../src/components/ward-management/ward-discharge-dates";

const ORIGINAL_DATE = NOW_ANCHOR + 60;
const MOVED_DATE = NOW_ANCHOR + 3 * 1440;

function fixture(releaseState: "expected" | "confirmed" = "expected") {
  const seed = seedWardFlowState();
  const stay = {
    ...seed.admissions[0],
    id: "AD-DATE-SYNC",
    state: "occupied" as const,
    expectedDischargeAt: ORIGINAL_DATE,
    dischargeDateMoves: 2,
    dischargeDateSetAt: NOW_ANCHOR - 20,
    dischargeDateSetBy: "Ward manager" as const,
  };
  const release: BedRelease = {
    id: "WR-DATE-SYNC",
    admissionId: stay.id,
    unitId: stay.unitId,
    state: releaseState,
    expectedAt: ORIGINAL_DATE,
    confirmedAt: NOW_ANCHOR - 30,
    confirmedBy: "Ward manager",
    waitingOn: null,
    blocker: BED_RELEASE_BLOCKERS[0],
    blockedBy: "Ward manager",
    preparing: true,
    preparationNote: BED_PREPARATION_NOTES[0] ?? null,
  };
  const historical: BedRelease = { ...release, id: "WR-DATE-HISTORY", state: "discharged" };
  const unrelated: BedRelease = { ...release, id: "WR-DATE-OTHER", admissionId: "AD-DATE-OTHER" };
  const state: WardFlowState = { ...seed, admissions: [stay], bedReleases: [release, historical, unrelated] };
  return { state, stay, release, historical, unrelated };
}

describe("pending bed releases follow an edited stay discharge date", () => {
  it.each([
    ["expected", "ward"],
    ["confirmed", "ward"],
    ["expected", "coordinator"],
    ["confirmed", "coordinator"],
  ] as const)("moves a %s release for a %s edit while retaining confirmation provenance", (stage, role) => {
    const { state, stay, release, historical, unrelated } = fixture(stage);
    const changed = wardFlowReducer(state, {
      type: "UPDATE_EXPECTED_DISCHARGE",
      role,
      now: NOW_ANCHOR,
      admissionId: stay.id,
      ...(role === "ward" ? { actingUnitId: stay.unitId } : {}),
      expectedDischargeAt: MOVED_DATE,
    });

    expect(changed.rejections).toEqual(state.rejections);
    expect(changed.admissions[0]).toEqual({
      ...stay,
      expectedDischargeAt: MOVED_DATE,
      dischargeDateMoves: 3,
      dischargeDateSetAt: NOW_ANCHOR,
      dischargeDateSetBy: role === "ward" ? "Nurse in charge" : null,
      // Feature 6: a stay saved before trails existed starts its trail at its earlier date.
      dischargeDateTrail: {
        firstExpectedAt: stay.expectedDischargeAt,
        revisions: [{ at: NOW_ANCHOR, previousExpectedAt: stay.expectedDischargeAt, expectedAt: MOVED_DATE }],
      },
    });
    expect(changed.bedReleases[0]).toEqual({ ...release, expectedAt: MOVED_DATE });
    expect(changed.bedReleases[1]).toBe(historical);
    expect(changed.bedReleases[2]).toBe(unrelated);
    expect(changed.units).toBe(state.units);
    expect(changed.leaveBeds).toBe(state.leaveBeds);
    expect(changed.movements).toBe(state.movements);
    expect(state.admissions[0]).toBe(stay);
    expect(state.bedReleases[0]).toBe(release);
  });

  it("repairs a stale linked release when the existing stay date is saved again, without adding a date move", () => {
    const { state, stay, release } = fixture();
    state.bedReleases[0] = { ...release, expectedAt: ORIGINAL_DATE - 1440 };
    const changed = wardFlowReducer(state, {
      type: "UPDATE_EXPECTED_DISCHARGE",
      role: "ward",
      now: NOW_ANCHOR,
      actingUnitId: stay.unitId,
      admissionId: stay.id,
      expectedDischargeAt: ORIGINAL_DATE,
    });

    expect(changed.rejections).toEqual(state.rejections);
    expect(changed.bedReleases[0]).toEqual(release);
    expect(changed.admissions[0].dischargeDateMoves).toBe(stay.dischargeDateMoves);
  });

  it.each([NaN, Infinity, -Infinity])("refuses invalid date %s before changing either record", (date) => {
    const { state, stay } = fixture();
    const changed = wardFlowReducer(state, {
      type: "UPDATE_EXPECTED_DISCHARGE",
      role: "ward",
      now: NOW_ANCHOR,
      actingUnitId: stay.unitId,
      admissionId: stay.id,
      expectedDischargeAt: date,
    });
    expect(changed.rejections).toHaveLength(state.rejections.length + 1);
    expect(changed.admissions).toBe(state.admissions);
    expect(changed.bedReleases).toBe(state.bedReleases);
    expect(changed.units).toBe(state.units);
  });

  it.each(["other-ward", undefined])("refuses an unscoped ward edit (%s) atomically", (actingUnitId) => {
    const { state, stay } = fixture();
    const changed = wardFlowReducer(state, {
      type: "UPDATE_EXPECTED_DISCHARGE",
      role: "ward",
      now: NOW_ANCHOR,
      actingUnitId,
      admissionId: stay.id,
      expectedDischargeAt: MOVED_DATE,
    });
    expect(changed.rejections).toHaveLength(state.rejections.length + 1);
    expect(changed.admissions).toBe(state.admissions);
    expect(changed.bedReleases).toBe(state.bedReleases);
  });

  it("refuses a departed stay without changing its historical release", () => {
    const { state, stay } = fixture();
    state.admissions[0] = { ...stay, state: "departed" };
    const changed = wardFlowReducer(state, {
      type: "UPDATE_EXPECTED_DISCHARGE",
      role: "coordinator",
      now: NOW_ANCHOR,
      admissionId: stay.id,
      expectedDischargeAt: MOVED_DATE,
    });
    expect(changed.rejections).toHaveLength(state.rejections.length + 1);
    expect(changed.admissions).toBe(state.admissions);
    expect(changed.bedReleases).toBe(state.bedReleases);
  });
});

describe("a recorded discharge date creates the expected release when none exists (A3)", () => {
  const later = NOW_ANCHOR + 2 * 1440;

  it("adds one expected release, blank waitingOn, never confirmed, and the forecast counts it", () => {
    const { state, stay } = fixture();
    // No discharge decision recorded: the plan is "expected", never "confirmed" (owner ruling 2026-08-29).
    const bare: WardFlowState = {
      ...state,
      admissions: [{ ...stay, dischargeConfirmedAt: null, dischargeConfirmedBy: null }],
      bedReleases: [],
    };
    const changed = wardFlowReducer(bare, {
      type: "UPDATE_EXPECTED_DISCHARGE",
      role: "ward",
      now: NOW_ANCHOR,
      admissionId: stay.id,
      actingUnitId: stay.unitId,
      expectedDischargeAt: later,
    });
    const created = changed.bedReleases.filter((release) => release.admissionId === stay.id);
    expect(created).toHaveLength(1);
    expect(created[0]).toMatchObject({ state: "expected", expectedAt: later, waitingOn: null, preparing: false });
    // Moving the date again refreshes that one release; it never adds a second.
    const moved = wardFlowReducer(changed, {
      type: "UPDATE_EXPECTED_DISCHARGE",
      role: "ward",
      now: NOW_ANCHOR,
      admissionId: stay.id,
      actingUnitId: stay.unitId,
      expectedDischargeAt: later + 60,
    });
    const after = moved.bedReleases.filter((release) => release.admissionId === stay.id);
    expect(after).toHaveLength(1);
    expect(after[0]!.expectedAt).toBe(later + 60);
  });

  it("a stay already discharged keeps its history and gets no new release", () => {
    const { state, stay, historical } = fixture();
    const only: WardFlowState = { ...state, bedReleases: [historical] };
    const changed = wardFlowReducer(only, {
      type: "UPDATE_EXPECTED_DISCHARGE",
      role: "ward",
      now: NOW_ANCHOR,
      admissionId: stay.id,
      actingUnitId: stay.unitId,
      expectedDischargeAt: later,
    });
    // The one pending release is created beside the completed one, which keeps its own date.
    expect(changed.bedReleases.find((release) => release.id === historical.id)!.expectedAt).toBe(ORIGINAL_DATE);
    expect(changed.bedReleases.filter((release) => release.state !== "discharged")).toHaveLength(1);
  });

  it("counts each expected release once: a stay with a seeded release gets no second, and the board's own derivation is separate", () => {
    const seed = seedWardFlowState();
    const pending = (state: WardFlowState, admissionId: string) =>
      state.bedReleases.filter((release) => release.admissionId === admissionId && release.state !== "discharged");
    // One seeded stay that already has a pending release, and one occupied stay with a date but none.
    const withRelease = seed.admissions.find((stay) => pending(seed, stay.id).length === 1)!;
    const without = seed.admissions.find(
      (stay) => stay.state === "occupied" && stay.expectedDischargeAt !== null && pending(seed, stay.id).length === 0,
    );
    const total = (state: WardFlowState) =>
      state.bedReleases.filter((release) => release.state !== "discharged").length;
    const move = (state: WardFlowState, stay: typeof withRelease, at: number) =>
      wardFlowReducer(state, {
        type: "UPDATE_EXPECTED_DISCHARGE",
        role: "coordinator",
        now: NOW_ANCHOR,
        admissionId: stay.id,
        expectedDischargeAt: at,
      });
    const moved = move(seed, withRelease, later);
    expect(pending(moved, withRelease.id)).toHaveLength(1);
    expect(total(moved)).toBe(total(seed));
    if (without) {
      const created = move(seed, without, later);
      expect(pending(created, without.id)).toHaveLength(1);
      expect(total(created)).toBe(total(seed) + 1);
      expect(
        total(
          move(
            created,
            created.admissions.find((stay) => stay.id === without.id)!,
            later + 60,
          ),
        ),
      ).toBe(total(created));
    }
    // The board derives its own releases from the stays alone: one forward release per stay.
    const derived = derivedBedReleases(moved.admissions, NOW_ANCHOR);
    expect(derived.filter((release) => release.admissionId === withRelease.id)).toHaveLength(1);
  });
});
