import { describe, expect, it } from "vitest";

import { coordinatorQueueWords } from "@/components/ward-management/movements/movement-next-step";

/**
 * U4 (friction review, 30 Nov 2026): the Movements act card counts the bed coordinator's next
 * steps on every desk. Only the coordinator's own desk may call them "your queue".
 */
describe("the Movements act card names whose steps it counts", () => {
  it("keeps the coordinator's own words", () => {
    expect(coordinatorQueueWords(4, true)).toEqual({
      title: "4 waiting on you",
      action: "Next in my queue",
    });
  });

  it("drops the sub-line that repeated the button (U21)", () => {
    expect(coordinatorQueueWords(4, true).sub).toBeUndefined();
  });

  it("never tells another desk the coordinator's steps wait on it", () => {
    const words = coordinatorQueueWords(1, false);
    expect(words.title).toBe("1 waiting on the bed coordinator");
    expect(Object.values(words).join(" ")).not.toMatch(/your queue|on you|my queue/u);
  });
});
