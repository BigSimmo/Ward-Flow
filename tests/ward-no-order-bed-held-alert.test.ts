// "No treatment order made" while a bed is pulled: one amber row asks the coordinator to decide and
// release the bed, in place of chasing transport, and the arrival card says the outcome. Synthetic only.
import { describe, expect, it } from "vitest";

import { alertDetail, alertKindLabel } from "@/components/ward-management/alerts/alerts-model";
import { activeTaskItems } from "@/components/ward-management/ward-act-now-items";
import { alertKindKeyOf } from "@/components/ward-management/ward-alert-owners";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { inboxItemIsActNow, inboxOccurrenceSince } from "@/components/ward-management/ward-inbox-reducer";
import type { Movement } from "@/components/ward-management/ward-model";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import { arrivalRows } from "@/components/ward-management/ward/ward-coming-and-going-rows";

const NOW = NOW_ANCHOR;
const seed = seedWardFlowState();
const base = seed.movements.find((row) => row.id === "WF-005")!;
const job = { ...base.transport!, bookedAt: NOW - 90, acceptedAt: NOW - 60, enRouteAt: undefined };
const revoked = (over: Partial<Movement> = {}): Movement => ({
  ...base,
  closure: undefined,
  stage: "handover_ready",
  acceptedUnitId: "rph-adult-secure",
  transport: { ...job, collectedAt: undefined, arrivedAt: undefined, cancelledAt: undefined },
  examination: { at: NOW - 20, outcome: "revoked" },
  ...over,
});
const rowsFor = (movement: Movement) => activeTaskItems({ ...seed, movements: [movement] }, NOW);
const kinds = (movement: Movement) => rowsFor(movement).map((row) => alertKindKeyOf(row.id));
const CHASE = ["transport_awaiting_departure", "no_arrival_time"];

describe("the coordinator's row after No treatment order made", () => {
  it("asks for a decision, and does not point at transport", () => {
    const movement = revoked();
    const row = rowsFor(movement).find((item) => alertKindKeyOf(item.id) === "no_order_bed_held")!;
    expect(row).toMatchObject({
      title: "No treatment order made",
      tone: "warning",
      ownerDesk: { role: "coordinator" },
    });
    expect(alertDetail(row)).toBe("decide and release the bed");
    expect(alertKindLabel(row.id)).toBe("No treatment order made");
    expect(inboxItemIsActNow(row.id)).toBe(false);
    expect(row.since).toBe(inboxOccurrenceSince(movement, row.id));
    expect(kinds(movement).filter((kind) => CHASE.includes(kind!))).toEqual([]);
    // The same job with no such outcome still has its transport row.
    expect(kinds(revoked({ examination: undefined })).some((kind) => CHASE.includes(kind!))).toBe(true);
  });

  it("is still there after collection, and goes once someone decides or the bed is given back", () => {
    expect(kinds(revoked({ stage: "moving", transport: { ...job, collectedAt: NOW - 30 } }))).toContain(
      "no_order_bed_held",
    );
    const decided = { decision: "going_ahead_voluntary", at: NOW - 5, by: "ed" } as const;
    expect(kinds(revoked({ examination: { at: NOW - 20, outcome: "revoked", afterwards: decided } }))).not.toContain(
      "no_order_bed_held",
    );
    expect(
      kinds(revoked({ stage: "accepted_awaiting_bed", admissionId: undefined, transport: undefined })),
    ).not.toContain("no_order_bed_held");
  });

  it("marks the receiving ward's arrival card until someone decides", () => {
    const lines = (movement: Movement) =>
      arrivalRows({
        accepted: [movement],
        beds: [],
        unit: seed.units.find((unit) => unit.id === movement.acceptedUnitId)!,
        now: NOW,
        nameOf: () => "Synthetic person",
        desk: "ward",
      })[0]!.lines;
    expect(lines(revoked())).toContain("No treatment order made");
    expect(lines(revoked({ examination: undefined }))).not.toContain("No treatment order made");
  });
});
