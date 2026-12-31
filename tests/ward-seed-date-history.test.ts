import { describe, expect, it } from "vitest";

import { wardAdmissions } from "@/components/ward-management/ward-admissions-seed";

describe("NEW-41: demo stays that say the date moved carry the history", () => {
  const moved = wardAdmissions.filter((stay) => stay.state !== "departed" && stay.dischargeDateMoves > 0);

  it("has one kept move for each counted move, ending at the current date", () => {
    expect(moved.length).toBeGreaterThan(0);
    for (const stay of moved.filter((candidate) => candidate.expectedDischargeAt !== null)) {
      const trail = stay.dischargeDateTrail;
      expect(trail?.revisions.length, stay.id).toBe(stay.dischargeDateMoves);
      expect(trail!.revisions.at(-1)!.expectedAt, stay.id).toBe(stay.expectedDischargeAt);
      for (const move of trail!.revisions) expect(move.at, stay.id).toBeGreaterThan(stay.arrivedAt!);
    }
  });
});
