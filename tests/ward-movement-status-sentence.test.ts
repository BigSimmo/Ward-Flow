// REG-24 (26 Dec 2026): one sentence for where a person's move is up to, the same on Waiting, Home and
// Transport, in the stage words the ED board uses and the patient page's next-step words.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { movementStatusSentence } from "@/components/ward-management/movements/movement-status-sentence";
import { nextStepLine } from "@/components/ward-management/patients/patient-next-line";
import { movementNextStep } from "@/components/ward-management/movements/movement-next-step";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import type { Movement } from "@/components/ward-management/ward-model";
import { DIVERTED_STATUS_LABEL, movementStatusLabel } from "@/components/ward-management/ward-stage-copy";

const open = seedWardFlowState().movements.filter((movement) => !movement.closure && movement.stage !== "arrived");

describe("the shared move sentence", () => {
  it("leads with the shared stage words and ends with the patient page's own next step", () => {
    expect(open.length).toBeGreaterThan(0);
    for (const movement of open) {
      const page = nextStepLine([], movement.id, movementNextStep(movement), undefined);
      expect(movementStatusSentence(movement)).toBe(`${movementStatusLabel(movement)} · ${page}`);
    }
  });

  it("names no next step for a person who was diverted", () => {
    const diverted = {
      ...open[0]!,
      stage: "moving",
      transport: { provider: "St John WA", diversion: { reason: "Clinical deterioration" } },
    } as unknown as Movement;
    expect(movementStatusSentence(diverted)).toBe(DIVERTED_STATUS_LABEL);
  });

  it.each([
    "delays/delays-board-panels.tsx",
    "coordinator/home-placement-drawer.tsx",
    "officer/officer-job-detail.tsx",
  ])("is drawn by %s", (file) => {
    const source = readFileSync(new URL(`../src/components/ward-management/${file}`, import.meta.url), "utf8");
    expect(source).toContain("<MovementStatusSentence movement={");
  });
});
