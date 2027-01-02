// Audit 40: the service page's "Where referrals landed" counts the referrals that asked a ward, as
// the services grid's "Not yet" does.
import { cleanup, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/link", () => ({
  default: ({ children, href, ...rest }: { children: ReactNode; href: string }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

import { StatisticsServiceScreen } from "@/components/ward-management/statistics/statistics-service-screen";
import { WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { NOW_ANCHOR, siteByCode } from "@/components/ward-management/ward-sites";

afterEach(cleanup);

describe("Statistics, one service: where referrals landed", () => {
  it("counts only referrals that asked a ward, so Not yet matches the services grid", () => {
    const { referrals } = seedWardFlowState();
    const own = referrals.filter((referral) => siteByCode(referral.originSiteCode)?.service === "East Metro");
    const askedWard = own.filter((referral) =>
      referral.destinations.some((arm) => arm.destination.kind === "psychiatric_ward"),
    );
    const notYet = askedWard.filter(
      (referral) => !referral.destinations.some((arm) => arm.acceptedUnitId !== undefined),
    );
    expect(own.length).toBeGreaterThan(askedWard.length);

    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <StatisticsServiceScreen serviceId="East Metro" />
      </WardFlowProvider>,
    );
    expect(screen.getByTestId("ward-statistics-service-placement-raised").textContent).toBe(String(askedWard.length));
    expect(screen.getByTestId("ward-statistics-service-placement-not-yet").textContent).toBe(String(notYet.length));
  });
});
