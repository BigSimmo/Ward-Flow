import { fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

/*
 * Referrals desk views (Josh, 31 Oct 2026): the ED desk's branches on the one real board. An ED
 * desk leads with the open journeys it raised, names its own department and offers no bed meeting
 * list; the highlights, runway and empty decision pane show only while an ED review is asked of
 * it. The coordinator's board stays as it was. Synthetic seed data only.
 */
const desk = vi.hoisted(() => ({
  role: "ed" as "ed" | "coordinator",
  phone: false,
}));
const push = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({
  usePathname: () => "/bedchart/referrals",
  useRouter: () => ({ push, replace: vi.fn(), prefetch: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("@/components/wf", async (original) => ({
  ...(await original<typeof import("@/components/wf")>()),
  useIsPhone: () => desk.phone,
}));
vi.mock("@/components/ward-management/ward-role-gate", async (original) => ({
  ...(await original<typeof import("@/components/ward-management/ward-role-gate")>()),
  useRouteRole: () => desk.role,
}));
vi.mock("@/components/ward-management/shell/ward-access-store", async (original) => ({
  ...(await original<typeof import("@/components/ward-management/shell/ward-access-store")>()),
  useEffectiveWardAccess: () => ({
    role: desk.role,
    scope: desk.role === "ed" ? { kind: "ed", edId: "peel-ed" } : { kind: "statewide" },
  }),
}));
afterEach(() => {
  desk.role = "ed";
  desk.phone = false;
  push.mockClear();
});

import { ReferralBoard } from "@/components/ward-management/referrals/referral-board";
import { useWardFlow, WardFlowOverride, WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import type { Referral } from "@/components/ward-management/ward-model";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import { isOverdue } from "@/components/ward-management/referrals/referral-board-parts";

const seed = seedWardFlowState();
const peelOpen = seed.movements.filter(
  (movement) => movement.originEdId === "peel-ed" && !movement.closure && !movement.edOutcome,
);
const oneQueued = seed.referrals.filter((referral) => referral.id === "RF-001");

function Board({ referrals }: { referrals: Referral[] }) {
  const value = useWardFlow();
  return (
    <WardFlowOverride value={{ ...value, referrals }}>
      <ReferralBoard />
    </WardFlowOverride>
  );
}

function renderBoard(referrals: Referral[]) {
  return render(
    <WardFlowProvider initialNow={NOW_ANCHOR}>
      <Board referrals={referrals} />
    </WardFlowProvider>,
  );
}

describe("Referrals, ED desk", () => {
  it("leads with what this ED raised and leaves out the coordinator's tools when nothing is asked of it", () => {
    expect(peelOpen.length).toBeGreaterThan(0);
    renderBoard([]);
    const hero = screen.getByTestId("ward-referral-kpis");
    // D-285: a plain title that carries the department; no uppercase label above it.
    expect(
      within(hero).getByRole("heading", { name: new RegExp(`${peelOpen.length} raised from Peel ED$`) }),
    ).toBeTruthy();
    expect(within(hero).queryByText(/^Referrals · /)).toBeNull();
    expect(hero.textContent).toContain("ED reviews asked of you");
    expect(hero.textContent).not.toContain("median");
    expect(screen.queryByTestId("ward-referral-meeting")).toBeNull();
    expect(screen.queryByTestId("ward-referral-next-overdue")).toBeNull();
    expect(screen.queryAllByTestId(/^ward-referral-highlight-/)).toEqual([]);
    // D-285: one set. The Open tab counts the rows it lists; no empty queue list sits under them.
    expect(screen.getByRole("tab", { name: new RegExp(`^Open\\D*${peelOpen.length}`) })).toBeTruthy();
    expect(screen.queryByText("No referrals queued.")).toBeNull();
    expect(document.querySelector("[data-kbd-hint]")).toBeNull();

    const raised = screen.getByTestId("ward-referral-ed-raised");
    expect(within(raised).getByRole("heading", { name: /Open referrals/ })).toBeTruthy();
    // Long lists open on their first eight rows.
    expect(within(raised).getAllByRole("link", { name: /^Movement, / })).toHaveLength(Math.min(peelOpen.length, 8));
    if (peelOpen.length > 8) expect(within(raised).getByRole("button", { name: /^Show all \d+$/ })).toBeTruthy();

    // No ED review asked and nothing chosen: no decision drawer (drawer review, 6 Nov 2026).
    expect(screen.queryByTestId("ward-referral-detail")).toBeNull();
  });

  it("keeps Next overdue, the highlights and the decision drawer while an ED review is asked of it", () => {
    renderBoard(oneQueued);
    const hero = screen.getByTestId("ward-referral-kpis");
    expect(hero.textContent).toContain("1 ED review asked of you");
    // D-285: Next overdue is the act card, shown while an ED review asked of this ED is overdue.
    expect(screen.queryByTestId("ward-referral-next-overdue") !== null).toBe(isOverdue(oneQueued[0]!, NOW_ANCHOR));
    expect(screen.queryByTestId("ward-referral-meeting")).toBeNull();
    expect(screen.getAllByTestId(/^ward-referral-highlight-/).length).toBeGreaterThan(0);
    // Drawer review (6 Nov 2026): the review opens in the drawer once chosen.
    fireEvent.click(screen.getAllByTestId(/^ward-referral-board-select-(?!decided)/)[0]!);
    expect(screen.getByTestId("ward-referral-detail")).toBeInTheDocument();
  });

  it("leaves M, the bed meeting key, off on the ED desk", () => {
    // Josh, 31 Oct 2026 (answer 35).
    renderBoard(oneQueued);
    fireEvent.keyDown(window, { key: "m" });
    expect(screen.queryByTestId("ward-referral-meeting")).toBeNull();
    fireEvent.keyDown(window, { key: "?" });
    const keys = screen.getByRole("dialog", { name: "Keyboard shortcuts" });
    expect(within(keys).queryByText(/^Bed meeting/)).toBeNull();
  });

  it("says its own department on the phone, with where its journeys stand and no bed meeting list", () => {
    desk.phone = true;
    renderBoard([]);
    const hero = screen.getByTestId("ward-referral-phone-hero");
    expect(within(hero).getByRole("heading", { name: /raised from Peel ED/ })).toBeTruthy();
    expect(within(hero).getByText("Finding a ward")).toBeTruthy();
    expect(within(hero).getByText("Accepted")).toBeTruthy();
    const noWard = peelOpen.filter((movement) => movement.acceptedUnitId === undefined).length;
    expect(within(screen.getByTestId("ward-referral-phone-ed-no-ward")).getByText(String(noWard))).toBeTruthy();
    expect(within(hero).queryByRole("link", { name: /^Bed meeting/ })).toBeNull();
    expect(within(hero).queryByRole("button", { name: /Next overdue/ })).toBeNull();
    expect(screen.getByTestId("ward-referral-ed-raised")).toBeTruthy();
  });
});

describe("Referrals, coordinator desk is unchanged by the ED branches", () => {
  it("keeps its Queue tab and the key hint row under the queue (D-285 changes the desks only)", () => {
    desk.role = "coordinator";
    renderBoard(oneQueued);
    expect(screen.getByRole("tab", { name: /^Queue\D*1/ })).toBeTruthy();
    expect(document.querySelector("[data-kbd-hint]")).not.toBeNull();
  });

  it("keeps the statewide hero, the bed meeting list and no raised section", () => {
    desk.role = "coordinator";
    renderBoard(oneQueued);
    const hero = screen.getByTestId("ward-referral-kpis");
    expect(within(hero).getByText("Referrals")).toBeTruthy();
    expect(within(hero).getByText("1 awaiting decision")).toBeTruthy();
    expect(screen.queryByTestId("ward-referral-ed-raised")).toBeNull();
    // Page tops (Josh, 9 Nov 2026): the bed meeting agenda is the slate's first quick chip, a link.
    expect(within(hero).getByRole("link", { name: /Bed meeting/ })).toHaveAttribute(
      "href",
      "/bedchart/bed-meeting/agenda#agenda-referrals",
    );
    // R5 fold (Josh, 3 Nov 2026): M still opens the agenda at its referrals.
    push.mockClear();
    fireEvent.keyDown(window, { key: "m" });
    expect(push).toHaveBeenCalledWith("/bedchart/bed-meeting/agenda#agenda-referrals");
  });
});
