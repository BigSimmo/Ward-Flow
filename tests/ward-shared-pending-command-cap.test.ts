import { describe, expect, it } from "vitest";
import {
  markOwnSave,
  noteOwnSeen,
  pinToBoard,
  sheetBasis,
  type QueuedCommand,
  type SheetSeen,
} from "@/components/ward-management/ward-shared-pending-command";

const tokens = (count: number, prefix = "t") => Array.from({ length: count }, (_, i) => `${prefix}${i}`);

describe("pending command seen tokens stay within the server's 1,000 limit", () => {
  it("noteOwnSeen keeps at most 500 tokens, newest kept", () => {
    const own = new Map<string, number>();
    noteOwnSeen(own, 5, tokens(1200));
    expect(own.size).toBeLessThanOrEqual(500);
    expect(own.has("t1199")).toBe(true);
    expect(own.has("t0")).toBe(false);
  });

  it("a board pin fed many accepted saves never sends more than 1,000 tokens in its basis", () => {
    const sheetSeen = new WeakMap<object, SheetSeen>();
    const queue = [{ offline: false } as unknown as QueuedCommand];
    pinToBoard(queue, sheetSeen, 1, true);
    const pin = queue[0]!.sheets![0]!;
    for (let to = 2; to < 40; to += 1)
      markOwnSave(sheetSeen, () => new Set([pin]), to - 2, to, [], tokens(100, `r${to}-`));
    const basis = sheetBasis(sheetSeen, [pin]);
    expect(Object.keys(basis?.records ?? {}).length).toBeLessThanOrEqual(1000);
    expect(sheetSeen.get(pin)!.records.size).toBeLessThanOrEqual(500);
  });
});
