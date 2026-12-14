import { render, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  usePathname: () => "/bedchart/referrals",
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn(), back: vi.fn() }),
}));
vi.mock("next/link", () => ({
  default: ({ children, href, ...rest }: { children: ReactNode; href: string }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

const desk = vi.hoisted(() => ({ unitIds: [] as string[] }));
vi.mock("@/components/ward-management/shell/ward-access-store", async (original) => ({
  ...(await original<typeof import("@/components/ward-management/shell/ward-access-store")>()),
  useEffectiveWardAccess: () => ({ role: "ward", scope: { kind: "ward", unitIds: desk.unitIds } }),
}));

import { wardOffersOutsideQueue } from "@/components/ward-management/referrals/home-ward-offers";
import { WardOffersTable } from "@/components/ward-management/referrals/ward-offers-table";
import { WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import type { Movement } from "@/components/ward-management/ward-model";
import { ToastProvider } from "@/components/wf";

/** D-445 (Josh, 14 Dec 2026): a ward desk's "On your wait list" holds only offers referred to its wards. */
describe("Offers table: On your wait list on a ward desk", () => {
  it("leaves out an offer that was never referred to this desk's wards", () => {
    const state = seedWardFlowState("standard");
    const base = wardOffersOutsideQueue(state.movements, state.referrals)[0]!;
    const unitId = base.referredUnitIds[0]!;
    const elsewhere = state.units.find((unit) => unit.id !== unitId)!.id;
    desk.unitIds = [unitId];
    const toAnswer: Movement = { ...base, id: "WF-synthetic-to-answer" };
    const waitlisted = {
      ...base,
      id: "WF-synthetic-wait-listed",
      waitlistedUnitIds: [unitId],
      declines: [...base.declines, { unitId, at: NOW_ANCHOR - 60_000, reason: "no_suitable_bed" }],
    } as Movement;
    const notOurs: Movement = { ...base, id: "WF-synthetic-not-ours", referredUnitIds: [elsewhere] };
    render(
      <ToastProvider>
        <WardFlowProvider initialNow={NOW_ANCHOR}>
          <WardOffersTable
            movements={[toAnswer, waitlisted, notOurs]}
            referrals={state.referrals}
            units={state.units}
            patients={state.patients}
            now={NOW_ANCHOR}
          />
        </WardFlowProvider>
      </ToastProvider>,
    );
    const groups = screen.getAllByTestId("ward-offer-group");
    expect(groups.map((row) => row.textContent)).toEqual(["To answer 1", "On your wait list 1"]);
    expect(screen.getByTestId("ward-referral-board-ward-offer-WF-synthetic-wait-listed")).toBeInTheDocument();
    expect(screen.queryByTestId("ward-referral-board-ward-offer-WF-synthetic-not-ours")).toBeNull();
    expect(within(groups[1]!).getByText("On your wait list")).toBeInTheDocument();
  });

  function renderOffers(movements: Movement[], state: ReturnType<typeof seedWardFlowState>) {
    return render(
      <ToastProvider>
        <WardFlowProvider initialNow={NOW_ANCHOR}>
          <WardOffersTable
            movements={movements}
            referrals={state.referrals}
            units={state.units}
            patients={state.patients}
            now={NOW_ANCHOR}
          />
        </WardFlowProvider>
      </ToastProvider>,
    );
  }

  it("scopes rows and the heading count even when only one group has rows", () => {
    const state = seedWardFlowState("standard");
    const base = wardOffersOutsideQueue(state.movements, state.referrals)[0]!;
    const unitId = base.referredUnitIds[0]!;
    const elsewhere = state.units.find((unit) => unit.id !== unitId)!.id;
    desk.unitIds = [unitId];
    const waitlisted = {
      ...base,
      id: "WF-synthetic-only-wait-listed",
      waitlistedUnitIds: [unitId],
      declines: [...base.declines, { unitId, at: NOW_ANCHOR - 60_000, reason: "no_suitable_bed" }],
    } as Movement;
    const notOurs: Movement = { ...base, id: "WF-synthetic-other-ward", referredUnitIds: [elsewhere] };
    renderOffers([waitlisted, notOurs], state);
    expect(screen.getByTestId("ward-referral-board-ward-offer-WF-synthetic-only-wait-listed")).toBeInTheDocument();
    expect(screen.queryByTestId("ward-referral-board-ward-offer-WF-synthetic-other-ward")).toBeNull();
    expect(screen.getByRole("heading", { level: 2 }).textContent).toMatch(/Offered to your ward\s*1/);
  });

  it("shows nothing when no offer was referred to this desk's wards", () => {
    const state = seedWardFlowState("standard");
    const base = wardOffersOutsideQueue(state.movements, state.referrals)[0]!;
    const unitId = base.referredUnitIds[0]!;
    const elsewhere = state.units.find((unit) => unit.id !== unitId)!.id;
    desk.unitIds = [unitId];
    const notOurs: Movement = { ...base, id: "WF-synthetic-none-ours", referredUnitIds: [elsewhere] };
    renderOffers([notOurs], state);
    expect(screen.queryByTestId("ward-referral-board-ward-offers")).toBeNull();
  });
});
