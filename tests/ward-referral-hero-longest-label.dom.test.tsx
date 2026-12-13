import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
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

import { ReferralBoard } from "@/components/ward-management/referrals/referral-board";
import { WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

afterEach(cleanup);

describe("referral hero's longest figure", () => {
  it("is not repeated as a second figure (V3-5): the Next overdue banner carries the wait", () => {
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <ReferralBoard />
      </WardFlowProvider>,
    );
    expect(screen.queryByTestId("ward-referral-figure-oldest")).not.toBeInTheDocument();
  });
});
