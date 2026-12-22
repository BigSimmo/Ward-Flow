import { describe, expect, it } from "vitest";

import { readyBedsNow } from "../src/components/ward-management/ward-bed-states";
import type { WardFlowEvent } from "../src/components/ward-management/ward-flow-events";
import {
  seedWardFlowStateAt,
  wardFlowReducer,
  type WardFlowState,
} from "../src/components/ward-management/ward-flow-reducer";
import { NOW_ANCHOR } from "../src/components/ward-management/ward-sites";

/*
 * Q5 (D-330): "Record discharge" has an optional "Bed ready now" tick. Ticked, the freed bed is Ready
 * at once; unticked, it goes to "Being made ready" as before (D-179 item 8). Synthetic seed only.
 */
const NOW = NOW_ANCHOR;
const UNIT = "rph-adult-secure";

function send(state: WardFlowState, event: WardFlowEvent) {
  const next = wardFlowReducer(state, event);
  expect(next.rejections).toEqual(state.rejections);
  return next;
}

function leave(bedReadyNow: boolean) {
  const before = seedWardFlowStateAt(0);
  const admission = before.admissions.find((row) => row.unitId === UNIT && row.state === "occupied")!;
  expect(admission).toBeDefined();
  const after = send(before, {
    type: "RECORD_LEAVING",
    role: "ward",
    now: NOW,
    admissionId: admission.id,
    actingUnitId: UNIT,
    leavingDestination: "discharged-to-the-community",
    ...(bedReadyNow ? { bedReadyNow: true as const } : {}),
  });
  const release = after.bedReleases.find((row) => row.admissionId === admission.id && row.state === "discharged");
  return { before, after, admission, release };
}

function ready(state: WardFlowState) {
  const unit = state.units.find((row) => row.id === UNIT)!;
  return readyBedsNow(unit, state.admissions, state.bedReleases, [...state.movements, ...state.referrals]);
}

describe("Q5: Bed ready now on Record discharge", () => {
  it("unticked, the freed bed is Being made ready, as today", () => {
    const { before, after, release } = leave(false);
    expect(release?.preparing).toBe(true);
    expect(ready(after)).toBe(ready(before));
  });

  it("ticked, the freed bed is Ready at once: one more Ready bed", () => {
    const { before, after, release } = leave(true);
    expect(release?.preparing).toBe(false);
    expect(ready(after)).toBe(ready(before) + 1);
  });

  it("Undo of a ticked departure puts the stay and the Ready count back", () => {
    const { before, after, admission } = leave(true);
    const undone = send(after, {
      type: "UNDO_DEPARTURE",
      role: "ward",
      now: NOW,
      admissionId: admission.id,
      actingUnitId: UNIT,
    });
    expect(undone.admissions.find((row) => row.id === admission.id)?.state).toBe("occupied");
    expect(ready(undone)).toBe(ready(before));
  });
});
