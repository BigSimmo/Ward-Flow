import type { ReactNode } from "react";

import { act, cleanup, fireEvent, render, renderHook, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/link", () => ({
  default: ({ children, href, ...rest }: { children: ReactNode; href: string }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

import { CommunityScreen } from "@/components/ward-management/community/community-screen";
import { communityTeamSlug } from "@/components/ward-management/community/community-derivations";
import { ALL_TEAMS_HREF } from "@/components/ward-management/community/community-screen-helpers";
import { registerDateLabel } from "@/components/ward-management/reference/register-date-label";
import { useMidlandDemoReferrals } from "@/components/ward-management/use-desk-nav-counts";
import { WardAccessScope } from "@/components/ward-management/shell/ward-access";
import { resetWardAccessStoreForTests, setWardAccess } from "@/components/ward-management/shell/ward-access-store";
import { setWardFeatureFlagOnDevice } from "@/components/ward-management/shell/ward-feature-flag-store";
import { useWardFlow, WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

/** 26 Dec 2026 audit fixes for the community team desk. Synthetic data only. */
const TEAM_NAME = "Mead Centre (Armadale)";
const TEAM_ID = communityTeamSlug(TEAM_NAME);

function SendAndDecline() {
  const { dispatch, referrals } = useWardFlow();
  const sent = referrals.find((referral) => referral.sendingTeamName === TEAM_NAME);
  return (
    <>
      <button
        type="button"
        onClick={() =>
          dispatch({
            type: "RECEIVE_REFERRAL",
            role: "community",
            now: NOW_ANCHOR,
            ageBand: "Adult",
            source: "community",
            sendingTeamName: TEAM_NAME,
            originSiteCode: "BTY",
            urgency: 2,
            destinations: [
              {
                kind: "psychiatric_ward",
                sex: "Female",
                gender: "Female",
                secureBedNeeded: false,
                involuntaryBedNeeded: false,
                highAcuityNursingNeeded: false,
              },
            ],
            homeRegion: "Perth Metropolitan",
            suburb: { kind: "named", name: "Armadale" },
            transportNeeded: false,
            history: "Synthetic referral.",
          })
        }
      >
        send
      </button>
      <button
        type="button"
        onClick={() =>
          dispatch({
            type: "DECLINE_REFERRAL",
            role: "coordinator",
            now: NOW_ANCHOR,
            destinationKind: "psychiatric_ward",
            referralId: sent!.id,
            reason: "no_suitable_bed",
          })
        }
      >
        decline
      </button>
    </>
  );
}

function renderTeam(teamId: string, extra?: ReactNode) {
  return render(
    <WardFlowProvider initialNow={NOW_ANCHOR}>
      {extra}
      <WardAccessScope>
        <CommunityScreen teamId={teamId} />
      </WardAccessScope>
    </WardFlowProvider>,
  );
}

afterEach(() => {
  cleanup();
  act(() => {
    setWardFeatureFlagOnDevice("role-access", null);
    resetWardAccessStoreForTests();
  });
});

describe("the team that sent a referral hears the answer (REG-48)", () => {
  it("shows Sent, waiting on Team home, then the decline as a notice there", () => {
    renderTeam(TEAM_ID, <SendAndDecline />);
    expect(screen.queryByText(/^Sent, waiting/)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "send" }));
    // A team with nothing recorded draws no Team home list until something is sent.
    const home = document.getElementById("tab-team")!;
    expect(within(home).getByText("Sent, waiting: 1")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "decline" }));
    expect(within(home).queryByText(/^Sent, waiting/)).toBeNull();
    const notices = within(home).getByTestId("ward-community-notices");
    expect(notices).toHaveTextContent("This referral was declined.");
    expect(notices).not.toHaveTextContent(/RF-/);
  });
});

describe("All community teams (SA-30)", () => {
  const teamsLink = () => document.querySelector(`a[href="${ALL_TEAMS_HREF}"]`);
  it("is offered to the coordinator and hidden from a desk held to one team", () => {
    renderTeam(TEAM_ID);
    expect(teamsLink()).not.toBeNull();
    cleanup();
    act(() => {
      setWardFeatureFlagOnDevice("role-access", true);
      setWardAccess({ role: "community", scope: { kind: "team", teamName: TEAM_NAME } });
    });
    renderTeam(TEAM_ID);
    expect(teamsLink()).toBeNull();
    cleanup();
    renderTeam("no-such-team");
    expect(screen.getByText("Community team not found")).toBeInTheDocument();
    expect(teamsLink()).toBeNull();
  });
});

describe("Midland's figures and dates", () => {
  it("opens the caseload on the reviews due when CTO reviews is pressed (REG-291)", () => {
    renderTeam("midland");
    fireEvent.click(screen.getByRole("button", { name: /CTO reviews/ }));
    expect(screen.getByRole("radio", { name: /CTO review due/ })).toBeChecked();
  });

  it("writes a contact register date the way other screens do (REG-216)", () => {
    expect(registerDateLabel("2026-09-11")).toMatch(/^11 Sept? 2026$/);
  });

  it("counts the Midland demo page's referrals only while no account is signed in (FE-18)", () => {
    const scope = { kind: "team", teamName: "Midland" } as const;
    const wrapper = ({ children }: { children: ReactNode }) => <WardFlowProvider>{children}</WardFlowProvider>;
    expect(renderHook(() => useMidlandDemoReferrals(scope), { wrapper }).result.current).toBeGreaterThan(0);
    vi.stubEnv("NEXT_PUBLIC_WARD_SHARED_ENABLED", "true");
    expect(renderHook(() => useMidlandDemoReferrals(scope)).result.current).toBeUndefined();
    vi.unstubAllEnvs();
  });
});
