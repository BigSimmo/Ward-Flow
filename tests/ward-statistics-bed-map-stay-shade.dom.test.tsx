import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { CompactBedMap } from "@/components/ward-management/statistics/statistics-ward-compact-bed-map";
import type { BedMap } from "@/components/ward-management/statistics/statistics-bed-map";

afterEach(cleanup);

const cell = (kind: BedMap["cells"][number]["kind"], stayDays: number | null) => ({
  kind,
  admissionId: null,
  stayDays,
  longStay: false,
  blocked: false,
});

describe("laptop bed map shades occupied beds by stay band (V4-23)", () => {
  it("gives each occupied tile its roster stay band and leaves other beds unshaded", () => {
    const map = {
      cells: [
        cell("occupied", 3),
        cell("occupied", 20),
        cell("occupied", 45),
        cell("occupied", 210),
        cell("ready", null),
      ],
      counts: { occupied: 4, leave: 0, pulled: 0, ready: 1, prep: 0, closed: 0 },
      unplacedRecords: 0,
    } as unknown as BedMap;
    const { container } = render(<CompactBedMap map={map} wardName="Synthetic ward" />);
    const bands = Array.from(container.querySelectorAll("li[data-bed-kind]")).map((tile) =>
      tile.getAttribute("data-stay-band"),
    );
    expect(bands).toEqual(["0", "1", "2", "3", null]);
    // The key under the map uses the same four shades.
    expect(container.querySelectorAll("[data-strong] [data-stay-band]")).toHaveLength(4);
  });
});
