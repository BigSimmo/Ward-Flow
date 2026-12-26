// Phone audit (Josh, 1 Nov 2026): a ready bed on the phone round says "Ready" once, not three times.
import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { WardPhoneRoundList, type PhoneRoundRow } from "@/components/ward-management/ward/ward-phone-round-list";
import type { BedItem } from "@/components/ward-management/ward/ward-bed-tone";

const row = (bedNumber: string, extra: Partial<PhoneRoundRow>): PhoneRoundRow => ({
  bed: { bedNumber, stayDays: 0, status: "ready" } as unknown as BedItem,
  free: true,
  stateWord: "Ready",
  days: "",
  note: "Ready",
  criteriaTag: null,
  glyph: "success",
  number: bedNumber,
  name: "Ready",
  accessibleName: `Bed ${bedNumber}`,
  ...extra,
});

function renderRows(rows: PhoneRoundRow[]) {
  render(
    <WardPhoneRoundList
      rows={rows}
      unitName="Test ward"
      mark={() => ({ reviewed: false, changed: false })}
      walkFrom={() => undefined}
      isLit={() => true}
      rowLabel={(name) => name}
    />,
  );
  return within(screen.getByTestId("ward-phone-round-list"));
}

describe("ward phone round list, ready bed", () => {
  it("draws Ready once for a ready bed", () => {
    const list = renderRows([row("07", {})]);
    // axe 4.14: the row is named by the words it shows, in order (no aria-label).
    const bed = list.getByRole("button", { name: "Bed 07 Ready" });
    expect(bed.textContent?.match(/Ready/g)).toHaveLength(1);
    // The ready mark stays, beside the name.
    expect(bed.querySelector('[data-wf-glyph="success"]')).not.toBeNull();
  });

  it("keeps an occupied bed's note and stay days", () => {
    const list = renderRows([
      row("03", {
        bed: { bedNumber: "03", stayDays: 95, status: "occupied" } as unknown as BedItem,
        free: false,
        stateWord: "Occupied",
        days: "95d",
        note: "Occupied",
        name: "Testperson, Alex",
        glyph: null,
      }),
    ]);
    const text = list.getByRole("button", { name: "Bed 03 Testperson, Alex Occupied 95d stay" }).textContent ?? "";
    expect(text).toContain("Occupied");
    expect(text).toContain("95d");
  });
});

describe("ward phone round list, empty beds, filters and shared surnames", () => {
  const person = (bedNumber: string, name: string, extra: Partial<PhoneRoundRow> = {}) =>
    row(bedNumber, {
      bed: { bedNumber, stayDays: 2, status: "occupied" } as unknown as BedItem,
      free: false,
      stateWord: "Occupied",
      note: "Occupied",
      name,
      glyph: null,
      ...extra,
    });

  it("opens an empty bed's own panel and a person's round card", () => {
    const onOpenBed = vi.fn();
    const walkFrom = vi.fn();
    render(
      <WardPhoneRoundList
        rows={[row("07", {}), person("08", "Testperson, Alex")]}
        unitName="Test ward"
        mark={() => ({ reviewed: false, changed: false })}
        walkFrom={walkFrom}
        isLit={() => true}
        onOpenBed={onOpenBed}
        rowLabel={(name) => name}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: /Bed 07 Ready/ }));
    expect(onOpenBed).toHaveBeenCalledExactlyOnceWith(7);
    expect(walkFrom).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: /Bed 08/ }));
    expect(walkFrom).toHaveBeenCalledExactlyOnceWith(8);
  });

  it("shows only the beds a count was tapped for, and the UMRN beside a shared surname", () => {
    render(
      <WardPhoneRoundList
        rows={[person("01", "Testperson, Alex", { sameNameUmrn: "UM000001" }), person("02", "Other, Sam")]}
        unitName="Test ward"
        mark={() => ({ reviewed: false, changed: false })}
        walkFrom={() => undefined}
        isLit={() => true}
        only={(each) => each.number === "01"}
        rowLabel={(name) => name}
      />,
    );
    const rows = within(screen.getByTestId("ward-phone-round-list")).getAllByRole("button");
    expect(rows).toHaveLength(1);
    expect(rows[0]).toHaveTextContent("Same name · UM000001");
  });
});
