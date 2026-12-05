import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { WardPublicSearch } from "@/components/ward-management/ward-public-search";
import { installMatchMediaStub } from "./setup/jsdom.setup";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));

it("exposes its visible result list as an expandable keyboard combobox", () => {
  installMatchMediaStub(false);
  render(
    <WardPublicSearch
      accessLifetime="synthetic-search"
      canOpenHref={() => true}
      catalogue={{
        wards: [],
        emergencyDepartments: [],
        teams: [],
        services: [],
        catalogue: { sites: [] },
        openableEmergencyDepartmentIds: [],
        openableCommunityTeamIds: [],
        openableServiceIds: [],
      }}
    />,
  );
  const input = screen.getByRole("combobox", { name: "Search" });
  expect(input).toHaveAttribute("aria-expanded", "false");
  fireEvent.focus(input);
  const list = screen.getByRole("listbox");
  expect(input).toHaveAttribute("aria-expanded", "true");
  expect(input).toHaveAttribute("aria-controls", list.id);
  fireEvent.keyDown(input, { key: "ArrowDown" });
  expect(document.getElementById(input.getAttribute("aria-activedescendant")!)).toHaveAttribute("role", "option");
  fireEvent.keyDown(input, { key: "Escape" });
  expect(input).toHaveAttribute("aria-expanded", "false");
  expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
});

it("marks its '/' hint as the bar's search shortcut, so the executive bar hides it on a phone (D-285)", () => {
  installMatchMediaStub(true);
  render(
    <WardPublicSearch
      accessLifetime="synthetic-search"
      canOpenHref={() => true}
      catalogue={{
        wards: [],
        emergencyDepartments: [],
        teams: [],
        services: [],
        catalogue: { sites: [] },
        openableEmergencyDepartmentIds: [],
        openableCommunityTeamIds: [],
        openableServiceIds: [],
      }}
    />,
  );
  // The bar's phone and tablet rules hide `[data-ward-search-shortcut]`, as for the full search's hint.
  const hint = document.querySelector("kbd");
  expect(hint).toHaveTextContent("/");
  expect(hint).toHaveAttribute("data-ward-search-shortcut");
});

// Q1 (D-373): with the "/" shortcut switched off in Settings, the hint names Ctrl K alone.
it("leaves the '/' key out of its hint while the '/' shortcut is off", () => {
  installMatchMediaStub(false);
  window.localStorage.setItem("ward-flow-character-shortcuts", "off");
  try {
    render(
      <WardPublicSearch
        accessLifetime="synthetic-search"
        canOpenHref={() => true}
        catalogue={{
          wards: [],
          emergencyDepartments: [],
          teams: [],
          services: [],
          catalogue: { sites: [] },
          openableEmergencyDepartmentIds: [],
          openableCommunityTeamIds: [],
          openableServiceIds: [],
        }}
      />,
    );
    const kbds = [...document.querySelectorAll("kbd")].map((node) => node.textContent);
    expect(kbds).not.toContain("/");
    expect(kbds).toContain("Ctrl K");
    expect(document.body.textContent).toContain("Press Ctrl K to search from anywhere.");
  } finally {
    window.localStorage.removeItem("ward-flow-character-shortcuts");
  }
});
