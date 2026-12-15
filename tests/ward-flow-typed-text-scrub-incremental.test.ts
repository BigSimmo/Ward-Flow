import { describe, expect, it } from "vitest";

import type { WardFlowEvent } from "@/components/ward-management/ward-flow-events";
import {
  seedWardFlowState,
  seedWardFlowStateAt,
  wardFlowReducer,
  type WardFlowState,
} from "@/components/ward-management/ward-flow-reducer";
import { WARD_SCENARIOS } from "@/components/ward-management/ward-scenarios";
import {
  isValidStoredWardFlowState,
  typedCriterionNotKept,
} from "@/components/ward-management/ward-flow-storage-validation";
import {
  normaliseTypedText,
  TYPED_TEXT_NOT_KEPT,
  typedTextOf,
} from "@/components/ward-management/ward-flow-typed-text-ledger";
import {
  deviceCopyFromEvents,
  MIN_CONTAINED_LENGTH,
  scrubTypedTextFields,
  typedTextEventsReadSoFar,
  type FixtureWorlds,
} from "@/components/ward-management/ward-flow-typed-text-scrub";
import { TYPED_TEXT_FIXTURES } from "./helpers/ward-typed-text-fixtures";

/*
 * Fresh audit P-1 (26 Oct 2026): the device copy of a typed-text session used to replay every typed
 * event and compare every world string with every typed value on each save. It now reads each event
 * once and looks typed values up in a set. These tests pin that the copy is byte for byte the one the
 * old algorithm made (frozen below), and that the events read no longer grow with each save.
 */

const seededWorlds = new Map<number, readonly WardFlowState[]>();
const worlds: FixtureWorlds = (offsetMinutes = 0) => {
  const cached = seededWorlds.get(offsetMinutes);
  if (cached) return cached;
  const seeded = WARD_SCENARIOS.map((scenario) => seedWardFlowStateAt(offsetMinutes, scenario));
  seededWorlds.set(offsetMinutes, seeded);
  return seeded;
};

// The zero-offset seeds and their normalized strings are immutable inputs. Prepare this oracle's
// own string set once; keep its behavioral algorithm independent of production's cached matcher.
const oracleFixtureStrings: ReadonlySet<string> = (() => {
  const fixture = new Set<string>();
  const visit = (value: unknown): void => {
    if (typeof value === "string") fixture.add(normaliseTypedText(value));
    else if (Array.isArray(value)) value.forEach(visit);
    else if (value && typeof value === "object") Object.values(value).forEach(visit);
  };
  worlds().forEach(visit);
  return fixture;
})();

/** Frozen pre-P-1 behavior: replay every event, then a linear ledger scan for each distinct string. */
function oldDeviceCopy(
  state: WardFlowState,
  events: readonly WardFlowEvent[],
  loadedWorld: boolean,
): WardFlowState | null {
  const ledger: string[] = [];
  for (const event of events) {
    const typed = typedTextOf(event);
    if (typed === null) return null;
    ledger.push(...typed);
  }
  const typed = [...new Set(ledger.map(normaliseTypedText))].filter(
    (value) => value !== "" && !oracleFixtureStrings.has(value),
  );
  // A copy has one fixed ledger. Reuse the oracle verdict for repeated object keys and values.
  const matchesByValue = new Map<string, boolean>();
  const matches = (value: string) => {
    const cached = matchesByValue.get(value);
    if (cached !== undefined) return cached;
    const normalised = normaliseTypedText(value);
    const matched = typed.some(
      (entry) => normalised === entry || (entry.length >= MIN_CONTAINED_LENGTH && normalised.includes(entry)),
    );
    matchesByValue.set(value, matched);
    return matched;
  };
  let keyLeak = false;
  const replaceValues = (value: unknown): unknown => {
    if (typeof value === "string") return matches(value) ? TYPED_TEXT_NOT_KEPT : value;
    if (Array.isArray(value)) return value.map(replaceValues);
    if (value && typeof value === "object")
      return Object.fromEntries(
        Object.entries(value).map(([key, entry]) => {
          if (matches(key)) keyLeak = true;
          return [key, replaceValues(entry)];
        }),
      );
    return value;
  };
  const stored: unknown = JSON.parse(
    JSON.stringify({ ...scrubTypedTextFields(state, worlds, loadedWorld), rejections: [] }),
  );
  const replaced = replaceValues(stored) as WardFlowState;
  const admissions = replaced.admissions.map((admission) => {
    const criteria = admission.dischargeCriteria;
    if (!criteria) return admission;
    let count = 0;
    const items = criteria.items.map((item) =>
      "patientSpecific" in item && item.criterion.startsWith(TYPED_TEXT_NOT_KEPT)
        ? { ...item, criterion: typedCriterionNotKept(++count) }
        : item,
    );
    return count === 0 ? admission : { ...admission, dischargeCriteria: { ...criteria, items } };
  });
  const redacted = { ...replaced, admissions };
  if (keyLeak || !isValidStoredWardFlowState(redacted)) return null;
  return redacted;
}

/** A session that types, moves the clock and has an action refused, as the provider would hold it. */
function mixedSession(): { state: WardFlowState; events: readonly WardFlowEvent[] }[] {
  const steps: { state: WardFlowState; events: readonly WardFlowEvent[] }[] = [];
  let state = seedWardFlowState();
  let events: readonly WardFlowEvent[] = [];
  // ADD_PATIENT's typed date of birth stops saving for good, so it goes last.
  const fixtures = [...TYPED_TEXT_FIXTURES].sort(
    (a, b) => Number(a.type === "ADD_PATIENT") - Number(b.type === "ADD_PATIENT"),
  );
  for (const fixture of fixtures) {
    let built: { before: WardFlowState; event: WardFlowEvent };
    try {
      built = fixture.build(state);
    } catch {
      continue; // A fixture whose prerequisites this evolving world no longer offers.
    }
    state = wardFlowReducer(built.before, built.event);
    events = [...events, built.event];
    steps.push({ state, events });
    state = wardFlowReducer(state, { type: "ADVANCE_CLOCK", role: "demo", now: 0, minutes: 5 } as WardFlowEvent);
    steps.push({ state, events });
    // A refused action: an unknown referral id.
    state = wardFlowReducer(state, {
      type: "ACCEPT_REFERRAL",
      role: "coordinator",
      now: 0,
      referralId: "synthetic-missing-referral",
    } as unknown as WardFlowEvent);
    steps.push({ state, events });
  }
  return steps;
}

describe("incremental typed-text device copy (fresh audit P-1)", () => {
  const steps = mixedSession();

  it("covers a real mixed session", () => {
    expect(steps.length).toBeGreaterThan(12);
    expect(new Set(steps.map((step) => step.events.length)).size).toBeGreaterThan(4);
  });

  describe.each([false, true])("loaded world: %s", (loaded) => {
    // Each half uses the original event prefixes, so even a half run in isolation replays the session.
    const midpoint = Math.ceil(steps.length / 2);
    it.each([
      { phase: "first half", snapshots: steps.slice(0, midpoint) },
      { phase: "second half", snapshots: steps.slice(midpoint) },
    ])("is byte-identical to the old algorithm in the $phase", ({ snapshots }) => {
      let copies = 0;
      for (const { state, events } of snapshots) {
        const fresh = deviceCopyFromEvents(state, events, worlds, loaded);
        expect(JSON.stringify(fresh)).toBe(JSON.stringify(oldDeviceCopy(state, events, loaded)));
        if (fresh) copies += 1;
      }
      expect(copies).toBeGreaterThan(snapshots.length / 2);
    });
  });

  it("reads each typed event once as the log grows", () => {
    // Clock moves and refusals reuse the same event list; equivalence covers those snapshots.
    const prefixes = steps.filter((step, index) => step.events !== steps[index - 1]?.events);
    const readBefore = typedTextEventsReadSoFar();
    for (const { state, events } of prefixes) deviceCopyFromEvents(state, events, worlds);
    for (const { state, events } of prefixes) deviceCopyFromEvents(state, events, worlds);
    // The second pass starts with a shorter list, so it reads from the start once more: no replay per save.
    expect(typedTextEventsReadSoFar() - readBefore).toBeLessThanOrEqual(2 * prefixes.at(-1)!.events.length);
  });

  it("reads no more events across repeated successful saves", () => {
    const { state, events } = steps[0];
    expect(deviceCopyFromEvents(state, events, worlds)).not.toBeNull();
    const settled = typedTextEventsReadSoFar();
    for (let save = 0; save < 20; save += 1) deviceCopyFromEvents(state, events, worlds);
    expect(typedTextEventsReadSoFar()).toBe(settled);
  });

  it("reads no more events across repeated saves of the whole session", () => {
    // The full log, as the original check used it, so the longest ledger is pinned too.
    const last = steps.at(-1)!;
    deviceCopyFromEvents(last.state, last.events, worlds);
    const settled = typedTextEventsReadSoFar();
    for (let save = 0; save < 20; save += 1) deviceCopyFromEvents(last.state, last.events, worlds);
    expect(typedTextEventsReadSoFar()).toBe(settled);
  });

  it("reads a list that is not an extension of the last one from the start", () => {
    const withTyped = steps.find((step) => step.events.length >= 2)!;
    const [first, second] = withTyped.events;
    const branch = [second, first];
    expect(JSON.stringify(deviceCopyFromEvents(withTyped.state, branch, worlds))).toBe(
      JSON.stringify(oldDeviceCopy(withTyped.state, branch, false)),
    );
    const unknown = { type: "NOT_A_REAL_EVENT", role: "coordinator", now: 0 } as unknown as WardFlowEvent;
    expect(deviceCopyFromEvents(withTyped.state, [...branch, unknown], worlds)).toBeNull();
    // Once unreadable, every longer list stays refused.
    expect(deviceCopyFromEvents(withTyped.state, [...branch, unknown, first], worlds)).toBeNull();
  });
});
