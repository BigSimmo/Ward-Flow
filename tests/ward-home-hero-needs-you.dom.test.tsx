// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { CoordinatorScreen } from "@/components/ward-management/coordinator/coordinator-screen";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import { WardFlowProvider } from "@/components/ward-management/ward-flow-provider";

describe("Home hero gives one answer, said once (R-HOME-1, R3 U39)", () => {
  it("keeps the total and leaves the parts to the Act now and Referrals to decide heads", () => {
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <CoordinatorScreen />
      </WardFlowProvider>,
    );
    const answer = screen.getByTestId("hero-next-answer").textContent ?? "";
    // Controls 1 (C003): the title keeps only the total.
    expect(answer).toMatch(/^\d+ needs? you$/u);
    // R3 (5 Dec 2026): "N act now: ..." and "N to decide" repeated the list heads under the hero.
    expect(screen.queryByTestId("hero-next-detail")).toBeNull();
    expect(screen.queryByTestId("hero-decide-line")).toBeNull();
    // The overdue pointer, when there is one, names one referral and never repeats a count first.
    const overdue = screen.queryByTestId("hero-overdue-referral");
    if (overdue) expect(overdue.textContent ?? "").toMatch(/^Oldest referral to decide: Tier /u);
  });
});
