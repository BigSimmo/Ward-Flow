import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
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
function stubMedia(printing: boolean) {
  window.matchMedia = ((query: string) => ({
    matches: query === "print" ? printing : query.includes("min-width"),
    media: query,
    onchange: null,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
  })) as typeof window.matchMedia;
}

beforeEach(() => stubMedia(false));
afterEach(() => {
  cleanup();
  window.matchMedia = realMatchMedia;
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
