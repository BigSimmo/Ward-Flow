import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { ReferralMatchView } from "@/components/ward-management/referrals/referral-match";
import { useWardFlow, WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import type { Referral } from "@/components/ward-management/ward-model";
import { allUnits, NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import { UNDER_18_ADULT_WARD_NOTICE } from "@/components/ward-management/ward-under-18-adult-ward";

/* Clinical sitting 26 Dec 2026, Q27c and REG-26: a ward for another age group warns, then needs a reason. */
function Match({ ageBand }: { ageBand: Referral["ageBand"] }) {
  const { referrals, now, dispatch, rejections } = useWardFlow();
  const waiting = referrals.find(
    (referral) =>
      referral.destinations.length === 1 &&
      referral.destinations[0]!.destination.kind === "psychiatric_ward" &&
      referral.destinations[0]!.state === "queued",
  )!;
  return (
    <ReferralMatchView
      referral={{ ...waiting, ageBand }}
      units={allUnits()}
      now={now}
      dispatch={dispatch}
      rejections={rejections}
    />
  );
}
function pick(ageBand: Referral["ageBand"], unitId: string) {
  render(
    <WardFlowProvider initialNow={NOW_ANCHOR}>
      <Match ageBand={ageBand} />
    </WardFlowProvider>,
  );
  fireEvent.click(screen.getByTestId(`ward-referral-match-phone-cand-${unitId}`));
}
const youth = allUnits().find((unit) => unit.cohort === "Youth")!;
const adult = allUnits().find((unit) => unit.cohort === "Adult" && !unit.forensic)!;

describe("choosing a ward for another age group", () => {
  afterEach(cleanup);

  it("lists the youth unit for an older adult only under Does not fit, and asks for a reason", () => {
    pick("Older adult", youth.id);
    expect(screen.getByText("Does not fit: ask only with a reason")).toBeVisible();
    expect(screen.queryByRole("button", { name: `Accept at ${youth.name}` })).toBeNull();
    expect(screen.queryByTestId("ward-referral-match-under-18")).toBeNull();
  });

  it("shows the approved under 18 notice before a young person's adult ward is chosen", () => {
    pick("Youth", adult.id);
    expect(screen.getByTestId("ward-referral-match-under-18")).toHaveTextContent(UNDER_18_ADULT_WARD_NOTICE);
  });
});
