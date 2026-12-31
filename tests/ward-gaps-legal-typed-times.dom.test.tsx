import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { communityUrgency } from "@/components/ward-management/referrals/community-short-form";
import { EventFacts } from "@/components/ward-management/governance-event-facts";
import { buildCensus } from "@/components/ward-management/search/patient-census";
import { FLAG_INFO } from "@/components/ward-management/triage/triage-risk-data";
import { dueSoonThresholdsOf } from "@/components/ward-management/ward-clock";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { FormEndMark } from "@/components/ward-management/ward-legal-end-missing";
import { isOpen } from "@/components/ward-management/ward-derivations";
import type { AuditEvent } from "@/components/ward-management/ward-audit";
import type { Movement } from "@/components/ward-management/ward-model";

const NOW = 100_000;
const dayZero = new Date("2026-01-01T00:00:00Z");

describe("F65: Find warns before a typed form end (D-544)", () => {
  const state = seedWardFlowState();
  const thresholds = dueSoonThresholdsOf(state.configuration);
  const open = state.movements.find((movement) => isOpen(movement))!;
  const ending = (minutes: number): Movement => ({
    ...open,
    legalForm: { code: "4A", dueAt: NOW + minutes },
  });
  const rowFor = (movement: Movement) =>
    buildCensus({ ...state, movements: [movement], admissions: [], now: NOW, thresholds, dayZero }).rows.find(
      (row) => row.key === movement.id,
    )!;

  it("is amber within the soon warning, red within the urgent one, and silent beyond", () => {
    expect(rowFor(ending(thresholds.soonMinutes - 10)).formEnd?.tone).toBe("warning");
    expect(rowFor(ending(thresholds.urgentMinutes - 10)).formEnd?.tone).toBe("danger");
    expect(rowFor(ending(thresholds.soonMinutes + 60)).formEnd).toBeUndefined();
  });

  it("marks an admitted person's ward row too", () => {
    const stay = state.admissions.find((admission) => admission.state === "occupied")!;
    const movement: Movement = {
      ...ending(30),
      acceptedUnitId: stay.unitId,
      admissionId: stay.id,
      closure: { outcome: "arrived", at: NOW - 60 },
    } as Movement;
    const census = buildCensus({
      ...state,
      movements: [movement],
      referrals: [],
      admissions: [stay],
      now: NOW,
      thresholds,
      dayZero,
    });
    expect(census.rows.find((row) => row.key === `adm:${stay.id}`)?.formEnd?.tone).toBe("danger");
  });

  it("draws the mark's words", () => {
    render(<FormEndMark end={{ text: "Form ends within 1 h", tone: "danger" }} />);
    expect(screen.getByText("Form ends within 1 h")).toBeInTheDocument();
  });
});

describe("RR-27: wording and tiers read the clinical values list", () => {
  it("keeps the same words and tiers", () => {
    expect(FLAG_INFO["other.now.recdis"]).toBe("Left hospital in the last 28 days, a high-risk period.");
    expect((["24 hours", "72 hours", "7 days"] as const).map(communityUrgency)).toEqual(["1", "2", "3"]);
  });
});

describe("R2-14-1: Governance shows what a corrected receipt said before", () => {
  it("shows the old and the new entry", () => {
    const event = {
      category: "legal-form",
      action: "CORRECT_LEGAL_FORM_RECEIPT",
      details: { reason: null, correctedReceivedAt: NOW - 30 },
    } as unknown as AuditEvent;
    render(<EventFacts event={event} units={[]} now={NOW} />);
    expect(screen.getByText(/^Was .+, now not recorded$/)).toBeInTheDocument();
  });
});
