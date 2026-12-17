import "@testing-library/jest-dom/vitest";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { HandoverPage } from "@/components/ward-management/handover/handover-page";
import { WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

vi.mock("next/navigation", () => ({
  usePathname: () => "/bedchart/handover",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn(), back: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("next/link", () => ({
  default: ({ children, href }: { children: React.ReactNode; href: string }) => <a href={href}>{children}</a>,
}));

const realMatchMedia = window.matchMedia;
const printListeners = new Set<() => void>();
function stubMedia(printing: boolean) {
  window.matchMedia = ((query: string) => ({
    matches: query === "print" ? printing : query.includes("min-width") && !query.includes("max-width"),
    media: query,
    onchange: null,
    addEventListener: (_type: string, notify: () => void) => {
      if (query === "print") printListeners.add(notify);
    },
    removeEventListener: (_type: string, notify: () => void) => {
      if (query === "print") printListeners.delete(notify);
    },
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
}

beforeEach(() => stubMedia(false));
afterEach(() => {
  cleanup();
  printListeners.clear();
  window.matchMedia = realMatchMedia;
});

it("includes collapsed rows during native print and restores the screen collapse afterwards", () => {
  render(
    <WardFlowProvider initialNow={NOW_ANCHOR}>
      <HandoverPage />
    </WardFlowProvider>,
  );
  const group = screen.getAllByTestId(/^ward-handover-group-/)[0]!;
  const rows = () => Array.from(group.querySelectorAll("tr[data-row-id]"), (row) => row.getAttribute("data-row-id"));
  const visible = rows();
  expect(visible.length).toBeGreaterThan(0);
  fireEvent.click(within(group).getByRole("button", { expanded: true }));
  expect(rows()).toHaveLength(0);
  const changePrint = (printing: boolean) =>
    act(() => {
      stubMedia(printing);
      printListeners.forEach((notify) => notify());
    });
  changePrint(true);
  expect(rows()).toEqual(expect.arrayContaining(visible));
  changePrint(false);
  expect(rows()).toHaveLength(0);
});

// Codex review of PR 1828: V2-24 folds each group to its first rows on screen, but paper never folds.
it("prints every row of a folded group, with no Show more row", () => {
  render(
    <WardFlowProvider initialNow={NOW_ANCHOR}>
      <HandoverPage />
    </WardFlowProvider>,
  );
  const folded = screen.queryAllByRole("button", { name: /^Show \d+ more/ }).length;
  cleanup();
  stubMedia(true);
  render(
    <WardFlowProvider initialNow={NOW_ANCHOR}>
      <HandoverPage />
    </WardFlowProvider>,
  );
  expect(folded).toBeGreaterThan(0);
  expect(screen.queryAllByRole("button", { name: /^Show \d+ more/ })).toHaveLength(0);
});
