// @vitest-environment jsdom

import React from "react";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const navigationState = vi.hoisted(() => ({
  pathname: "/bedchart",
  replace: vi.fn(),
  push: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  usePathname: () => navigationState.pathname,
  useRouter: () => ({
    replace: navigationState.replace,
    push: navigationState.push,
    prefetch: vi.fn(),
    back: vi.fn(),
  }),
  useSearchParams: () => new URLSearchParams(),
}));

import { OverlayRoot } from "@/components/wf/overlay-root";
import { WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { NextBar as WardBar } from "@/components/ward-management/shell-next/next-bar";
import { CoordinatorScreen } from "@/components/ward-management/coordinator/coordinator-screen";
import { PatientSearchPage } from "@/components/ward-management/search/patient-search";
import { HubScreen } from "@/components/ward-management/hub/hub-screen";

describe("INP responsiveness, deferred rendering, and font fallback contract", () => {
  beforeEach(() => {
    navigationState.pathname = "/bedchart";
    navigationState.replace.mockReset();
    navigationState.push.mockReset();
    window.localStorage.clear();
    window.sessionStorage.clear();
  });

  afterEach(() => {
    cleanup();
  });

  it("enables adjustFontFallback on geistMono in src/app/layout.tsx to prevent tabular font-swap CLS", () => {
    const layoutSource = readFileSync(resolve(process.cwd(), "src/app/layout.tsx"), "utf8");
    // The mono face only. The digits-only face (LE-01) must have no fallback face of its own: one would
    // draw the letters too, and letters belong to Geist Sans.
    const mono = layoutSource.slice(
      layoutSource.indexOf("const geistMono ="),
      layoutSource.indexOf("const geistDigits ="),
    );
    expect(mono).toContain("localFont({");
    expect(mono).not.toContain("adjustFontFallback: false");
    expect(mono).toMatch(/adjustFontFallback:\s*["']Arial["']/);
  });

  it("opens the WardBar Tasks drawer immediately on click and exposes no closed Referral drawer heading", () => {
    render(
      <WardFlowProvider>
        <OverlayRoot />
        <WardBar />
      </WardFlowProvider>,
    );

    expect(document.getElementById("referralDrawerTitle")).toBeNull();

    const tasksTrigger = screen.getByTestId("ward-bar-tasks-trigger");
    expect(tasksTrigger.getAttribute("aria-expanded")).toBe("false");

    fireEvent.click(tasksTrigger);

    expect(tasksTrigger.getAttribute("aria-expanded")).toBe("true");
    const tasksSheet = screen.getByTestId("ward-bar-tasks-sheet");
    expect(tasksSheet).toBeTruthy();
  });

  it("updates CoordinatorScreen row selection and ShortlistPanel subject when clicking an alert row", () => {
    render(
      <WardFlowProvider>
        <OverlayRoot />
        <CoordinatorScreen />
      </WardFlowProvider>,
    );

    // Simplification 26 Nov 2026 (area 2 item 1): the Flow list is gone; a movement is chosen from its
    // alert row on Needs you, and Placement then names that movement.
    const row = screen.getAllByRole("button", { name: /^Find a bed for/u })[0]!;
    fireEvent.click(row);

    const placementAside = document.querySelector<HTMLElement>('aside[aria-label="Placement"]');
    const subject = placementAside?.getAttribute("data-subject-movement");
    expect(subject).toBeTruthy();
    expect(document.querySelector(`[data-testid="ward-shortlist-${subject}"]`)).not.toBeNull();
  });

  it("filters PatientSearchPage census rows when typing UM1000 and memoizes CensusTableRow", () => {
    const censusViewSource = readFileSync(
      resolve(process.cwd(), "src/components/ward-management/search/patient-census-view.tsx"),
      "utf8",
    );
    expect(censusViewSource).toContain("useDeferredValue");
    expect(censusViewSource).toMatch(/memo\(\s*function\s+CensusTableRow/);

    render(
      <WardFlowProvider>
        <OverlayRoot />
        <PatientSearchPage />
      </WardFlowProvider>,
    );

    const searchInput = screen.getByTestId("ward-patient-typeahead-input") as HTMLInputElement;
    fireEvent.change(searchInput, { target: { value: "UM1000" } });

    const consoleRegion = screen.getByTestId("ward-patient-search-results-console");
    expect(within(consoleRegion).getAllByText(/UM1000/i).length).toBeGreaterThan(0);
  });

  // Review point 21 (Josh approved 31 Oct 2026): the Places search narrows the list instead of
  // dimming rows, and the kind and order switches yield through startTransition.
  it("narrows HubScreen places when typing Royal Perth and memoizes place rows", () => {
    const hubSource = readFileSync(resolve(process.cwd(), "src/components/ward-management/hub/hub-screen.tsx"), "utf8");
    expect(hubSource).toContain("useDeferredValue");
    expect(hubSource).toContain("startTransition");
    const hubRowSource = readFileSync(
      resolve(process.cwd(), "src/components/ward-management/hub/hub-place-row.tsx"),
      "utf8",
    );
    expect(hubRowSource).toMatch(/memo\(/);

    render(
      <WardFlowProvider>
        <OverlayRoot />
        <HubScreen />
      </WardFlowProvider>,
    );

    const searchInput = screen.getByLabelText("Search wards, EDs and community teams") as HTMLInputElement;
    fireEvent.change(searchInput, { target: { value: "Royal Perth" } });

    expect(screen.getByTestId("hub-shown-count")).toHaveTextContent(/of \d+ match/u);
    const rows = Array.from(document.querySelectorAll<HTMLElement>("#hub-results [data-hub-row]"));
    expect(rows.length).toBeGreaterThan(0);
    // Every row left on the list is a Royal Perth place: the query narrowed it.
    for (const row of rows) expect(row.textContent ?? "").toMatch(/royal perth|rph|dabakarn/iu);
  });
});
