import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { ShortlistPanel } from "@/components/ward-management/coordinator/shortlist-panel";
import { wardAdmissions } from "@/components/ward-management/ward-admissions-seed";
import { useWardFlow, WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

// 24b (Josh, 5 Dec 2026): a forensic ward is never offered (D7, `forensicGate`; tests/ward-eligibility.test.ts
// and ward-eligibility-paths-agree.test.ts prove it, and the seeded network has none), and the list says where
// those admissions go. WF-012 is a seeded movement that always has a shortlist.
afterEach(cleanup);

function Harness() {
  const { movements, units, bedReleases, leaveBeds, referrals, now, dispatch, configuration } = useWardFlow();
  return (
    <ShortlistPanel
      movement={movements.find((candidate) => candidate.id === "WF-012")}
      now={now}
      units={units}
      bedReleases={bedReleases}
      leaveBeds={leaveBeds}
      admissions={wardAdmissions}
      referrals={referrals}
      selectedUnitId={undefined}
      onSelectUnit={() => {}}
      dispatch={dispatch}
      parallelReferralCap={configuration.parallelReferralCap}
    />
  );
}

describe("shortlist forensic pathway line (24b)", () => {
  it("says forensic admissions go through the court and prison pathway, ", () => {
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <Harness />
      </WardFlowProvider>,
    );
    expect(screen.getByTestId("ward-shortlist-forensic-note").textContent).toBe(
      "Forensic admissions go through the court and prison pathway.",
    );
  });
});
