import "@testing-library/jest-dom/vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { TimelineTab } from "@/components/ward-management/referrals/referral-panel-tabs";
import { WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { formatInstantWithDay } from "@/components/ward-management/ward-clock";
import type { Referral } from "@/components/ward-management/ward-model";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

vi.mock("next/navigation", () => ({
  usePathname: () => "/bedchart/referrals",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

/** FE-15 (Josh, 26 Dec 2026): record a call from the Timeline, and show a promised time there. */
const NOW = NOW_ANCHOR;
const seed = seedWardFlowState();
const unit = seed.units[0]!;
const base = seed.referrals.find((referral) => referral.id === "RF-005")!;
const referral: Referral = {
  ...base,
  destinations: [
    {
      destination: {
        kind: "psychiatric_ward",
        unitId: unit.id,
        sex: "Male",
        secureBedNeeded: false,
        involuntaryBedNeeded: false,
        highAcuityNursingNeeded: false,
      },
      state: "queued",
      commitments: [
        { unitId: unit.id, step: "promised", promisedFor: NOW + 60, at: NOW - 5, by: "Bed coordinator" },
        { unitId: unit.id, nextCallbackAt: NOW + 24 * 60, at: NOW - 4, by: "Bed coordinator" },
      ],
    },
  ],
};

function draw(readOnly = false, shown = referral) {
  render(
    <WardFlowProvider initialNow={NOW}>
      <TimelineTab referral={shown} units={seed.units} now={NOW} readOnly={readOnly} />
    </WardFlowProvider>,
  );
}

describe("the referral Timeline", () => {
  it("shows the promised time and the next callback time", () => {
    draw();
    const rail = within(screen.getByRole("list", { name: "Referral timeline" }));
    expect(
      rail.getByText(`${unit.name}: Promised by ${formatInstantWithDay(NOW + 60, NOW)} (Bed coordinator)`),
    ).toBeInTheDocument();
    expect(
      rail.getByText(
        `${unit.name}: Next callback booked for ${formatInstantWithDay(NOW + 24 * 60, NOW)} (Bed coordinator)`,
      ),
    ).toBeInTheDocument();
  });

  it("opens the existing call and commitment forms from Record a call", async () => {
    draw();
    expect(screen.queryByTestId(`ward-referral-owner-calls-${referral.id}`)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Record a call" }));
    expect(await screen.findByTestId(`ward-referral-call-log-${referral.id}`)).toBeInTheDocument();
    expect(await screen.findByTestId(`ward-referral-commitments-${referral.id}`)).toBeInTheDocument();
  });

  it("offers no call on a read-only board or a withdrawn referral", () => {
    draw(true);
    draw(false, {
      ...referral,
      destinations: referral.destinations.map((arm) => ({ ...arm, withdrawnAt: NOW - 1 })),
    });
    expect(screen.queryByRole("button", { name: "Record a call" })).toBeNull();
  });
});
