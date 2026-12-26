import "@testing-library/jest-dom/vitest";
import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { CatchmentInHospitalCard } from "@/components/ward-management/community/catchment-in-hospital-card";
import { catchmentInHospital } from "@/components/ward-management/community/catchment-in-hospital";
import { COMMUNITY_TEAM_PAGES } from "@/components/ward-management/community/community-derivations";
import { WardAccessScope } from "@/components/ward-management/shell/ward-access";
import { resetWardAccessStoreForTests, setWardAccess } from "@/components/ward-management/shell/ward-access-store";
import { setWardFeatureFlagOnDevice } from "@/components/ward-management/shell/ward-feature-flag-store";
import { WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

/** REG-174 (Josh: "Dates-only list"): the person and the dates, never the ward. Synthetic seed only. */
const state = seedWardFlowState();
const team = COMMUNITY_TEAM_PAGES.find((candidate) => catchmentInHospital(state, candidate).length > 0)!;

afterEach(() => {
  setWardFeatureFlagOnDevice("role-access", null);
  resetWardAccessStoreForTests();
});

describe("Your catchment, in hospital", () => {
  it("lists the people and dates a team's desk is sent, with no ward", async () => {
    const expected = catchmentInHospital(state, team);
    expect(expected.length).toBeGreaterThan(0);
    setWardFeatureFlagOnDevice("role-access", true);
    setWardAccess({ role: "community", scope: { kind: "team", teamName: team.name } });
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <WardAccessScope>
          <CatchmentInHospitalCard team={team} now={NOW_ANCHOR} />
        </WardAccessScope>
      </WardFlowProvider>,
    );
    expect(await screen.findByRole("heading", { name: "Your catchment, in hospital" })).toBeInTheDocument();
    const rows = screen.getAllByTestId("ward-community-catchment-stay");
    expect(rows).toHaveLength(expected.length);
    const text = rows.map((row) => row.textContent).join("\n");
    expect(text).toContain(expected[0]!.person.umrn);
    expect(text).toMatch(/in hospital since/);
    for (const unit of state.units) expect(text).not.toContain(unit.name);
  });
});
