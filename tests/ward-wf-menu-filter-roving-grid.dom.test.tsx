import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { HomeRow } from "@/components/ward-management/coordinator/home-rows";
import { useRovingTileGrid } from "@/components/ward-management/ward/use-roving-tile-grid";
import { Menu, type MenuItem } from "@/components/wf/menu";

/**
 * U47: a long menu carries the kit's search field. K3: a tile grid is one Tab stop with arrow keys.
 * K4: a row's name leaves the Tab order when the row's action does the same thing.
 */

const ITEMS: MenuItem[] = [
  { kind: "heading", id: "h-ward", label: "Ward" },
  { id: "a", label: "Alpha Ward", onSelect: vi.fn() },
  { id: "b", label: "Bravo Ward", onSelect: vi.fn() },
  { kind: "heading", id: "h-ed", label: "Emergency department" },
  { id: "c", label: "Charlie ED", onSelect: vi.fn() },
];

function Harness({ filterLabel }: { filterLabel?: string }) {
  return (
    <Menu
      label="Show"
      items={ITEMS}
      filterLabel={filterLabel}
      trigger={(props) => (
        <button type="button" {...props}>
          Show
        </button>
      )}
    />
  );
}

describe("Menu filterLabel (U47)", () => {
  it("has no search field unless asked", async () => {
    render(<Harness />);
    await userEvent.click(screen.getByRole("button", { name: "Show" }));
    expect(screen.queryByRole("searchbox")).toBeNull();
  });

  it("filters the choices by every typed word and drops headings with nothing left", async () => {
    render(<Harness filterLabel="Find a place" />);
    await userEvent.click(screen.getByRole("button", { name: "Show" }));
    const menu = screen.getByRole("menu", { name: "Show" });
    expect(within(menu).getAllByRole("menuitem")).toHaveLength(3);
    await userEvent.type(screen.getByRole("searchbox", { name: "Find a place" }), "charlie");
    expect(
      within(menu)
        .getAllByRole("menuitem")
        .map((item) => item.textContent),
    ).toEqual(["Charlie ED"]);
    expect(within(menu).queryByText("Ward")).toBeNull();
    expect(within(menu).getByText("Emergency department")).toBeTruthy();
    await userEvent.clear(screen.getByRole("searchbox", { name: "Find a place" }));
    await userEvent.type(screen.getByRole("searchbox", { name: "Find a place" }), "zzz");
    expect(screen.getByText("Nothing matches.")).toBeTruthy();
  });

  it("moves from the search field to the first choice with the down arrow", async () => {
    render(<Harness filterLabel="Find a place" />);
    await userEvent.click(screen.getByRole("button", { name: "Show" }));
    await userEvent.type(screen.getByRole("searchbox", { name: "Find a place" }), "ward");
    await userEvent.keyboard("{ArrowDown}");
    expect(document.activeElement?.textContent).toBe("Alpha Ward");
  });

  it("keeps focus in the search field when typing after arrowing to a later choice", async () => {
    render(<Harness filterLabel="Find a place" />);
    await userEvent.click(screen.getByRole("button", { name: "Show" }));
    await userEvent.keyboard("{ArrowDown}{ArrowDown}");
    expect(document.activeElement?.textContent).toBe("Charlie ED");
    await userEvent.keyboard("w");
    const field = screen.getByRole("searchbox", { name: "Find a place" });
    expect(document.activeElement).toBe(field);
    await userEvent.keyboard("a");
    expect(document.activeElement).toBe(field);
    expect((field as HTMLInputElement).value).toBe("wa");
  });

  it("closes on a plain Tab from the search field and keeps choices whose label is an element", async () => {
    const items: MenuItem[] = [
      { id: "a", label: "Alpha Ward", onSelect: vi.fn() },
      { id: "b", label: <strong>Bravo Ward</strong>, onSelect: vi.fn() },
    ];
    render(
      <Menu
        label="Show"
        items={items}
        filterLabel="Find a place"
        trigger={(props) => (
          <button type="button" {...props}>
            Show
          </button>
        )}
      />,
    );
    await userEvent.click(screen.getByRole("button", { name: "Show" }));
    const field = screen.getByRole("searchbox", { name: "Find a place" });
    await userEvent.type(field, "bravo");
    expect(screen.getAllByRole("menuitem").map((item) => item.textContent)).toEqual(["Bravo Ward"]);
    await userEvent.keyboard("{Tab}");
    expect(screen.queryByRole("menu")).toBeNull();
  });
});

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
