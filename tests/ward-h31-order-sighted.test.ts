import { describe, expect, it } from "vitest";
import { validSharedCommand } from "../backend/ward-flow/command-schemas";
import { EVENT_ROLE, type WardFlowEvent } from "../src/components/ward-management/ward-flow-events";
import {
  seedWardFlowState,
  wardFlowReducer,
  type WardFlowState,
} from "../src/components/ward-management/ward-flow-reducer";
import { typedTextOf } from "../src/components/ward-management/ward-flow-typed-text-ledger";
import { WARD_FLOW_TYPED_TEXT_EVENT_TYPES } from "../src/components/ward-management/ward-flow-persistence-classification";
import { transportOrderFactWords } from "../src/components/ward-management/ward-transport-checks";
import {
  transportOrderOnFile,
  transportOrderSightedWords,
  uploadedTransportOrder,
  uploadedTransportOrderUnsighted,
} from "../src/components/ward-management/ward-transport-paperwork";
import { NOW_ANCHOR } from "../src/components/ward-management/ward-sites";

/*
 * H-31 (Josh, 5 Dec 2026: "Yes, mock-up first"): "Record sighted" beside the transport order check.
 * The engine keeps the role, the typed name and the time on the uploaded order, and the check reads
 * "Sighted by <name> at <time>". Synthetic seed and synthetic names only.
 */

const NOW = NOW_ANCHOR;

function movement(state: WardFlowState, id: string) {
  return state.movements.find((candidate) => candidate.id === id)!;
}

function sight(
  state: WardFlowState,
  overrides: Partial<Extract<WardFlowEvent, { type: "RECORD_ORDER_SIGHTED" }>> = {},
) {
  return wardFlowReducer(state, {
    type: "RECORD_ORDER_SIGHTED",
    role: "officer",
    now: NOW,
    movementId: "WF-025",
    formId: "FORM-WF-025-1",
    name: "  A. Tester ",
    ...overrides,
  });
}

describe("H-31 order sighted: the demo seed", () => {
  it("shows one uploaded order sighted and one not", () => {
    const seed = seedWardFlowState();
    expect(transportOrderSightedWords(movement(seed, "WF-006"), NOW)).toBe("Sighted by K. Marsh at 10:22 am");
    expect(transportOrderSightedWords(movement(seed, "WF-025"), NOW)).toBeUndefined();
    expect(uploadedTransportOrder(movement(seed, "WF-025"))?.id).toBe("FORM-WF-025-1");
  });

  it("the crew's order fact says who sighted it, or Uploaded, not sighted (D-392), and still passes", () => {
    const seed = seedWardFlowState();
    expect(transportOrderFactWords(movement(seed, "WF-006"), seed.units, NOW)).toBe(
      "Sighted by K. Marsh at 10:22 am · rule not signed",
    );
    expect(transportOrderFactWords(movement(seed, "WF-025"), seed.units, NOW)).toBe("Recorded · rule not signed");
  });

  it("an order known only from an unsighted upload reads Uploaded, not sighted, and still passes (D-392)", () => {
    const seed = seedWardFlowState();
    const uploadOnly = { ...movement(seed, "WF-025"), legalForm: undefined };
    expect(uploadedTransportOrderUnsighted(uploadOnly)).toBe(true);
    expect(transportOrderOnFile(uploadOnly)).toBe(true);
    expect(transportOrderFactWords(uploadOnly, seed.units, NOW)).toMatch(/^Uploaded, not sighted/);
    expect(uploadedTransportOrderUnsighted(movement(seed, "WF-006"))).toBe(false);
  });
});

describe("H-31 order sighted: the engine", () => {
  it("records the role, the trimmed name and the time on the uploaded order", () => {
    const seed = seedWardFlowState();
    const next = sight(seed);
    expect(next.rejections).toHaveLength(seed.rejections.length);
    expect(uploadedTransportOrder(movement(next, "WF-025"))?.sighted).toEqual({
      role: "officer",
      name: "A. Tester",
      at: NOW,
    });
    expect(transportOrderSightedWords(movement(next, "WF-025"), NOW)).toBe("Sighted by A. Tester at 10:42 am");
    expect(transportOrderFactWords(movement(next, "WF-025"), next.units, NOW)).toBe(
      "Sighted by A. Tester at 10:42 am · rule not signed",
    );
  });

  it.each([
    ["a blank name", { name: "   " }, /name or initials/],
    ["a name over 60 characters", { name: "x".repeat(61) }, /up to 60 characters/],
    ["a form that is not the latest uploaded order", { formId: "FORM-NONE" }, /latest uploaded/],
    ["a journey with no uploaded order", { movementId: "WF-005", formId: "FORM-WF-025-1" }, /latest uploaded/],
    ["an order already sighted", { movementId: "WF-006", formId: "FORM-WF-006-1" }, /already recorded as sighted/],
  ])("refuses %s", (_label, overrides, reason) => {
    const seed = seedWardFlowState();
    const next = sight(seed, overrides);
    expect(next.rejections).toHaveLength(seed.rejections.length + 1);
    expect(next.rejections.at(-1)?.reason).toMatch(reason);
    expect(next.movements).toEqual(seed.movements);
  });

  it("is open to the sending ED or ward and the transport officer, and no others", () => {
    // D-392 (Josh, 6 Dec 2026): the sending ED or ward and the transport officer only.
    expect(EVENT_ROLE.RECORD_ORDER_SIGHTED).toEqual(["ed", "ward", "officer"]);
    // RR-21 (clinical sitting 26 Dec 2026): the coordinator is refused too.
    expect(sight(seedWardFlowState(), { role: "coordinator" }).rejections.length).toBeGreaterThan(0);
    const seed = seedWardFlowState();
    const refused = sight(seed, { role: "executive" });
    expect(uploadedTransportOrder(movement(refused, "WF-025"))?.sighted).toBeUndefined();
  });
});

describe("H-31 order sighted: privacy and the shared save", () => {
  const event: WardFlowEvent = {
    type: "RECORD_ORDER_SIGHTED",
    role: "officer",
    now: NOW,
    movementId: "WF-025",
    formId: "FORM-WF-025-1",
    name: "A. Tester",
  };

  it("treats the typed name as typed text, and the ids as not typed", () => {
    expect(WARD_FLOW_TYPED_TEXT_EVENT_TYPES.has("RECORD_ORDER_SIGHTED")).toBe(true);
    expect(typedTextOf(event)).toEqual(["A. Tester"]);
  });

  it("is a command the backend accepts, with its fields checked", () => {
    expect(validSharedCommand(event)).toBe(true);
    expect(validSharedCommand({ ...event, name: 7 })).toBe(false);
    expect(validSharedCommand({ ...event, role: "executive" })).toBe(false);
  });
});
