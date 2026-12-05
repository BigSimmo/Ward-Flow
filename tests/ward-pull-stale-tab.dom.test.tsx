import { act, cleanup, render, screen } from "@testing-library/react";
import { useState, type ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/link", () => ({
  default: ({ children, href, ...rest }: { children: ReactNode; href: string }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

import { PullAcceptedReferral } from "@/components/ward-management/referrals/pull-accepted-referral";
import { acceptedReferralsAwaitingPull } from "@/components/ward-management/referrals/accepted-ward-referral";
import {
  OTHER_TAB_DAY_NOTICE,
  markOtherTabChangedDay,
  resetOtherTabDayForTests,
} from "@/components/ward-management/shell/ward-other-tab-day";
import { WardFlowProvider, useWardFlow } from "@/components/ward-management/ward-flow-provider";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import { ToastProvider } from "@/components/wf";

/** MECH-12 (30 Nov 2026 stress test): a tab known to be stale does not offer a working Pull the bed. */
function PullFirst() {
  const value = useWardFlow();
  const [item] = useState(() =>
    acceptedReferralsAwaitingPull(value.referrals, value.units, value.movements).find((entry) => entry.startsJourney),
  );
  return item ? <PullAcceptedReferral item={item} onDone={() => {}} /> : <p>Nothing to pull</p>;
}

const mount = () =>
  render(
    <ToastProvider>
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <PullFirst />
      </WardFlowProvider>
    </ToastProvider>,
  );

describe("Pull the bed in a stale tab (MECH-12)", () => {
  afterEach(() => {
    cleanup();
    resetOtherTabDayForTests();
  });

  it("gives no stale reason while the tab is current", () => {
    mount();
    expect(screen.queryByText(OTHER_TAB_DAY_NOTICE)).toBeNull();
  });

  it("disables the pull and says why once another tab has split the day", () => {
    mount();
    act(() => markOtherTabChangedDay());
    expect(screen.getByTestId("ward-pull-accepted-confirm")).toHaveAttribute("aria-disabled", "true");
    expect(screen.getByText(OTHER_TAB_DAY_NOTICE)).toBeInTheDocument();
  });
});
