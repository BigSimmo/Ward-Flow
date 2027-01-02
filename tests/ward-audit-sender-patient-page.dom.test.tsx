// General audit, 2 January 2027, fault 23: the sending ward's patient page says how its referral
// stands, never "waiting for triage" after a team has declined. Synthetic data only.
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { useEffect } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { PatientNowScreen } from "@/components/ward-management/patients/patient-now-screen";
import { WardAccessScope } from "@/components/ward-management/shell/ward-access";
import { WardFlowProvider, useWardFlow } from "@/components/ward-management/ward-flow-provider";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import type { WardAccess } from "@/components/ward-management/ward-role-access";

import { FIXTURE_HISTORY } from "./helpers/ward-referral-history";

const desk = vi.hoisted(() => ({
  access: { role: "bed_manager", scope: { kind: "site", siteCode: "RPH" } } as unknown,
}));
vi.mock("next/navigation", () => ({
  usePathname: () => "/bedchart/people/PT-001",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn(), back: vi.fn(), prefetch: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("@/components/ward-management/ward-role-gate", async (original) => ({
  ...(await original<typeof import("@/components/ward-management/ward-role-gate")>()),
  useRouteRole: () => (desk.access as WardAccess).role,
}));
vi.mock("@/components/ward-management/shell/ward-access-store", async (original) => ({
  ...(await original<typeof import("@/components/ward-management/shell/ward-access-store")>()),
  useEffectiveWardAccess: () => desk.access,
}));

afterEach(cleanup);

const TEAM = "Midland Community Team";
const SITE = desk.access;
const WARD = { role: "ward", scope: { kind: "ward", unitIds: ["rph-adult-secure"] } };

/** An RPH ward refers to a community team, for a person with nothing else open. */
function Send() {
  const { dispatch, referrals } = useWardFlow();
  const sent = referrals.some((referral) => referral.patientId === "PT-001");
  useEffect(() => {
    if (sent) return;
    dispatch({
      type: "RECEIVE_REFERRAL",
      role: "ward",
      now: NOW_ANCHOR,
      patientId: "PT-001",
      ageBand: "Adult",
      destinations: [{ kind: "community_team", teamName: TEAM }],
      homeRegion: "Perth Metropolitan",
      suburb: { kind: "named", name: "Midland" },
      source: "psychiatric_ward",
      urgency: 2,
      originSiteCode: "RPH",
      originUnitId: "rph-adult-secure",
      actingUnitId: "rph-adult-secure",
      transportNeeded: false,
      ...FIXTURE_HISTORY,
    });
  }, [dispatch, sent]);
  return sent ? <output data-testid="sent">sent</output> : null;
}

const app = (page: boolean) => (
  <WardFlowProvider initialNow={NOW_ANCHOR}>
    <Send />
    {page ? (
      <WardAccessScope>
        <PatientNowScreen patientId="PT-001" />
      </WardAccessScope>
    ) : null}
  </WardFlowProvider>
);

describe("23: the sending site's patient page", () => {
  it("reads an unanswered referral as awaiting an answer, not waiting for triage", async () => {
    desk.access = WARD;
    const view = render(app(false));
    await screen.findByTestId("sent");
    desk.access = SITE;
    view.rerender(app(true));
    expect(await screen.findAllByText("Referred, awaiting answer", {}, { timeout: 5000 })).not.toHaveLength(0);
    expect(screen.queryByText("Referral waiting for triage")).toBeNull();
  });
});
