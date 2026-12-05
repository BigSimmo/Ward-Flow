// Engine audit item 4 (MECH-8, 1 Dec 2026): the same create sent from two tabs makes one record.
// Synthetic data only.
import { describe, expect, it } from "vitest";

import type { WardFlowEvent } from "../src/components/ward-management/ward-flow-events";
import { seedWardFlowState, wardFlowReducer } from "../src/components/ward-management/ward-flow-reducer";

const NOW = 642;
const UNIT = "scgh-adult-open";

const send = (state: ReturnType<typeof seedWardFlowState>, event: WardFlowEvent) => wardFlowReducer(state, event);

describe("a create sent twice is one record", () => {
  it("hand-over: the same hand-over twice is one waiting hand-over", () => {
    const demo = seedWardFlowState();
    const stay = demo.admissions.find((admission) => admission.state === "occupied")!;
    const seed = { ...demo, carerCallbacks: [], handedItems: [] };
    const withCallback = send(seed, {
      type: "RECORD_CARER_CALLBACK",
      role: "ward",
      now: NOW,
      admissionId: stay.id,
      bestAfter: NOW + 60,
      actingUnitId: stay.unitId,
    });
    const item = { kind: "callback", callbackId: withCallback.carerCallbacks![0]!.id } as const;
    const hand = (now: number): WardFlowEvent => ({
      type: "HAND_OVER_ITEM",
      role: "ward",
      now,
      item,
      toRole: "coordinator",
      actingUnitId: stay.unitId,
    });
    const first = send(withCallback, hand(NOW + 5));
    const second = send(first, hand(NOW + 6));
    expect(first.handedItems).toHaveLength(1);
    expect(second.handedItems).toHaveLength(1);
    expect(second.rejections).toEqual(first.rejections);
  });

  it("planned admission: the same initials-only booking twice is one booking", () => {
    const booking: WardFlowEvent = {
      type: "BOOK_PLANNED_ADMISSION",
      role: "coordinator",
      now: NOW,
      initials: "AB",
      sex: "Female",
      gender: "Female",
      reason: "respite",
      unitId: UNIT,
      expectedArrivalAt: NOW + 10,
      expectedStayDays: 7,
      legalStatus: "Voluntary",
      ageBand: "Adult",
      calendarDate: "2026-11-02",
    };
    const first = send(seedWardFlowState(), booking);
    expect(first.rejections).toEqual(seedWardFlowState().rejections);
    const before = first.plannedAdmissions.length;
    const second = send(first, { ...booking, now: NOW + 1 });
    expect(second.plannedAdmissions).toHaveLength(before);
    // A different arrival time is a different booking, still allowed.
    const other = send(second, { ...booking, now: NOW + 1, expectedArrivalAt: NOW + 30 });
    expect(other.plannedAdmissions).toHaveLength(before + 1);
    const distinct = send(second, { ...booking, now: NOW + 1, gender: "Non-binary" });
    expect(distinct.plannedAdmissions).toHaveLength(before + 1);
    expect(distinct.plannedAdmissions.at(-1)?.gender).toBe("Non-binary");
    // The same details booked later, or by another desk, are a distinct booking and are kept.
    expect(send(first, { ...booking, now: NOW + 5 }).plannedAdmissions).toHaveLength(before + 1);
    expect(
      send(first, { ...booking, now: NOW + 1, role: "ward", actingUnitId: UNIT } as WardFlowEvent).plannedAdmissions
        .length,
    ).toBe(before + 1);
  });

  it("signed triage: the identical sign-off within two minutes is one record; a later one records", () => {
    const seed = seedWardFlowState();
    const sign = (now: number): WardFlowEvent => ({
      type: "RECORD_TRIAGE_SIGNED",
      role: "ward",
      now,
      patientId: seed.patients[0]!.id,
      urgency: "C",
      outcome: "Accepted",
      legal: "cto",
      review: "72h",
      riskFlags: ["violence.now.intent"],
      problems: ["suicidal"],
      actions: ["police"],
      venue: "ed",
      referralType: "self",
    });
    const first = send(seed, sign(NOW));
    const second = send(first, sign(NOW + 1));
    expect(first.triages).toHaveLength((seed.triages ?? []).length + 1);
    expect(second.triages).toHaveLength(first.triages!.length);
    const later = send(second, sign(NOW + 30));
    expect(later.triages).toHaveLength(first.triages!.length + 1);
  });

  it("broadcast alert: the identical dispatch within two minutes is one alert", () => {
    const dispatch = (now: number, title = "Statewide capacity alert"): WardFlowEvent => ({
      type: "DISPATCH_BROADCAST_ALERT",
      role: "coordinator",
      now,
      title,
      message: "All units please review discharge candidates.",
      severity: "critical",
      criticalReason: "Synthetic reason",
      category: "capacity_gridlock",
      targetScope: "all",
      targetScopeLabel: "All units",
      durationMinutes: 240,
      dispatchedByName: "State Bed Desk",
    });
    const first = send(seedWardFlowState(), dispatch(NOW));
    const second = send(first, dispatch(NOW + 1));
    expect(first.broadcastAlerts).toHaveLength(1);
    expect(second.broadcastAlerts).toHaveLength(1);
    expect(second.broadcastSequence).toBe(first.broadcastSequence);
    // A different message is a different alert.
    expect(send(second, dispatch(NOW + 1, "Another alert")).broadcastAlerts).toHaveLength(2);
    // A changed expiry or Critical reason is a new submission, not a retry.
    expect(send(second, { ...dispatch(NOW + 1), durationMinutes: 60 } as WardFlowEvent).broadcastAlerts).toHaveLength(
      2,
    );
    expect(
      send(second, { ...dispatch(NOW + 1), criticalReason: "Other synthetic reason" } as WardFlowEvent).broadcastAlerts,
    ).toHaveLength(2);
  });
});
