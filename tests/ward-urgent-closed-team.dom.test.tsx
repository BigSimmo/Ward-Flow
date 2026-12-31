import { render, screen } from "@testing-library/react";
import { it, expect, vi } from "vitest";
import { ReferralRowNotes } from "@/components/ward-management/referrals/referral-no-reply-flag";
import type { Referral } from "@/components/ward-management/ward-model";

vi.mock("@/components/ward-management/ward-flow-provider", () => ({
  useOptionalWardFlowSelect: () => ({
    dayZero: new Date("2026-11-01T16:00:00Z"),
    units: [],
    configuration: {
      referralDecisionTargetMinutes: 120,
      communityTeamHours: {
        Synthetic: { week: Array(7).fill({ open: 480, close: 960 }), closedPublicHolidays: false, closedDates: [] },
      },
    },
  }),
}));

it.each([1, 2])("shows a newly sent tier %i warning only until reopening", (urgency) => {
  const referral = {
    id: "synthetic",
    urgency,
    raisedAt: 1140,
    destinations: [
      { destination: { kind: "community_team", teamName: "Synthetic" }, state: "queued", referredAt: 1140 },
    ],
  } as unknown as Referral;
  const row = (now: number) => <ReferralRowNotes referral={referral} now={now} testIdPrefix="row" />;
  const { rerender } = render(row(1141));
  expect(screen.getByTestId("row-no-reply-synthetic-closed")).toBeInTheDocument();
  rerender(row(1440 + 480));
  expect(screen.queryByTestId("row-no-reply-synthetic-closed")).toBeNull();
});
