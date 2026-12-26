// REG-225: with one decision due, the ward banner names it, also when the waiting referral its step
// opens is not that decision. Synthetic figures only.
import { render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";

import type { BedStateCounts } from "@/components/ward-management/ward-bed-states";
import { unitById } from "@/components/ward-management/ward-sites";
import { wardHeroTopParts, type WardHeroTopInput } from "@/components/ward-management/ward/ward-hero-top-parts";

function banner(over: Partial<WardHeroTopInput>) {
  const { wardAct } = wardHeroTopParts({
    unit: unitById("gry-adult-secure")!,
    states: { ready: 1, occupied: 1, beingMadeReady: 0 } as BedStateCounts,
    arrivalsToday: 0,
    openArrivals: vi.fn(),
    actNowCount: 0,
    decisionsDue: 1,
    decisionsOverdue: false,
    openNextDecision: vi.fn(),
    obsNotRecorded: 0,
    bedFilter: "all",
    pickBedFilter: vi.fn(),
    openShiftTodo: vi.fn(),
    ...over,
  });
  const { unmount } = render(<>{wardAct}</>);
  const words = [document.body.textContent, screen.getByTestId("ward-hero-act-now").textContent];
  unmount();
  return words;
}

it("names the one decision due beside a waiting referral that is not counted", () => {
  const morning = banner({ rollupOpen: true, waitingReferrals: 1, waitingBedRequests: 0 });
  expect(morning[0]).toContain("1 decision due: morning numbers");
  expect(morning[1]).toContain("Answer the referral");
  expect(banner({ rollupOpen: false, waitingReferrals: 1, waitingBedRequests: 0 })[0]).toContain(
    "1 decision due: a discharge",
  );
});

it("adds nothing where the button already names the decision, or several are due", () => {
  expect(banner({ waitingReferrals: 1, waitingBedRequests: 1 })[0]).not.toContain("due:");
  const alone = banner({ rollupOpen: true });
  expect(alone[0]).not.toContain("due:");
  expect(alone[1]).toContain("Confirm morning numbers");
  expect(banner({ decisionsDue: 3, waitingReferrals: 1, waitingBedRequests: 0 })[0]).not.toContain("due:");
});
