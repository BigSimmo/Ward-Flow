import "@testing-library/jest-dom/vitest";
import { act, cleanup, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  usePathname: () => "/bedchart/ed/peel-ed",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn(), back: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));
// The hero's New referral shows only on a phone; off the phone the app bar's copy is the one button.
const device = vi.hoisted(() => ({ phone: true }));
vi.mock("@/components/wf", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/components/wf")>()),
  useIsPhone: () => device.phone,
}));
vi.mock("next/link", () => ({
  default: ({ children, href, ...rest }: { children: ReactNode; href: string }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

import { ToastProvider } from "@/components/wf/toast-provider";
import { EdOverview } from "@/components/ward-management/ed/ed-overview";
import { resetWardAccessStoreForTests, setWardAccess } from "@/components/ward-management/shell/ward-access-store";
import { setWardFeatureFlagOnDevice } from "@/components/ward-management/shell/ward-feature-flag-store";
import type { WardAccess } from "@/components/ward-management/ward-role-access";
import { WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

/** P142 (Josh, 27 Oct 2026, 10:12 PM AWST): Add patient beside the referral button on the ED home. Synthetic. */
const ED_DESK: WardAccess = { role: "ed", scope: { kind: "ed", edId: "peel-ed" } };
const department = (id: string, code: string, waiting: number) => ({
  id,
  name: `${code} Emergency Department`,
  code,
  service: "East Metro",
  waiting,
  longest: waiting ? "3h" : "—",
  breaches: 0,
});
const overview = (
  <ToastProvider>
    <WardFlowProvider initialNow={NOW_ANCHOR}>
      <EdOverview
        departmentId="peel-ed"
        departments={[department("peel-ed", "PEEL", 2)]}
        onBoard={2}
        chips={[]}
        highlight={null}
        onHighlight={() => {}}
        checks={[]}
        onRaiseReferral={() => {}}
      />
    </WardFlowProvider>
  </ToastProvider>
);

afterEach(() => {
  cleanup();
  device.phone = true;
  act(() => setWardFeatureFlagOnDevice("role-access", null));
  resetWardAccessStoreForTests();
});

describe("P142: the ED home offers Add patient", () => {
  it("shows Add patient beside Raise referral on a phone, going to /bedchart/people/new", () => {
    render(overview);
    const add = screen.getAllByTestId("ward-ed-add-patient")[0]!;
    expect(add).toHaveTextContent("Add patient");
    expect(add).toHaveAttribute("href", "/bedchart/people/new");
    const raise = screen.getAllByTestId("ward-ed-raise-referral-toggle")[0]!;
    // Page tops (Josh, 9 Nov 2026): both are chips in the hero's one chip row.
    expect(raise.closest("ul")).toBe(add.closest("ul"));
  });

  // Deep audit (4 Nov 2026): off the phone the app bar's New referral is always there, so the hero
  // does not repeat it.
  it("leaves the hero's New referral to the app bar off the phone", () => {
    device.phone = false;
    render(overview);
    expect(screen.getAllByTestId("ward-ed-add-patient")[0]).toHaveTextContent("Add patient");
    expect(screen.queryByTestId("ward-ed-raise-referral-toggle")).toBeNull();
  });

  // ED desk redesign (Josh, 30 Oct 2026): the hero's Raise referral repeated the app bar's New
  // referral, which opens the same slide-out, so the ED desk keeps only Add patient here. (Before
  // this, the test above ran on the ED desk; it now runs on the coordinator's, which keeps both.)
  it("keeps Add patient on the ED desk, without the hero's Raise referral", () => {
    act(() => setWardFeatureFlagOnDevice("role-access", true));
    act(() => setWardAccess(ED_DESK));
    render(overview);
    const add = screen.getAllByTestId("ward-ed-add-patient")[0]!;
    expect(add).toHaveAttribute("href", "/bedchart/people/new");
    expect(screen.queryByTestId("ward-ed-raise-referral-toggle")).toBeNull();
  });

  // Item 11 and item 1 (18 Dec 2026): one main (filled) button in the ED header, and the step says what it opens.
  it("makes Add patient the one filled button and Open next the quiet one", () => {
    act(() => setWardFeatureFlagOnDevice("role-access", true));
    act(() => setWardAccess(ED_DESK));
    render(
      <ToastProvider>
        <WardFlowProvider initialNow={NOW_ANCHOR}>
          <EdOverview
            departmentId="peel-ed"
            departments={[department("peel-ed", "PEEL", 2)]}
            onBoard={2}
            chips={[{ id: "past", label: "Over 24 h", value: 1, word: "over 24 h" }]}
            highlight={null}
            onHighlight={() => {}}
            checks={[]}
            onRaiseReferral={() => {}}
            onOpenNext={() => {}}
          />
        </WardFlowProvider>
      </ToastProvider>,
    );
    const add = screen.getAllByTestId("ward-ed-add-patient")[0]!;
    expect(add.className).toMatch(/chipMain/u);
    const next = screen.getByTestId("ward-ed-act-show");
    expect(next).toHaveTextContent(/^Open next: longest wait/u);
    expect(next.className).toMatch(/onHero/u);
    expect(next.className).not.toMatch(/light/u);
  });
});
