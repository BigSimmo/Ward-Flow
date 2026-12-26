import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import "@testing-library/jest-dom/vitest";

import { WardDeskEmptyGroups } from "@/components/ward-management/handover/handover-desk";
import { nextStep, toHandoverRow, type HandoverRow } from "@/components/ward-management/handover/handover-model";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import type { Movement } from "@/components/ward-management/ward-model";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

const seed = seedWardFlowState();
const base = seed.movements.find((movement) => movement.acceptedUnitId !== undefined && !movement.closure)!;
const cutoff = NOW_ANCHOR + 8 * 60;

const rowOf = (over: Partial<Movement>): HandoverRow => ({
  ...toHandoverRow(
    { ...base, pullExpiresAt: undefined, transport: undefined, arrivalDetails: undefined, ...over },
    seed.units,
    seed.patients,
    seed.referrals,
  ),
  actNow: false,
  urgent: false,
  formDueAt: undefined,
});
const stepOf = (row: HandoverRow, ready = 0) => nextStep(row, NOW_ANCHOR, cutoff, () => ready).text;

describe("PJ-16: Handover says transport is late or was never accepted", () => {
  const job = {
    provider: "Synthetic transport",
    escortRequired: false,
    bookedAt: NOW_ANCHOR - 6 * 60,
    estimatedAt: NOW_ANCHOR - 5 * 60,
  } as unknown as Movement["transport"];

  it("says both ahead of the step, with the expected time", () => {
    expect(stepOf(rowOf({ stage: "moving", transport: job }))).toMatch(
      /^Late arrival, expected .+, transport not accepted\. .*Confirm collection for /,
    );
  });

  it("says only late once it was accepted, and nothing for a move on time", () => {
    const accepted = { ...job!, acceptedAt: NOW_ANCHOR - 6 * 60 };
    expect(stepOf(rowOf({ stage: "moving", transport: accepted }))).toMatch(/^Late arrival, expected /);
    expect(stepOf(rowOf({ stage: "moving", transport: accepted }))).not.toContain("not accepted");
    const onTime = { ...accepted, estimatedAt: NOW_ANCHOR + 30 };
    expect(stepOf(rowOf({ stage: "moving", transport: onTime }))).toMatch(/Confirm collection for /);
    expect(stepOf(rowOf({ stage: "moving", transport: onTime }))).not.toContain("ate arrival");
  });
});

describe("REG-292: one ready bed is never offered to two people without saying so", () => {
  it("says how many people the ward has accepted, only when it is more than this one", () => {
    const row = rowOf({ stage: "accepted_awaiting_bed" });
    expect(stepOf({ ...row, acceptedAtWard: 2 }, 1)).toMatch(/shows 1 ready, 2 people accepted$/);
    expect(stepOf({ ...row, acceptedAtWard: 1 }, 1)).toMatch(/shows 1 ready$/);
  });
});

describe("REG-108: a stage is not called empty while its people are listed under Act now", () => {
  it("says how many are listed under Act now, and names only the truly empty groups as empty", () => {
    const moving = rowOf({ stage: "moving" });
    render(
      <WardDeskEmptyGroups
        groups={[
          { id: "act", title: "Act now", rows: [moving] },
          { id: "acc", title: "Accepted, awaiting move", rows: [] },
          { id: "mov", title: "Moving", rows: [] },
        ]}
      />,
    );
    expect(screen.getByTestId("ward-handover-empty-groups")).toHaveTextContent(
      "Nothing in Accepted, awaiting move. Moving: 1 listed under Act now",
    );
  });
});
