import "@testing-library/jest-dom/vitest";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { useEffect, type ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  usePathname: () => "/bedchart/community/midland",
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
}));
vi.mock("next/link", () => ({
  default: ({ children, href, ...rest }: { children: ReactNode; href: string }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

import { communityHubLists, communityTeamById } from "@/components/ward-management/community/community-derivations";
import { CommunityScreen } from "@/components/ward-management/community/community-screen";
import { resetWardAccessStoreForTests, setWardAccess } from "@/components/ward-management/shell/ward-access-store";
import { setWardFeatureFlagOnDevice } from "@/components/ward-management/shell/ward-feature-flag-store";
import { useDeskNavCounts } from "@/components/ward-management/use-desk-nav-counts";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { WardFlowProvider, useWardFlow } from "@/components/ward-management/ward-flow-provider";
import { resolveSubjectPatient } from "@/components/ward-management/ward-patient-resolver";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import { WF_PHONE_QUERY } from "@/components/wf";

/* D-686 (Q73): the Midland team page reads the same live records as every other community team.
   D-497 item 2: someone in hospital shows dates only. Synthetic data only. */
const SEED = seedWardFlowState();
const MIDLAND = communityTeamById("midland")!;
const LISTS = communityHubLists(SEED.admissions, MIDLAND, SEED.referrals);

/** A referral that asked Midland five days ago, so it is past every tier's answer time. */
function AskMidland() {
  const { dispatch } = useWardFlow();
  useEffect(() => {
    dispatch({
      type: "RECEIVE_REFERRAL",
      role: "coordinator",
      now: NOW_ANCHOR - 5 * 24 * 60,
      ageBand: "Adult",
      source: "community",
      originSiteCode: "BTY",
      urgency: 1,
      destinations: [{ kind: "community_team", teamName: "Midland" }],
      homeRegion: "Perth Metropolitan",
      suburb: { kind: "named", name: "Bentley" },
      transportNeeded: false,
      history: "Synthetic referral.",
    });
  }, [dispatch]);
  return null;
}

function MenuCount() {
  return <output data-testid="menu-count">{useDeskNavCounts().referrals?.value}</output>;
}

function renderMidland({ ask = false } = {}) {
  act(() => {
    setWardFeatureFlagOnDevice("role-access", true);
    setWardAccess({ role: "community", scope: { kind: "team", teamName: "Midland" } });
  });
  render(
    <WardFlowProvider initialNow={NOW_ANCHOR}>
      {ask ? <AskMidland /> : null}
      <MenuCount />
      <CommunityScreen teamId="midland" />
    </WardFlowProvider>,
  );
}

function onPhone() {
  vi.stubGlobal(
    "matchMedia",
    vi.fn((query: string) => ({
      matches: query === WF_PHONE_QUERY,
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  );
}

/** Every ward name and legal status the in-hospital people carry in the records. */
const HIDDEN = [
  ...new Set(
    LISTS.currentlyAdmitted.flatMap((stay) => [
      SEED.units.find((unit) => unit.id === stay.unitId)!.name,
      SEED.patients.find((patient) => patient.id === stay.patientId)?.legalStatus ?? "Legal status",
    ]),
  ),
];

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  act(() => {
    setWardFeatureFlagOnDevice("role-access", null);
    resetWardAccessStoreForTests();
  });
});

describe("the Midland team page on live records (D-686)", () => {
  it("lists the people the records hold for Midland, with honest empty states", () => {
    expect(LISTS.currentlyAdmitted.length).toBeGreaterThan(0);
    renderMidland();
    for (const stay of LISTS.currentlyAdmitted) {
      const person = resolveSubjectPatient(stay, SEED);
      expect(screen.getByTestId(`ward-community-admitted-${stay.id}`)).toHaveTextContent(person.formalName);
    }
    expect(screen.getByText("No referral naming this team is currently waiting for an answer.")).toBeInTheDocument();
    expect(screen.getByTestId("menu-count")).toHaveTextContent(/^0$/);
  });

  it("shows an overdue request on My team, and the menu counts the same one (R2-23-6)", async () => {
    renderMidland({ ask: true });
    const home = document.getElementById("community-panel-home")!;
    expect(home).toHaveTextContent(/5 d.* waiting for an answer/);
    expect(screen.getByRole("radio", { name: /^Asked of us/ })).toHaveTextContent("Asked of us1");
    expect(screen.getByTestId("menu-count")).toHaveTextContent(/^1$/);
    expect(within(screen.getByTestId("ward-community-waiting-list")).getAllByRole("listitem")).toHaveLength(1);
  });
});

describe("people in hospital show dates only (D-497 item 2)", () => {
  it("desktop: no ward, legal status or absence on the lists or the open record", () => {
    renderMidland();
    for (const id of ["ward-community-admitted-list", "ward-community-expected-list"]) {
      const list = screen.getByTestId(id);
      for (const word of HIDDEN) expect(list).not.toHaveTextContent(word);
      expect(list).not.toHaveTextContent(/emergency department/i);
      expect(list).toHaveTextContent(/Expected|No expected date set/);
    }
    fireEvent.click(screen.getAllByTestId(/^ward-community-open-dossier-/)[0]!);
    expect(document.getElementById("pxDrawerBody")).not.toBeNull();
    expect(document.getElementById("pxLegalChip")).toBeNull();
  });

  it("phone: the same", () => {
    onPhone();
    renderMidland();
    for (const [tab, list] of [
      [/^In bed/u, "ward-community-phone-list-inBed"],
      [/^Back/u, "ward-community-phone-list-back"],
    ] as const) {
      fireEvent.click(screen.getByRole("radio", { name: tab }));
      const rows = screen.getByTestId(list);
      for (const word of HIDDEN) expect(rows).not.toHaveTextContent(word);
      expect(rows).not.toHaveTextContent(/emergency department/i);
    }
  });
});
