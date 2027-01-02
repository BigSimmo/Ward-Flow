// Audit 55: with no travel time recorded, the service page says "Not recorded", never a good "0".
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
import { outOfAreaLedger } from "@/components/ward-management/ward-referrals";
import { allUnits, NOW_ANCHOR, siteByCode } from "@/components/ward-management/ward-sites";

afterEach(cleanup);

describe("Statistics, one service: travel times never recorded", () => {
  it("says Not recorded for out of area", () => {
    const units = allUnits().filter((unit) => siteByCode(unit.siteCode)?.service === "East Metro");
    const ledger = outOfAreaLedger(seedWardFlowState().admissions, units, NOW_ANCHOR);
    expect(ledger.entries).toHaveLength(0);
    expect(ledger.notBanded).toBeGreaterThan(0);

    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <StatisticsServiceScreen serviceId="East Metro" />
      </WardFlowProvider>,
    );
    expect(screen.getByTestId("ward-statistics-service-exec-ooa").textContent).toBe("Not recorded");
    expect(screen.getByTestId("ward-statistics-service-out-of-area-value").textContent).toBe("Not recorded");
  });
});
