import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { urgencyTierLabel } from "@/components/ward-management/ward-priority";
import { WaitingUrgencyRaise } from "@/components/ward-management/movements/waiting-urgency-raise";
import { seedWardFlowState, wardFlowReducer } from "@/components/ward-management/ward-flow-reducer";
import type { Referral } from "@/components/ward-management/ward-model";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

/* FE-19 (clinical sitting 26 Dec 2026): the sending team may raise the urgency while it waits. */
const context = { dispatch: vi.fn(() => ({ status: "accepted" })), worldGeneration: 1, now: NOW_ANCHOR };
vi.mock("@/components/ward-management/ward-flow-provider", async (original) => ({
  ...(await original<typeof import("@/components/ward-management/ward-flow-provider")>()),
  useWardFlow: () => context,
  useWardFlowSelect: () => context,
  useWardFlowClock: () => context.now,
}));
vi.mock("next/navigation", () => ({
  usePathname: () => "/bedchart/community/synthetic-team",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

const seed = seedWardFlowState();
const waiting = {
  ...seed.referrals.find((referral) => referral.source === "community")!,
  id: "RF-FE19",
  urgency: 3 as const,
  urgencyRaises: undefined,
  sendingTeamName: "Synthetic team",
  destinations: [
    {
      destination: { kind: "community_team", teamName: "Synthetic other team" },
      state: "queued",
      referredAt: NOW_ANCHOR - 60,
    },
  ],
} as unknown as Referral;
const state = { ...seed, referrals: [waiting, ...seed.referrals] };
const raise = (extra: Record<string, unknown>) =>
  wardFlowReducer(state, {
    type: "RAISE_REFERRAL_URGENCY",
    role: "community",
    now: NOW_ANCHOR,
    referralId: waiting.id,
    urgency: 1,
    actingPlaceId: "Synthetic team",
    ...extra,
  } as Parameters<typeof wardFlowReducer>[1]);
const held = (next: typeof state) => next.referrals.find((referral) => referral.id === waiting.id)!;

describe("raising the urgency of a waiting request", () => {
  beforeEach(() => context.dispatch.mockClear());
  afterEach(cleanup);

  it("records the higher level and keeps the first one", () => {
    const after = held(raise({ reason: "reassessed" }) as typeof state);
    expect(after.urgency).toBe(1);
    expect(after.urgencyRaises).toEqual([expect.objectContaining({ from: 3, to: 1, at: NOW_ANCHOR })]);
  });

  it.each([
    ["a lower or equal level", { urgency: 3 }],
    ["another team", { actingPlaceId: "Another synthetic team" }],
    ["a ward", { role: "ward", actingPlaceId: seed.units[0]!.id }],
  ])("refuses %s", (_name, extra) => {
    expect(held(raise(extra) as typeof state).urgency).toBe(3);
  });

  it("shows the level now and first sent, and offers only higher levels", () => {
    render(
      <WaitingUrgencyRaise
        referral={{ id: "RF-FE19", sendingTeamName: "Synthetic team", urgency: 2, firstUrgency: 3 }}
        patientWho="Synthetic person"
      />,
    );
    const box = screen.getByTestId("waiting-urgency-RF-FE19");
    expect(box).toHaveTextContent(/first sent as/);
    fireEvent.click(within(box).getByRole("button", { name: "Raise urgency" }));
    fireEvent.click(within(box).getByRole("combobox", { name: /^More urgent level for Synthetic person/u }));
    const levels = screen.getAllByRole("option");
    expect(levels.map((option) => option.textContent)).toEqual([urgencyTierLabel(1)]);
    fireEvent.click(levels[0]!);
    fireEvent.click(within(box).getByRole("button", { name: "Record higher urgency" }));
    expect(context.dispatch).toHaveBeenCalledWith(
      expect.objectContaining({
        type: "RAISE_REFERRAL_URGENCY",
        role: "community",
        referralId: "RF-FE19",
        urgency: 1,
        actingPlaceId: "Synthetic team",
      }),
    );
  });

  it("offers nothing more at the most urgent level", () => {
    render(
      <WaitingUrgencyRaise
        referral={{ id: "RF-FE19", sendingTeamName: "Synthetic team", urgency: 1, firstUrgency: 1 }}
        patientWho="Synthetic person"
      />,
    );
    expect(screen.queryByRole("button", { name: "Raise urgency" })).not.toBeInTheDocument();
  });
});
