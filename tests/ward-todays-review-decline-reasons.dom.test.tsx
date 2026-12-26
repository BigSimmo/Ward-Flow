import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

const made = vi.hoisted(() => ({ declines: [] as { at: number; unitId: string; reason?: string }[] }));
vi.mock("@/components/ward-management/review/todays-review-derivations", async (importActual) => {
  const actual = await importActual<typeof import("@/components/ward-management/review/todays-review-derivations")>();
  return {
    ...actual,
    todaysReview: (input: import("@/components/ward-management/review/todays-review-derivations").TodaysReviewInput) =>
      actual.todaysReview({
        ...input,
        declines: made.declines.map((decline) => ({ movement: { id: "WF-001" }, decline })) as never,
      }),
  };
});

import { BeforeHandoverReview, EverythingTodayGroup } from "@/components/ward-management/review/todays-review-screen";
import { WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { DECLINE_REASONS } from "@/components/ward-management/ward-model";
import { DECLINE_REASON_LABELS } from "@/components/ward-management/ward-referrals";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

const unit = seedWardFlowState().units[0]!;
const [first, second] = DECLINE_REASONS;
const words = (reason: (typeof DECLINE_REASONS)[number]) => DECLINE_REASON_LABELS[reason].toLowerCase();
const declines = (...reasons: (string | undefined)[]) =>
  reasons.map((reason, index) => ({ at: NOW_ANCHOR - 1 - index, unitId: unit.id, reason }));
const inProvider = (node: React.ReactNode) =>
  render(<WardFlowProvider initialNow={NOW_ANCHOR}>{node}</WardFlowProvider>);
const feedRow = () =>
  within(screen.getByTestId("review-everything-today")).getByText(new RegExp(`^${unit.name} declined`, "u"));

describe("R2-29-03: a ward's declines always carry their reasons", () => {
  it("Handover says how many declines today with every reason, and gives no advice", () => {
    made.declines = declines(first, first, first, second);
    inProvider(<BeforeHandoverReview />);
    const row = screen.getByTestId(`todo-declines-${unit.id}`);
    expect(row).toHaveTextContent(`${unit.name}: 4 declines today`);
    expect(row).toHaveTextContent(`Reasons: ${words(first)} 3, ${words(second)} 1.`);
    expect(document.body).not.toHaveTextContent(/worth raising/i);
  });

  it("Governance puts mixed, single and unshared reasons on the count's own line", () => {
    made.declines = declines(first, second, undefined);
    const mixed = inProvider(<EverythingTodayGroup />);
    expect(feedRow()).toHaveTextContent(
      `${unit.name} declined 3 referrals today: ${words(first)} 1, ${words(second)} 1, reason not shared 1`,
    );
    mixed.unmount();
    made.declines = declines(first);
    inProvider(<EverythingTodayGroup />);
    expect(feedRow()).toHaveTextContent(new RegExp(`: ${words(first)}$`, "u"));
  });
});
