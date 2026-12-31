// R2-10-02 (D-602 item 2): a shortened Needs transport list never hides the longest wait.
import { describe, expect, it } from "vitest";

import type { Movement } from "@/components/ward-management/ward-model";
import { shortNeedList } from "@/components/ward-management/officer/officer-needs-transport";

const row = (id: string, openedAt: number, pulledAt?: number) =>
  ({
    id,
    openedAt,
    stageChanges: pulledAt === undefined ? [] : [{ to: "pulled", at: pulledAt }],
  }) as unknown as Movement;
const ids = (rows: readonly Movement[]) => rows.map((movement) => movement.id);

describe("Needs transport short list", () => {
  it("keeps the longest waiter, in list order, with the top row still first", () => {
    const list = [row("a", 500), row("b", 510), row("c", 520), row("d", 530), row("e", 100)];
    expect(ids(shortNeedList(list, 4))).toEqual(["a", "b", "c", "e"]);
    expect(ids(shortNeedList(list, 2))).toEqual(["a", "e"]);
  });

  it("keeps the longest clock shown on a row too", () => {
    const list = [row("a", 500, 900), row("b", 100, 950), row("c", 300, 910), row("d", 600, 700)];
    expect(ids(shortNeedList(list, 2))).toEqual(["a", "b", "d"]);
  });

  it("leaves a list that already fits", () => {
    const list = [row("a", 1), row("b", 2)];
    expect(shortNeedList(list, 4)).toBe(list);
  });
});
