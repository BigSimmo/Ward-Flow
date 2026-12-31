import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import "@testing-library/jest-dom/vitest";

import { bedMapWards, groupBedMapWardsByService } from "@/components/ward-management/capacity/bed-map";
import { BedMapCards, type Highlight } from "@/components/ward-management/capacity/capacity-bed-map-cards";
import { networkWardRows } from "@/components/ward-management/capacity/capacity-derivations";
import type { CapacityModel } from "@/components/ward-management/capacity/capacity-model";
import { WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import { bedMapCards, bedMapGroup, bedMapGroupToggle, bedSquares } from "./helpers/capacity-ward-table";

/**
 * Capacity bed map scroll and layout cost. The old `BedMap` drew each service as a sideways
 * carousel that measured its track on every scroll frame (ResizeObserver, scrollWidth, animation
 * frames); this file used to pin that lifecycle. The October 2026 redesign removed the carousel:
 * each ward is a card whose bed squares share one line at any bed count (one grid column per bed),
 * so the map scrolls with the page and needs no measuring at all. This file pins that it stays so:
 * drawing the map, folding a service and lighting a highlight (Grid and Rows went in wave 4) read no
 * layout, start no observer and schedule no frame.
 */
const seeded = seedWardFlowState();
const groups = groupBedMapWardsByService(
  bedMapWards(seeded.units, [...seeded.bedReleases], seeded.admissions, seeded.leaveBeds),
);
const model = {
  mapGroups: groups,
  notLoaded: [],
  networkRows: networkWardRows(seeded.units, NOW_ANCHOR, seeded.bedReleases, seeded.admissions, seeded.leaveBeds),
  now: NOW_ANCHOR,
} as Pick<CapacityModel, "mapGroups" | "networkRows" | "notLoaded" | "now"> as CapacityModel;

function BedMapOnly() {
  const [highlight, setHighlight] = useState<Highlight | null>(null);
  return (
    <WardFlowProvider initialNow={NOW_ANCHOR}>
      <BedMapCards model={model} onSelectWard={() => {}} highlight={highlight} onHighlight={setHighlight} />
    </WardFlowProvider>
  );
}

function countMeasurement() {
  const counts = { layoutReads: 0, observers: 0, frames: 0 };
  for (const property of ["clientWidth", "scrollWidth", "offsetWidth", "offsetLeft", "scrollLeft"] as const) {
    vi.spyOn(HTMLElement.prototype, property, "get").mockImplementation(() => {
      counts.layoutReads += 1;
      return 0;
    });
  }
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(() => {
    counts.layoutReads += 1;
    return new DOMRect();
  });
  vi.spyOn(window, "requestAnimationFrame").mockImplementation(() => {
    counts.frames += 1;
    return counts.frames;
  });
  vi.stubGlobal(
    "ResizeObserver",
    class {
      constructor() {
        counts.observers += 1;
      }
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  return counts;
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("Capacity bed map layout cost", () => {
  // Wave 4 (D-191): the Grid and Rows switch is gone, so there is no layout to switch; drawing,
  // folding and highlighting are still held to no layout read, observer or frame.
  it("draws, folds and highlights without reading layout, observing or scheduling a frame", () => {
    const counts = countMeasurement();
    render(<BedMapOnly />);
    const populated = groups.filter((group) => group.wards.length > 0);
    expect(populated.length, "need at least two services to fold one independently").toBeGreaterThan(1);
    expect(screen.queryByRole("radio", { name: "Rows" })).toBeNull();

    const toggle = bedMapGroupToggle(bedMapGroup(populated[0]!.service)!);
    fireEvent.click(toggle);
    fireEvent.click(toggle);
    fireEvent.click(within(screen.getByRole("group", { name: "Highlight wards" })).getAllByRole("button")[0]!);

    console.info("capacity-bed-map-measurement", JSON.stringify(counts));
    expect(counts).toEqual({ layoutReads: 0, observers: 0, frames: 0 });
  });

  it("keeps every ward's bed squares on one line, one column per bed", () => {
    render(<BedMapOnly />);
    // Wave 4: one layout (the shared bed squares); the strip's column count is its `--sq-n`.
    for (const layout of ["Bed map"] as const) {
      let checked = 0;
      for (const group of groups) {
        if (group.wards.length === 0) continue;
        const cards = bedMapCards(bedMapGroup(group.service)!);
        expect(cards, `${layout}: ${group.service}`).toHaveLength(group.wards.length);
        group.wards.forEach((ward, index) => {
          const squares = bedSquares(cards[index]!);
          expect(squares, `${layout}: ${ward.unit.id}`).toHaveLength(ward.unit.beds);
          expect(squares[0]!.parentElement!.style.getPropertyValue("--sq-n"), `${layout}: ${ward.unit.id}`).toBe(
            String(ward.unit.beds),
          );
          checked += 1;
        });
      }
      expect(checked, layout).toBe(seeded.units.length);
    }
  });
});
