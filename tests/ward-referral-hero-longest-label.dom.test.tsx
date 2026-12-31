import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

/*
 * Mechanism review (1 Dec 2026), item 9: the referral hero's second figure says what it measures,
 * "Longest referral wait", not the bare "Longest wait" that other pages use for other things.
 * Synthetic seed data only.
 */

vi.mock("next/link", () => ({
  default: ({ children, href, ...rest }: { children: ReactNode; href: string }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

// The clinical seed queues several overdue referrals: by default only the first one the board asks
// about stays overdue, so the board shows exactly one. `all` makes every queued one overdue.
const overdue = vi.hoisted(() => ({ all: false, firstId: null as string | null }));
vi.mock("@/components/ward-management/referrals/referral-board-parts", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/components/ward-management/referrals/referral-board-parts")>();
  return {
    ...real,
    isOverdue: (...args: Parameters<typeof real.isOverdue>) => {
      if (overdue.all) return true;
      if (!real.isOverdue(...args)) return false;
      overdue.firstId ??= args[0].id;
      return args[0].id === overdue.firstId;
    },
  };
});

import { ReferralBoard } from "@/components/ward-management/referrals/referral-board";
import { WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

afterEach(() => {
  overdue.all = false;
  overdue.firstId = null;
  cleanup();
});

describe("referral hero's longest figure", () => {
  it("is not repeated as a second figure (V3-5): the Next overdue banner carries the wait", () => {
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <ReferralBoard />
      </WardFlowProvider>,
    );
    expect(screen.queryByTestId("ward-referral-figure-oldest")).not.toBeInTheDocument();
  });

  it("says one overdue wait once (LE-08): in the banner, with no count of 1 and no longest-wait line", () => {
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <ReferralBoard />
      </WardFlowProvider>,
    );
    const hero = screen.getByTestId("ward-referral-top");
    expect(screen.getByTestId("ward-referral-next")).toHaveTextContent(/Overdue by/);
    expect(within(hero).queryByTestId("ward-referral-figure-overdue")).not.toBeInTheDocument();
    expect(document.body).not.toHaveTextContent("Longest referral wait");
  });

  it("says the longest wait again once the banner moves on to a later overdue referral (LE-08)", () => {
    overdue.all = true;
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <ReferralBoard />
      </WardFlowProvider>,
    );
    const hero = screen.getByTestId("ward-referral-kpis");
    const overdueBy = () => screen.getByTestId("ward-referral-next").textContent;
    const oldest = overdueBy();
    expect(hero).not.toHaveTextContent("Longest referral wait");
    fireEvent.click(screen.getByTestId("ward-referral-next-overdue"));
    expect(overdueBy()).not.toBe(oldest);
    expect(screen.getByTestId("ward-referral-kpis")).toHaveTextContent("Longest referral wait");
  });
});
