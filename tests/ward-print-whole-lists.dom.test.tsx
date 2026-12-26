import "@testing-library/jest-dom/vitest";
import { act, cleanup, render, screen } from "@testing-library/react";
import type { ReactElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { BedMeetingAgendaScreen } from "@/components/ward-management/bed-meeting/bed-meeting-agenda-screen";
import { DelaysScreen } from "@/components/ward-management/delays/delays-screen";
import { EdScreen } from "@/components/ward-management/ed/ed-screen";
import { LegalFormsScreen } from "@/components/ward-management/legal-forms/legal-forms-screen";
import { MovementsScreen } from "@/components/ward-management/movements/movements-screen";
import { OfficerScreen } from "@/components/ward-management/officer/officer-screen";
import { DowntimePackScreen } from "@/components/ward-management/reports/downtime-pack-screen";
import { WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

/**
 * Print fixes P-157, P-238, P-245, P-339 and R2-10-21: with the browser's own print the whole list is
 * drawn and times are 24-hour; the screen is folded and am/pm before and after.
 */
vi.mock("next/navigation", () => ({
  usePathname: () => "/bedchart",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn(), back: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

const realMatchMedia = window.matchMedia;
/** A desktop screen, whose sheet of paper is as narrow as a tablet held upright. */
let paper = false;
beforeEach(() => {
  paper = false;
  window.matchMedia = ((query: string) => ({
    matches: paper
      ? query === "print" || (query.includes("max-width") && query.includes("min-width"))
      : query.includes("min-width") && !query.includes("max-width"),
    media: query,
    onchange: null,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
});
afterEach(() => {
  print(false);
  cleanup();
  window.matchMedia = realMatchMedia;
});

function show(page: ReactElement) {
  return render(<WardFlowProvider initialNow={NOW_ANCHOR}>{page}</WardFlowProvider>).container;
}
function print(on: boolean) {
  act(() => {
    paper = on;
    window.dispatchEvent(new Event(on ? "beforeprint" : "afterprint"));
  });
}
const AM_PM = /\d ?[ap]m(?![a-z])/u;

function grows(page: ReactElement, selector: string) {
  const container = show(page);
  const count = () => container.querySelectorAll(selector).length;
  const before = count();
  print(true);
  const printed = count();
  print(false);
  expect(count()).toBe(before);
  return { before, printed };
}

describe("lists that fold on screen print whole", () => {
  it("Movements prints every open movement", () => {
    const { before, printed } = grows(<MovementsScreen />, "[data-movement-name]");
    expect(printed).toBeGreaterThan(before);
  });

  it("Waiting prints every person in its table, not the upright tablet list", () => {
    const { before, printed } = grows(
      <DelaysScreen />,
      '[data-testid="delays-waiting-list"] tr[data-testid^="delays-row-"]',
    );
    expect(printed).toBeGreaterThan(before);
  });

  it("Transport prints everyone who needs transport", () => {
    const { before, printed } = grows(<OfficerScreen />, '[data-testid="ward-officer-need"] li');
    expect(printed).toBeGreaterThan(before);
  });

  it("the bed meeting agenda prints every row", () => {
    const { before, printed } = grows(<BedMeetingAgendaScreen />, "main li, section li");
    expect(printed).toBeGreaterThan(before);
  });
});

it("the ED board keeps its table on paper, with plain column headings", () => {
  const container = show(<EdScreen edId="rph" />);
  const table = () => container.querySelector('table[data-columns="handover"]');
  const people = () => table()?.querySelectorAll('tr[data-testid^="ward-ed-patient-"]').length ?? 0;
  const before = people();
  expect(before).toBeGreaterThan(0);
  expect(table()?.querySelector("th button")).not.toBeNull();
  print(true);
  expect(people()).toBeGreaterThanOrEqual(before);
  expect(table()?.querySelector("th button")).toBeNull();
  expect(table()?.querySelector("th")).toHaveTextContent("Patient");
});

describe("times are 24-hour on paper only", () => {
  it.each([
    ["Legal forms", () => <LegalFormsScreen />, "main table, section"],
    ["Movements", () => <MovementsScreen />, "table, ul"],
  ])("%s", (_name, page, selector) => {
    const container = show(page());
    // Words for a screen reader alone are never drawn on the sheet.
    const words = () =>
      [...container.querySelectorAll(selector)]
        .map((node) => {
          const copy = node.cloneNode(true) as Element;
          copy.querySelectorAll('.sr-only, [class*="srOnly"]').forEach((hidden) => hidden.remove());
          return copy.textContent;
        })
        .join(" ");
    const before = words();
    expect(before).toMatch(AM_PM);
    print(true);
    expect(words()).not.toMatch(AM_PM);
    expect(words()).toMatch(/\b[01]\d:\d\d|\b2[0-3]:\d\d/u);
    print(false);
    expect(words()).toBe(before);
  });
});

it("the Downtime pack prints one table per ward, each naming its ward in the repeating head", () => {
  const container = show(<DowntimePackScreen />);
  const heads = () => [...container.querySelectorAll("thead tr[data-downtime-ward-head]")];
  expect(heads()).toHaveLength(0);
  print(true);
  expect(heads().length).toBeGreaterThan(1);
  expect(new Set(heads().map((head) => head.textContent)).size).toBe(heads().length);
  expect(screen.getAllByTestId("ward-downtime-bed-list").length).toBeGreaterThan(0);
  print(false);
  expect(heads()).toHaveLength(0);
});
