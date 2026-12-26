import { describe, expect, it } from "vitest";

import { gridBedsByTile, type GridBed } from "@/components/ward-management/board/ward-board-grid-beds";
import type { Tile } from "@/components/ward-management/board/ward-board-model";

const bed = (bedNumber: number, status: GridBed["status"], extra: Partial<GridBed> = {}): GridBed => ({
  bedNumber,
  number: String(bedNumber).padStart(2, "0"),
  status,
  preparing: false,
  named: false,
  square: "use",
  glyph: null,
  criteriaTag: null,
  bareTag: false,
  note: "",
  look: false,
  ...extra,
});
const person = (key: string): Tile => ({
  kind: "occupied",
  key,
  days: 1,
  bandId: null,
  bandLabel: "",
  pastDate: false,
  awayAtEd: false,
});

describe("gridBedsByTile", () => {
  it("pairs a stay by its id and every other tile by its state, one bed each", () => {
    const paired = gridBedsByTile(
      [
        person("ADM-2"),
        person("ADM-1"),
        { kind: "waiting", key: "named-0", reserved: true },
        { kind: "closed", key: "closed-0" },
        { kind: "empty", key: "empty-0" },
        { kind: "empty", key: "empty-1", preparing: true },
      ],
      [
        bed(1, "occupied", { stayId: "ADM-1" }),
        bed(2, "leave", { stayId: "ADM-2" }),
        bed(3, "ready", { named: true }),
        bed(4, "ready", { preparing: true }),
        bed(5, "ready"),
        bed(6, "closed"),
      ],
    );
    expect([...paired].map(([key, each]) => [key, each.bedNumber])).toEqual([
      ["ADM-2", 2],
      ["ADM-1", 1],
      ["named-0", 3],
      ["closed-0", 6],
      ["empty-0", 5],
      ["empty-1", 4],
    ]);
  });

  it("leaves out a tile with no bed of its state, never a guessed or repeated number", () => {
    const paired = gridBedsByTile(
      [person("ADM-9"), { kind: "empty", key: "empty-0" }, { kind: "empty", key: "empty-1" }],
      [bed(1, "occupied", { stayId: "ADM-1" }), bed(2, "ready")],
    );
    expect([...paired.keys()]).toEqual(["empty-0"]);
  });
});
