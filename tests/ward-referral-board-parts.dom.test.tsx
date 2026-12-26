import "@testing-library/jest-dom/vitest";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ReferralAlerts } from "@/components/ward-management/referrals/referral-alerts";
import { wardArm } from "@/components/ward-management/referrals/referral-board-parts";
import { referrals } from "@/components/ward-management/ward-movements";

const wardReferral = referrals.find((referral) =>
  referral.destinations.some(
    (arm) => arm.destination.kind === "psychiatric_ward" && arm.state === "queued" && arm.withdrawnAt === undefined,
  ),
)!;

describe("Referrals board parts", () => {
  it("reads the live ward request when an earlier ward request was already declined", () => {
    const live = wardReferral.destinations.find((arm) => arm.destination.kind === "psychiatric_ward")!;
    const declined = { ...live, state: "declined" as const, decidedAt: wardReferral.raisedAt + 1 };
    const referral = { ...wardReferral, destinations: [declined, live] };
    expect(wardArm(referral)?.arm).toBe(live);
  });
});

it("labels the unknown legal-status chip without mislabelling it as an unknown risk assessment", () => {
  render(
    <ReferralAlerts
      referral={{ ...wardReferral, intake: { ...wardReferral.intake!, legalStatus: "Not recorded", riskFlags: [] } }}
      readmission={null}
    />,
  );
  expect(screen.getByRole("group", { name: "Alerts" })).toHaveTextContent("Legal status not recorded");
  expect(screen.queryByText("Alerts not recorded")).toBeNull();
});
