import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import { HomeRow } from "@/components/ward-management/coordinator/home-rows";
import { useRovingTileGrid } from "@/components/ward-management/ward/use-roving-tile-grid";

/**
 * K3: a tile grid is one Tab stop with arrow keys.
 * K4: a row's name leaves the Tab order when the row's action does the same thing.
 */

function Grid() {
  const keys = ["1", "2", "3"];
  const grid = useRovingTileGrid(keys);
  return (
    <ul {...grid.listProps}>
      {keys.map((key) => (
        <li key={key}>
          <button type="button" {...grid.tileProps(key)}>
            Bed {key}
          </button>
        </li>
      ))}
    </ul>
  );
}

describe("useRovingTileGrid (K3)", () => {
  it("is one Tab stop, and the arrow keys, Home and End move between tiles", async () => {
    render(
      <>
        <button type="button">Before</button>
        <Grid />
        <button type="button">After</button>
      </>,
    );
    const tiles = screen.getAllByRole("button", { name: /Bed/ });
    expect(tiles.map((tile) => tile.tabIndex)).toEqual([0, -1, -1]);
    await userEvent.tab();
    await userEvent.tab();
    expect(document.activeElement).toBe(tiles[0]);
    await userEvent.keyboard("{ArrowRight}");
    expect(document.activeElement).toBe(tiles[1]);
    expect(tiles.map((tile) => tile.tabIndex)).toEqual([-1, 0, -1]);
    await userEvent.keyboard("{End}");
    expect(document.activeElement).toBe(tiles[2]);
    await userEvent.keyboard("{Home}");
    expect(document.activeElement).toBe(tiles[0]);
    await userEvent.keyboard("{ArrowRight}");
    await userEvent.tab();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "After" }));
    // Back in, Tab lands on the tile last used.
    await act(async () => {
      await userEvent.tab({ shift: true });
    });
    expect(document.activeElement).toBe(tiles[1]);
  });
});

describe("HomeRow nameSkipsTab (K4)", () => {
  const row = (nameSkipsTab: boolean) => (
    <ul>
      <HomeRow
        data={{}}
        tone="danger"
        act
        selected={false}
        title="Accepted, bed not pulled"
        openLabel="Pull the bed for Test Person"
        onOpen={() => undefined}
        name="Test Person"
        umrn="UM000001"
        where="Alpha Ward accepted"
        age={undefined}
        ageNote="since accepted"
        action={<button type="button">Pull the bed</button>}
        nameSkipsTab={nameSkipsTab}
      />
    </ul>
  );

  it("keeps the name in the Tab order by default", () => {
    render(row(false));
    expect(screen.getByText("Test Person").closest("button")?.getAttribute("tabindex")).toBeNull();
  });

  it("takes the name out of the Tab order, so Tab stops once on the row", async () => {
    render(row(true));
    expect(screen.getByText("Test Person").closest("button")?.getAttribute("tabindex")).toBe("-1");
    await userEvent.tab();
    expect(document.activeElement?.textContent).toBe("Pull the bed");
  });
});
