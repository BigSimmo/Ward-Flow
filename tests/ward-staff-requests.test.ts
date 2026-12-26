// Feature 10 (Josh, 9 Nov 2026): "Staff needed". A ward logs that it needs more staff to meet current
// patient demand; every desk sees the open request until it is closed. It never changes a bed count.
import { describe, expect, it } from "vitest";

import {
  openStaffRequestFor,
  openStaffRequests,
  STAFF_REQUEST_SHIFT_TOLERANCE_MINUTES,
  staffRequestShiftStart,
  staffRequestReasonText,
  staffRequestTagText,
  type StaffRequestEvent,
} from "@/components/ward-management/staffing/staff-requests";
import { currentShiftStartInstant, shiftEndInstant } from "@/components/ward-management/ward-board-time-features";
import { validSharedCommand } from "../backend/ward-flow/command-schemas";
import { seedWardFlowState, wardFlowReducer, type WardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { isValidStoredWardFlowState } from "@/components/ward-management/ward-flow-storage-validation";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

const UNIT = "rph-adult-secure";
const ask = (extra: Partial<Extract<StaffRequestEvent, { type: "REQUEST_WARD_STAFF" }>> = {}): StaffRequestEvent => ({
  type: "REQUEST_WARD_STAFF",
  role: "ward",
  now: NOW_ANCHOR,
  unitId: UNIT,
  actingUnitId: UNIT,
  shift: "this_shift",
  count: 2,
  reasons: ["high_acuity", "constant_observation"],
  ...extra,
});
const close = (
  state: WardFlowState,
  extra: Partial<Extract<StaffRequestEvent, { type: "CLOSE_WARD_STAFF_REQUEST" }>> = {},
) => {
  const request = openStaffRequestFor(state.staffRequests, UNIT, NOW_ANCHOR)!;
  return wardFlowReducer(state, {
    type: "CLOSE_WARD_STAFF_REQUEST",
    role: "coordinator",
    now: NOW_ANCHOR + 10,
    requestId: request.id,
    unitId: UNIT,
    outcome: "arranged",
    ...extra,
  } as StaffRequestEvent);
};
const refused = (before: WardFlowState, after: WardFlowState) => after.rejections.length > before.rejections.length;

describe("staff needed requests", () => {
  const seed = seedWardFlowState();

  it("seeds one synthetic open request, and the seed passes the stored-state check", () => {
    // A15-27 (13 Nov 2026): the seeded request sits on a generic-label ward, never a real ward name.
    expect(openStaffRequests(seed, NOW_ANCHOR).map((record) => record.unitId)).toEqual(["rph-older-adult"]);
    expect(isValidStoredWardFlowState(JSON.parse(JSON.stringify(seed)))).toBe(true);
    // A stored request holding typed text is refused.
    const typed = JSON.parse(JSON.stringify(seed)) as WardFlowState;
    typed.staffRequests![0]!.reasons = ["Short two nurses" as never];
    expect(isValidStoredWardFlowState(typed)).toBe(false);
  });

  it("logs a request with chosen values only and changes no bed figure", () => {
    const state = wardFlowReducer(seed, ask());
    expect(refused(seed, state)).toBe(false);
    const record = openStaffRequestFor(state.staffRequests, UNIT, NOW_ANCHOR)!;
    expect(record).toMatchObject({ unitId: UNIT, count: 2, requestedBy: "ward", requestedAt: NOW_ANCHOR });
    // Reasons are kept in list order, whatever order they were tapped.
    expect(record.reasons).toEqual(["constant_observation", "high_acuity"]);
    expect(state.units).toBe(seed.units);
    expect(staffRequestTagText(record, NOW_ANCHOR)).toMatch(
      /^Staff requested \d{1,2}:\d{2} [ap]m · 2 · this shift · constant observation, high acuity$/,
    );
    expect(staffRequestReasonText({ reasons: ["staff_short"] })).toBe("staff short");
    expect(isValidStoredWardFlowState(JSON.parse(JSON.stringify(state)))).toBe(true);
  });

  it("keeps one open request per ward per shift: asking again updates it", () => {
    const once = wardFlowReducer(seed, ask());
    const twice = wardFlowReducer(once, ask({ count: 4, reasons: ["other"], now: NOW_ANCHOR + 5 }));
    const open = openStaffRequests(twice, NOW_ANCHOR + 5).filter((record) => record.unitId === UNIT);
    expect(open).toHaveLength(1);
    expect(open[0]).toMatchObject({ count: 4, reasons: ["other"], updatedAt: NOW_ANCHOR + 5 });
    // The next shift is a separate request.
    const next = wardFlowReducer(twice, ask({ shift: "next_shift" }));
    expect(openStaffRequests(next, NOW_ANCHOR).filter((record) => record.unitId === UNIT)).toHaveLength(2);
  });

  it("refuses a missing reason, an off-list value, an unknown ward and another ward's claim", () => {
    for (const event of [
      ask({ reasons: [] }),
      ask({ reasons: ["typed" as never] }),
      ask({ count: 7 as never }),
      ask({ shift: "tomorrow" as never }),
      ask({ unitId: "no-such-ward", actingUnitId: "no-such-ward" }),
      ask({ actingUnitId: "scgh-adult-open" }),
    ])
      expect(refused(seed, wardFlowReducer(seed, event))).toBe(true);
    // The executive changes nothing.
    expect(refused(seed, wardFlowReducer(seed, ask({ role: "executive" })))).toBe(true);
  });

  it("closes as arranged by the coordinator, and the request leaves the open list", () => {
    const asked = wardFlowReducer(seed, ask());
    const closed = close(asked);
    expect(refused(asked, closed)).toBe(false);
    expect(openStaffRequestFor(closed.staffRequests, UNIT, NOW_ANCHOR + 10)).toBeUndefined();
    expect(closed.staffRequests!.find((record) => record.unitId === UNIT)).toMatchObject({
      outcome: "arranged",
      closedBy: "coordinator",
      closedAt: NOW_ANCHOR + 10,
    });
    expect(isValidStoredWardFlowState(JSON.parse(JSON.stringify(closed)))).toBe(true);
    // Closing twice is refused.
    const id = closed.staffRequests!.find((record) => record.unitId === UNIT)!.id;
    const again = wardFlowReducer(closed, {
      type: "CLOSE_WARD_STAFF_REQUEST",
      role: "coordinator",
      now: NOW_ANCHOR + 11,
      requestId: id,
      unitId: UNIT,
      outcome: "arranged",
    });
    expect(refused(closed, again)).toBe(true);
  });

  it("lets the ward withdraw its own request but not mark it arranged", () => {
    const asked = wardFlowReducer(seed, ask());
    expect(refused(asked, close(asked, { role: "ward", actingUnitId: UNIT, outcome: "arranged" }))).toBe(true);
    expect(refused(asked, close(asked, { role: "ward", actingUnitId: UNIT, outcome: "withdrawn" }))).toBe(false);
    expect(refused(asked, close(asked, { unitId: "scgh-adult-open" }))).toBe(true);
  });

  it("drops a request from the open list once its shift has ended", () => {
    const asked = wardFlowReducer(seed, ask());
    const record = openStaffRequestFor(asked.staffRequests, UNIT, NOW_ANCHOR)!;
    const end = shiftEndInstant(record.shiftStartAt);
    expect(openStaffRequestFor(asked.staffRequests, UNIT, end - 1)).toBeDefined();
    expect(openStaffRequestFor(asked.staffRequests, UNIT, end)).toBeUndefined();
  });

  it("keeps Next shift when the shared save lands just after the shift changes", () => {
    const boundary = shiftEndInstant(NOW_ANCHOR);
    const pressedAt = boundary - 1;
    const savedAt = boundary + 1;
    const startOf = (state: WardFlowState) =>
      state.staffRequests!.filter((record) => record.unitId === UNIT).at(-1)!.shiftStartAt;
    const chosen = staffRequestShiftStart("next_shift", pressedAt);
    const kept = wardFlowReducer(seed, ask({ shift: "next_shift", now: savedAt, shiftStartAt: chosen }));
    expect(refused(seed, kept)).toBe(false);
    expect(startOf(kept)).toBe(chosen);
    // Without the desk's choice, the server's later clock reads the following shift (the old bug).
    expect(startOf(wardFlowReducer(seed, ask({ shift: "next_shift", now: savedAt })))).toBe(
      staffRequestShiftStart("next_shift", savedAt),
    );
  });

  it("refuses This shift when the shared save lands after that shift has ended (D-158)", () => {
    const boundary = shiftEndInstant(NOW_ANCHOR);
    const pressedAt = boundary - 1;
    const savedAt = boundary + 1;
    const chosen = staffRequestShiftStart("this_shift", pressedAt);
    const after = wardFlowReducer(seed, ask({ shift: "this_shift", now: savedAt, shiftStartAt: chosen }));
    expect(refused(seed, after)).toBe(true);
    expect(after.staffRequests?.filter((record) => record.unitId === UNIT) ?? []).toHaveLength(0);
    expect(after.rejections.at(-1)?.reason).toBe("This shift has already ended. Choose this shift or next shift again");
    // A This shift that is still open at save is accepted, including a press just before the end.
    const before = wardFlowReducer(seed, ask({ shift: "this_shift", now: pressedAt, shiftStartAt: chosen }));
    expect(refused(seed, before)).toBe(false);
    expect(before.staffRequests!.filter((record) => record.unitId === UNIT).at(-1)!.shiftStartAt).toBe(chosen);
    expect(staffRequestShiftStart("this_shift", pressedAt)).toBe(currentShiftStartInstant(NOW_ANCHOR));
  });

  it("falls back to the shift at now when the sent shift start is not the chosen shift's", () => {
    const boundary = shiftEndInstant(NOW_ANCHOR);
    const savedAt = boundary + STAFF_REQUEST_SHIFT_TOLERANCE_MINUTES + 1;
    const startOf = (state: WardFlowState) =>
      state.staffRequests!.filter((record) => record.unitId === UNIT).at(-1)!.shiftStartAt;
    const atNow = staffRequestShiftStart("this_shift", savedAt);
    // A far-off time, the other shift's start and a bad number.
    for (const shiftStartAt of [NOW_ANCHOR + 10_000, staffRequestShiftStart("next_shift", savedAt), Number.NaN]) {
      expect(startOf(wardFlowReducer(seed, ask({ now: savedAt, shiftStartAt })))).toBe(atNow);
    }
  });

  it("refuses an ended This shift even when the save lands after the tolerance (#1633, #1636)", () => {
    const boundary = shiftEndInstant(NOW_ANCHOR);
    const chosen = staffRequestShiftStart("this_shift", boundary - 1);
    for (const savedAt of [boundary + 1, boundary + STAFF_REQUEST_SHIFT_TOLERANCE_MINUTES + 1, boundary + 60]) {
      const after = wardFlowReducer(seed, ask({ shift: "this_shift", now: savedAt, shiftStartAt: chosen }));
      expect(refused(seed, after)).toBe(true);
      expect(after.rejections.at(-1)?.reason).toBe(
        "This shift has already ended. Choose this shift or next shift again",
      );
    }
    // Next shift across the same boundary, and an omitted choice, are unchanged.
    const savedAt = boundary + STAFF_REQUEST_SHIFT_TOLERANCE_MINUTES + 1;
    expect(refused(seed, wardFlowReducer(seed, ask({ shift: "this_shift", now: savedAt })))).toBe(false);
    expect(
      refused(
        seed,
        wardFlowReducer(
          seed,
          ask({
            shift: "next_shift",
            now: boundary + 1,
            shiftStartAt: staffRequestShiftStart("next_shift", boundary - 1),
          }),
        ),
      ),
    ).toBe(false);
  });

  it("lets the shared command carry the chosen shift start as a number only", () => {
    const command = { ...ask(), shiftStartAt: currentShiftStartInstant(NOW_ANCHOR) };
    expect(validSharedCommand(command)).toBe(true);
    expect(validSharedCommand(ask())).toBe(true);
    expect(validSharedCommand({ ...command, shiftStartAt: "07:00" })).toBe(false);
  });
});
