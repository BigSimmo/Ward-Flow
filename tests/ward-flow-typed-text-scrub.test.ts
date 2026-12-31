import { describe, expect, it, vi } from "vitest";

import {
  seedWardFlowState,
  seedWardFlowStateAt,
  wardFlowReducer,
  type WardFlowState,
} from "@/components/ward-management/ward-flow-reducer";
import { WARD_SCENARIOS } from "@/components/ward-management/ward-scenarios";
import { WARD_FLOW_TYPED_TEXT_EVENT_TYPES } from "@/components/ward-management/ward-flow-persistence-classification";
import { isValidStoredWardFlowState } from "@/components/ward-management/ward-flow-storage-validation";
import { TYPED_TEXT_NOT_KEPT, typedTextOf } from "@/components/ward-management/ward-flow-typed-text-ledger";
import {
  deviceCopyFromEvents,
  redactTypedTextForDevice,
  scrubTypedTextFields,
} from "@/components/ward-management/ward-flow-typed-text-scrub";
import { isOwnFieldName } from "@/components/ward-management/ward-flow-own-words";
import type { WardFlowEvent } from "@/components/ward-management/ward-flow-events";
import { tryReadDemoState } from "@/components/ward-management/ward-flow-demo-restore";
import { WARD_FLOW_STORED_STATE_VERSION } from "@/components/ward-management/ward-flow-demo-storage-constants";
import { isValidSharedWardFlowState } from "@/components/ward-management/ward-shared-state-validation";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import { TYPED_TEXT_FIXTURES } from "./helpers/ward-typed-text-fixtures";
import { FIXTURE_HISTORY } from "./helpers/ward-referral-history";

/*
 * Josh, 21 Oct 2026 (fix plan item 2, option A): a session holding typed text keeps saving everything
 * else, and typed fields read "Typed text not kept on this device" after a refresh. Every typed-text
 * event is dispatched here with marker text in every typed field, and the device copy is searched.
 */

const worlds = (offsetMinutes = 0) => WARD_SCENARIOS.map((scenario) => seedWardFlowStateAt(offsetMinutes, scenario));

const seededWorlds = worlds();
const cachedWorlds = () => seededWorlds;

function stored(value: unknown): string {
  return JSON.stringify(value);
}

function after(fixture: (typeof TYPED_TEXT_FIXTURES)[number]): WardFlowState {
  const { before, event } = fixture.build(seedWardFlowState());
  return wardFlowReducer(before, event);
}

/** Restore cannot hold these with a placeholder in place: its fence checks their shape. */
// A9-07 (Josh, 13 Nov 2026): a typed date of birth is now held as the placeholder, so none stops.
const STOPS_SAVING = new Set<string>([]);

/** Records whose typed fields the restore fence accepts only as the placeholder (D-72). */
const PLACEHOLDER_ONLY = new Set(["RECORD_REPATRIATION", "RECORD_SUPPORT_NOTIFICATION"]);

describe("device copy of a session holding typed text", () => {
  it("has a marker fixture for every typed-text event type, so a new one cannot skip this guard", () => {
    const covered = new Set(TYPED_TEXT_FIXTURES.map((fixture) => fixture.type));
    expect([...WARD_FLOW_TYPED_TEXT_EVENT_TYPES].filter((type) => !covered.has(type))).toEqual([]);
  });

  describe.each(TYPED_TEXT_FIXTURES.map((fixture) => [fixture.label, fixture] as const))("%s", (_label, fixture) => {
    it("the typed fields alone remove every marker, as for a world loaded from a file", () => {
      const next = after(fixture);
      if (PLACEHOLDER_ONLY.has(fixture.type)) {
        // The typed words themselves never pass the restore fence, from a save or a scenario file.
        expect(isValidStoredWardFlowState(JSON.parse(stored({ ...next, rejections: [] })))).toBe(false);
      }
      const scrubbed = stored(scrubTypedTextFields(next, worlds, true));
      for (const marker of fixture.markers) expect(scrubbed).not.toContain(marker);
    });

    it("the ledger reads every marker the event carried", () => {
      const { event } = fixture.build(seedWardFlowState());
      const ledger = typedTextOf(event);
      expect(ledger).not.toBeNull();
      for (const marker of fixture.markers) expect(ledger).toContain(marker);
    });

    it("writes a copy with no marker and only placeholders changed, or stops saving where restore could not hold it", () => {
      const next = after(fixture);
      const { event } = fixture.build(seedWardFlowState());
      const copy = redactTypedTextForDevice(next, typedTextOf(event) ?? [], worlds);
      const group = fixture.label.split(" ")[0];
      if (STOPS_SAVING.has(group)) {
        expect(copy).toBeNull();
        return;
      }
      expect(copy).not.toBeNull();
      const json = stored(copy);
      for (const marker of fixture.markers) expect(json).not.toContain(marker);
      expect(json).toContain(TYPED_TEXT_NOT_KEPT);
      expect(isValidStoredWardFlowState(copy)).toBe(true);
      // Everything that is not a placeholder is exactly what the live world holds.
      const live = JSON.parse(stored({ ...next, rejections: [] }));
      const compare = (kept: unknown, real: unknown, path: string): void => {
        if (kept === TYPED_TEXT_NOT_KEPT) return;
        if (kept && typeof kept === "object") {
          // A referral intake the fence cannot hold with placeholders is left out whole, and its
          // optional typed times and chart contents go (`keepHoldableIntakes`).
          const dropped = new Set(["intake", "expectedAt", "estimatedAt", "expectedArrival", "base64"]);
          const realKeys = Object.keys(real as object).filter((key) => key in kept || !dropped.has(key));
          expect(Object.keys(kept), path).toEqual(realKeys);
          for (const [key, value] of Object.entries(kept))
            compare(value, (real as Record<string, unknown>)[key], `${path}.${key}`);
          return;
        }
        expect(kept, path).toEqual(real);
      };
      compare(copy, live, "state");
    });
  });

  // REG-37: a common typed word that is also one of the app's own code words stopped the demo saving.
  it("keeps saving when a typed word is also the app's own, and still removes it where it was typed", () => {
    for (const word of ["unit", "reason", "record", "type", "contact", "John"])
      for (const fixture of TYPED_TEXT_FIXTURES)
        expect(
          redactTypedTextForDevice(after(fixture), [word], cachedWorlds),
          `${word}, ${fixture.label}`,
        ).not.toBeNull();
    const seed = seedWardFlowState();
    const blocked = {
      ...seed,
      movements: seed.movements.map((row, i) => (i === 0 ? { ...row, blocker: "unit" } : row)),
    };
    expect(redactTypedTextForDevice(blocked, ["unit"], cachedWorlds)?.movements[0]?.blocker).toBe(TYPED_TEXT_NOT_KEPT);
  }, 120_000);

  it("knows every field name a typed-text event adds, so a new one cannot stop the demo saving", () => {
    const names = (value: unknown, found: Set<string>): Set<string> => {
      if (Array.isArray(value)) value.forEach((entry) => names(entry, found));
      else if (value && typeof value === "object")
        for (const [key, entry] of Object.entries(value)) names(entry, found.add(key));
      return found;
    };
    const seeded = names(cachedWorlds(), new Set());
    const added = TYPED_TEXT_FIXTURES.flatMap((fixture) => [...names(after(fixture), new Set())]);
    expect(added.filter((key) => !seeded.has(key) && !isOwnFieldName(key))).toEqual([]);
  });

  it("keeps a referral's own seeded intake in decision snapshots and can undo after recovery", () => {
    const fixture = TYPED_TEXT_FIXTURES.find((entry) => entry.label === "ACCEPT_REFERRAL with reassessmentNote")!;
    const { before, event } = fixture.build(seedWardFlowState());
    if (event.type !== "ACCEPT_REFERRAL") throw new Error("Expected a referral acceptance fixture");
    const next = wardFlowReducer(before, event);
    const copy = redactTypedTextForDevice(next, typedTextOf(event) ?? [], worlds, true);
    expect(copy).not.toBeNull();
    const decision = copy!.undoRecords?.find((entry) => entry.kind === "referral-decision");
    if (decision?.kind !== "referral-decision") throw new Error("Expected a referral decision snapshot");
    const original = before.referrals.find((referral) => referral.id === event.referralId)!;
    expect(original.intake).toBeDefined();
    expect(decision.before.intake).toEqual(original.intake);
    expect(decision.after.intake).toEqual(original.intake);
    expect(stored(copy)).not.toContain(fixture.markers[0]);
    expect(isValidStoredWardFlowState(copy)).toBe(true);
    const undone = wardFlowReducer(copy!, {
      type: "UNDO_REFERRAL_DECISION",
      role: "coordinator",
      now: event.now,
      referralId: event.referralId,
    });
    expect(undone.rejections).toEqual([]);
    expect(undone.referrals.find((referral) => referral.id === event.referralId)).toEqual(JSON.parse(stored(original)));
  });

  it("keeps typed intake out of live referrals and decision snapshots without losing undo", () => {
    const fixture = TYPED_TEXT_FIXTURES.find((entry) => entry.label === "ACCEPT_REFERRAL with reassessmentNote")!;
    const { before, event } = fixture.build(seedWardFlowState());
    if (event.type !== "ACCEPT_REFERRAL") throw new Error("Expected a referral acceptance fixture");
    const changed = structuredClone(before);
    const intake = changed.referrals.find((referral) => referral.id === event.referralId)!.intake!;
    const email = "typed-undo-contact-4bd1@example.invalid";
    // Finding 44 (Josh, 27 Oct 2026): the email is no longer pattern checked, so the placeholder can
    // stand in for it. Form rule (design audit FORM-REF, 5 Nov 2026): nor is the referrer's phone, so
    // the placeholder stands in for a typed phone too and the intake is kept. The typed text is not.
    const phone = "Synthetic typed phone 4bd1";
    const chartText = "Synthetic uploaded chart marker-undo-4bd1";
    const chartBytes = Buffer.from(chartText);
    intake.referrer.email = email;
    intake.referrer.phone = phone;
    intake.charts[0] = { ...intake.charts[0], sizeBytes: chartBytes.length, base64: chartBytes.toString("base64") };
    const next = wardFlowReducer(changed, event);
    expect(next.rejections).toEqual([]);
    const copy = redactTypedTextForDevice(next, typedTextOf(event) ?? [], worlds, true);
    expect(copy).not.toBeNull();
    const decision = copy!.undoRecords?.find((entry) => entry.kind === "referral-decision");
    if (decision?.kind !== "referral-decision") throw new Error("Expected a referral decision snapshot");
    const live = copy!.referrals.find((referral) => referral.id === event.referralId)!.intake!;
    expect(live.referrer.phone).toBe(TYPED_TEXT_NOT_KEPT);
    expect(live.referrer.email).toBe(TYPED_TEXT_NOT_KEPT);
    for (const snapshot of [decision.before.intake, decision.after.intake]) {
      expect(snapshot).toBeDefined();
      expect(snapshot!.referrer.phone).toBe(TYPED_TEXT_NOT_KEPT);
    }
    for (const marker of [email, phone, chartText, chartBytes.toString("base64"), ...fixture.markers])
      expect(stored(copy)).not.toContain(marker);
    expect(isValidStoredWardFlowState(copy)).toBe(true);
    const undone = wardFlowReducer(copy!, {
      type: "UNDO_REFERRAL_DECISION",
      role: "coordinator",
      now: event.now,
      referralId: event.referralId,
    });
    expect(undone.rejections).toEqual([]);
    expect(stored(undone)).not.toContain(phone);
  });

  it("keeps an intake whose only typed contact is the email, with the placeholder in its place", () => {
    // Finding 44 (Josh, 27 Oct 2026): the referrer email never blocks, so it is not pattern checked.
    const fixture = TYPED_TEXT_FIXTURES.find((entry) => entry.label === "ACCEPT_REFERRAL with reassessmentNote")!;
    const { before, event } = fixture.build(seedWardFlowState());
    if (event.type !== "ACCEPT_REFERRAL") throw new Error("Expected a referral acceptance fixture");
    const changed = structuredClone(before);
    const email = "typed-kept-contact-4bd2@example.invalid";
    changed.referrals.find((referral) => referral.id === event.referralId)!.intake!.referrer.email = email;
    const next = wardFlowReducer(changed, event);
    const copy = redactTypedTextForDevice(next, typedTextOf(event) ?? [], worlds, true);
    expect(copy).not.toBeNull();
    const kept = copy!.referrals.find((referral) => referral.id === event.referralId)!.intake;
    expect(kept?.referrer.email).toBe(TYPED_TEXT_NOT_KEPT);
    expect(stored(copy)).not.toContain(email);
    expect(isValidStoredWardFlowState(copy)).toBe(true);
  });

  it("does not keep another referral's seeded text in a decision snapshot", () => {
    const fixture = TYPED_TEXT_FIXTURES.find((entry) => entry.label === "ACCEPT_REFERRAL with reassessmentNote")!;
    const { before, event } = fixture.build(seedWardFlowState());
    if (event.type !== "ACCEPT_REFERRAL") throw new Error("Expected a referral acceptance fixture");
    const source = before.referrals.find((referral) => referral.id !== event.referralId && referral.history)!;
    const changed = structuredClone(before);
    changed.referrals.find((referral) => referral.id === event.referralId)!.history = source.history;
    const next = wardFlowReducer(changed, event);
    const copy = redactTypedTextForDevice(next, typedTextOf(event) ?? [], worlds, true);
    expect(copy).not.toBeNull();
    const decision = copy!.undoRecords?.find((entry) => entry.kind === "referral-decision");
    if (decision?.kind !== "referral-decision") throw new Error("Expected a referral decision snapshot");
    expect(decision.before.history).toBe(TYPED_TEXT_NOT_KEPT);
    expect(decision.after.history).toBe(TYPED_TEXT_NOT_KEPT);
    expect(copy!.referrals.find((referral) => referral.id === event.referralId)!.history).toBe(TYPED_TEXT_NOT_KEPT);
  });
  it("keeps every seeded intake once the session clock has re-anchored the fixture's referral targets", () => {
    const offsetZero = redactTypedTextForDevice(seedWardFlowStateAt(0), [], worlds)!;
    const kept = offsetZero.referrals.filter((referral) => referral.intake !== undefined).length;
    expect(kept).toBeGreaterThan(0);
    for (const offset of [60, -90, 1440]) {
      const moved = redactTypedTextForDevice(seedWardFlowStateAt(offset), [], worlds);
      expect(moved, `offset ${offset}`).not.toBeNull();
      expect(moved!.referrals.filter((referral) => referral.intake !== undefined)).toHaveLength(kept);
    }
  });

  it("still replaces a typed clearance time that is not the fixture's own re-anchored figure", () => {
    const moved = seedWardFlowStateAt(60);
    const target = moved.referrals.find((referral) => referral.intake && !referral.intake.medicalClearance.cleared)!;
    const intake = target.intake!;
    if (intake.medicalClearance.cleared) throw new Error("Expected a pending clearance");
    intake.medicalClearance.expectedAt = "2026-11-01T09:17:00+08:00";
    const copy = scrubTypedTextFields(moved, worlds);
    const scrubbed = copy.referrals.find((referral) => referral.id === target.id)!.intake;
    expect(stored(scrubbed ?? null)).not.toContain("2026-11-01T09:17");
  });

  it("keeps the fixture's own prose and every other change, with no typed text held", () => {
    const seed = seedWardFlowState();
    const moved = wardFlowReducer(seed, {
      type: "ADVANCE_CLOCK",
      role: "demo",
      now: seed.clockOffsetMinutes,
      minutes: 5,
    });
    expect(redactTypedTextForDevice(moved, [], worlds)).toEqual(JSON.parse(stored({ ...moved, rejections: [] })));
  });

  it("replaces a typed value wherever it is quoted, even outside a named field", () => {
    const seed = seedWardFlowState();
    const quoted = {
      ...seed,
      auditEvents: seed.auditEvents,
      movements: seed.movements.map((movement, index) =>
        index === 0 ? { ...movement, owner: "Note: Synthetic typed words 3f1c, as said" } : movement,
      ),
    };
    const copy = redactTypedTextForDevice(quoted, ["synthetic TYPED words 3f1c"], worlds);
    expect(copy).not.toBeNull();
    expect(stored(copy)).not.toContain("3f1c");
    expect(copy!.movements[0].owner).toBe(TYPED_TEXT_NOT_KEPT);
  });

  it("refuses the copy when a typed value has become an object key", () => {
    const seed = seedWardFlowState();
    const keyed = { ...seed, dischargeRevisions: { ...seed.dischargeRevisions, "Synthetic typed key 9d2e": 1 } };
    expect(redactTypedTextForDevice(keyed as WardFlowState, ["Synthetic typed key 9d2e"], worlds)).toBeNull();
  });

  it("reads the session's typed events, and refuses the copy when one cannot be read", () => {
    const fixture = TYPED_TEXT_FIXTURES[0];
    const next = after(fixture);
    const { event } = fixture.build(seedWardFlowState());
    expect(deviceCopyFromEvents(next, [event], worlds)).toEqual(
      redactTypedTextForDevice(next, typedTextOf(event) ?? [], worlds),
    );
    const unknown = { type: "NOT_A_REAL_EVENT", role: "coordinator", now: 0 } as unknown as WardFlowEvent;
    expect(deviceCopyFromEvents(next, [event, unknown], worlds)).toBeNull();
  });

  it("keeps fixture text where the fixture put it, even when the same words were typed", () => {
    const seed = seedWardFlowState();
    const fixtureBlocker = seed.movements[0].blocker;
    const copy = redactTypedTextForDevice(seed, [fixtureBlocker], worlds);
    expect(copy!.movements[0].blocker).toBe(fixtureBlocker);
  });

  it("replaces a typed field whose value the fixture holds only on another record", () => {
    const seed = seedWardFlowState();
    const [first, second] = seed.patients;
    const retyped = {
      ...seed,
      patients: seed.patients.map((patient) =>
        patient === second ? { ...second, familyName: first.familyName } : patient,
      ),
    };
    const copy = redactTypedTextForDevice(retyped, [first.familyName], worlds);
    expect(copy).not.toBeNull();
    expect(copy!.patients[0].familyName).toBe(first.familyName);
    expect(copy!.patients[1].familyName).toBe(TYPED_TEXT_NOT_KEPT);
  });

  it("replaces a typed field on a new record even when its value is seeded on another", () => {
    const seed = seedWardFlowState();
    const seeded = seed.referrals.find((referral) => referral.history);
    expect(seeded).toBeDefined();
    const added = { ...seeded!, id: "RF-SYNTHETIC-NEW" };
    const copy = redactTypedTextForDevice({ ...seed, referrals: [...seed.referrals, added] }, [], worlds);
    expect(copy).not.toBeNull();
    expect(copy!.referrals.find((referral) => referral.id === seeded!.id)!.history).toBe(seeded!.history);
    expect(copy!.referrals.at(-1)!.history).toBe(TYPED_TEXT_NOT_KEPT);
  });

  // Form rule (FORM-REF and W13, Josh, 5 Nov 2026): a referral may be sent with no home region or
  // location of referral, and a return plan recorded with no provider or depart time. The device
  // copy must still pass the restore fence, or the saved session is cleared on refresh.
  it("keeps a referral with no region or location and a sparse return plan through save and restore", () => {
    const seed = seedWardFlowState();
    const receive: WardFlowEvent = {
      type: "RECEIVE_REFERRAL",
      role: "community",
      now: NOW_ANCHOR,
      ageBand: "Adult",
      source: "community",
      destinations: [
        {
          kind: "psychiatric_ward",
          unitId: "scgh-adult-open",
          sex: "Female",
          gender: "Female",
          secureBedNeeded: false,
          involuntaryBedNeeded: false,
          highAcuityNursingNeeded: false,
        },
      ],
      suburb: { kind: "unknown", reason: "not_known" },
      urgency: 2,
      transportNeeded: true,
      ...FIXTURE_HISTORY,
    };
    const received = wardFlowReducer(seed, receive);
    expect(received.rejections).toEqual(seed.rejections);
    const admissionId = seed.admissions.find((admission) => admission.state === "occupied")!.id;
    const cad = "Synthetic typed CAD 7c31";
    const repatriate: WardFlowEvent = {
      type: "RECORD_REPATRIATION",
      role: "coordinator",
      now: NOW_ANCHOR,
      admissionId,
      homeHospital: "RPH",
      receivingWardAgreed: false,
      mode: "road",
      cadNumber: cad,
      transportLegalStatus: "voluntary",
    };
    const next = wardFlowReducer(received, repatriate);
    expect(next.rejections).toEqual(seed.rejections);
    const sent = next.referrals.at(-1)!;
    expect([sent.homeRegion, sent.originSiteCode, sent.sendingTeamName]).toEqual([undefined, undefined, undefined]);
    const plan = next.repatriations!.find((row) => row.admissionId === admissionId)!;
    expect([plan.provider, plan.estimatedAt]).toEqual([undefined, undefined]);

    const copy = redactTypedTextForDevice(
      next,
      [...(typedTextOf(receive) ?? []), ...(typedTextOf(repatriate) ?? [])],
      worlds,
    );
    expect(copy).not.toBeNull();
    expect(stored(copy)).not.toContain(cad);
    expect(isValidStoredWardFlowState(copy)).toBe(true);
    expect(isValidSharedWardFlowState(JSON.parse(stored(copy)))).toBe(true);

    const dayZero = new Date("2026-10-23T16:00:00Z");
    const savedAtAbsolute = new Date("2026-10-24T02:00:00Z").getTime() / 60_000;
    const raw = stored({
      version: WARD_FLOW_STORED_STATE_VERSION,
      dayZero: dayZero.getTime(),
      worldGeneration: copy!.worldGeneration,
      now: NOW_ANCHOR,
      savedAtAbsolute,
      state: copy,
    });
    // Only the existence of window is needed: the real guarded reader receives the raw save.
    vi.stubGlobal("window", {});
    try {
      const restored = tryReadDemoState(dayZero, savedAtAbsolute + 1, raw).saved?.state;
      expect(restored).toBeDefined();
      expect(restored!.referrals.find((referral) => referral.id === sent.id)).toBeDefined();
      expect(restored!.repatriations!.find((row) => row.admissionId === admissionId)!.cadNumber).toBe(
        TYPED_TEXT_NOT_KEPT,
      );
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe("a sending team picked from the list (NEW-28)", () => {
  const sent = (sendingTeamName: string) => {
    const event: WardFlowEvent = {
      type: "RECEIVE_REFERRAL",
      role: "community",
      now: NOW_ANCHOR,
      ageBand: "Adult",
      source: "community",
      sendingTeamName,
      originSiteCode: "RPH",
      urgency: 2,
      destinations: [
        {
          kind: "psychiatric_ward",
          sex: "Female",
          gender: "Female",
          secureBedNeeded: false,
          involuntaryBedNeeded: false,
          highAcuityNursingNeeded: false,
        },
      ],
      homeRegion: "Perth Metropolitan",
      suburb: { kind: "named", name: "Midland" },
      transportNeeded: false,
      ...FIXTURE_HISTORY,
    };
    const next = wardFlowReducer(seedWardFlowState(), event);
    const copy = redactTypedTextForDevice(next, typedTextOf(event)!, cachedWorlds);
    return copy?.referrals.at(-1)?.sendingTeamName;
  };

  it("survives the device copy, so the team still finds what it sent", () => {
    expect(sent("Midland")).toBe("Midland");
  });

  it("is still replaced when it is not a listed name", () => {
    expect(sent("zzmarker team")).toBe(TYPED_TEXT_NOT_KEPT);
  });
});
