import { describe, expect, it } from "vitest";

import { NAME_NOT_RECORDED } from "@/components/ward-management/ward-patient-resolver";
import { sameNameIds } from "@/components/ward-management/ward-same-name";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import { dueTone, moveLateWords, WAIT_TONE } from "@/components/ward-management/ward-wait-colour";
import { inEdTierOverdue } from "@/components/ward-management/ward-shared-figures";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { isWaitingInEd } from "@/components/ward-management/ward-ed-presence";

/** Clinical sitting 26 Dec 2026, Q15 and DA-055. Synthetic data only. */
describe("the one wait-colour rule (Q15)", () => {
  it("gives a wait no colour, and red or amber only to something due", () => {
    expect(WAIT_TONE).toBeUndefined();
    expect(dueTone(undefined, 100)).toBeUndefined();
    expect(dueTone(200, 100)).toBeUndefined();
    expect(dueTone(130, 100, 30)).toBe("warning");
    expect(dueTone(100, 100)).toBe("danger");
  });

  it("says a move is late in words once the tier's window has passed, and never once they left", () => {
    const late = seedWardFlowState().movements.find(
      (movement) => !movement.closure && isWaitingInEd(movement) && inEdTierOverdue(movement, NOW_ANCHOR),
    )!;
    expect(moveLateWords(late, NOW_ANCHOR)).toMatch(/^Move late for T\d, over \d+ h$/u);
    expect(moveLateWords({ ...late, leftDepartmentAt: NOW_ANCHOR - 5 }, NOW_ANCHOR)).toBeUndefined();
  });
});

describe("the one same-name rule (DA-055)", () => {
  const person = (id: string, formalName: string, umrn: string) => ({ id, formalName, umrn });

  it("marks everybody whose surname clashes, whatever the given name", () => {
    const ids = sameNameIds([
      person("a", "SAMPLE, Alex", "UM1"),
      person("b", "Sample, Billie", "UM2"),
      person("c", "Samplesmith, Casey", "UM3"),
      person("d", "Other, Alex", "UM4"),
    ]);
    expect([...ids].sort()).toEqual(["a", "b", "c"]);
  });

  it("never marks one person against themselves, nor a name nobody recorded", () => {
    expect(
      sameNameIds([
        person("a", "Sample, Alex", "UM1"),
        person("b", "Sample, Alex", "UM1"),
        person("c", NAME_NOT_RECORDED, "UM2"),
        person("d", NAME_NOT_RECORDED, "UM3"),
      ]).size,
    ).toBe(0);
  });
});
