import "@testing-library/jest-dom/vitest";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { useEffect, type ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  usePathname: () => "/bedchart/referrals",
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

import { communityTeamSlug } from "@/components/ward-management/community/community-derivations";
import { ReferralBoard } from "@/components/ward-management/referrals/referral-board";
import { ReferralTeamUpdates } from "@/components/ward-management/referrals/referral-team-updates";
import { DecidedSection } from "@/components/ward-management/referrals/referral-board-sections";
import { WardAccessScope } from "@/components/ward-management/shell/ward-access";
import { resetWardAccessStoreForTests, setWardAccess } from "@/components/ward-management/shell/ward-access-store";
import { setWardFeatureFlagOnDevice } from "@/components/ward-management/shell/ward-feature-flag-store";
import { WardFlowContext, WardFlowProvider, useWardFlow } from "@/components/ward-management/ward-flow-provider";
import { wardPlaceLookup } from "@/components/ward-management/ward-access-places";
import { scopeWardFlowState } from "@/components/ward-management/ward-access-state";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { referralQueueOrder } from "@/components/ward-management/ward-referrals";
import type { WardAccess } from "@/components/ward-management/ward-role-access";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

/** Desk views (Josh, 31 Oct 2026): the community clinician's branches on the one Referrals board. */
const SEED = seedWardFlowState();
const teamDesk = (teamName: string): WardAccess => ({ role: "community", scope: { kind: "team", teamName } });
const QUEUED_IDS = new Set(referralQueueOrder(SEED.referrals).map(({ id }) => id));
const TEAMS = [
  ...new Set(
    SEED.referrals.flatMap((referral) =>
      referral.destinations.flatMap((line) =>
        line.destination.kind === "community_team" ? [line.destination.teamName] : [],
      ),
    ),
  ),
];
const scopedReferrals = (teamName: string) =>
  scopeWardFlowState(SEED, teamDesk(teamName), { now: NOW_ANCHOR, places: wardPlaceLookup(SEED.units) }).state
    .referrals;
// The demo has nothing waiting on a team, so one synthetic referral is sent to this one.
const BUSY_TEAM = "Mead Centre (Armadale)";
const WARD = SEED.units.find((unit) => unit.id === "scgh-adult-open")!;
// A team with none waiting but some decided.
const QUIET_TEAM = TEAMS.find((team) => {
  const own = scopedReferrals(team);
  return own.length > 0 && !own.some(({ id }) => QUEUED_IDS.has(id));
});
/** The heading's name ends with the title; a screen reader hears "Referrals" first. */
const endsWith = (title: string) => (name: string) => name.endsWith(title);
const teamWords = (team: string) => (/\bteam\b/i.test(team) ? team : `${team} team`);

function deskAs(access: WardAccess) {
  act(() => {
    setWardFeatureFlagOnDevice("role-access", true);
    setWardAccess(access);
  });
}

/** A referral this team sent to a ward (FE-37): it waits on the ward, never on the team. */
function SendFromTeam() {
  const { dispatch } = useWardFlow();
  useEffect(() => {
    dispatch({
      type: "RECEIVE_REFERRAL",
      role: "coordinator",
      now: NOW_ANCHOR,
      ageBand: "Adult",
      source: "community",
      sendingTeamName: BUSY_TEAM,
      originSiteCode: "BTY",
      urgency: 2,
      destinations: [
        {
          kind: "psychiatric_ward",
          unitId: WARD.id,
          sex: "Female",
          secureBedNeeded: false,
          involuntaryBedNeeded: false,
          highAcuityNursingNeeded: false,
        },
      ],
      homeRegion: "Perth Metropolitan",
      suburb: { kind: "named", name: "Bentley" },
      transportNeeded: false,
      history: "Synthetic referral.",
    });
  }, [dispatch]);
  return null;
}

function ReferToTeam() {
  const { dispatch } = useWardFlow();
  useEffect(() => {
    dispatch({
      type: "RECEIVE_REFERRAL",
      role: "coordinator",
      now: NOW_ANCHOR,
      ageBand: "Adult",
      source: "community",
      originSiteCode: "BTY",
      urgency: 2,
      destinations: [{ kind: "community_team", teamName: BUSY_TEAM }],
      homeRegion: "Perth Metropolitan",
      suburb: { kind: "named", name: "Bentley" },
      transportNeeded: false,
      history: "Synthetic referral.",
    });
  }, [dispatch]);
  return null;
}

function renderBoard({ refer = false, send = false } = {}) {
  render(
    <WardFlowProvider initialNow={NOW_ANCHOR}>
      {refer ? <ReferToTeam /> : null}
      {send ? <SendFromTeam /> : null}
      <WardAccessScope>
        <ReferralBoard />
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

describe("the community clinician's Referrals board", () => {
  it("names the team, drops the coordinator's tools and links to the team's Waiting list", async () => {
    deskAs(teamDesk(BUSY_TEAM));
    renderBoard({ refer: true });
    const hero = await screen.findByTestId("ward-referral-kpis");
    // D-285: the title carries the team; no uppercase label above it.
    expect(
      await within(hero).findByRole("heading", { name: endsWith(`1 waiting on the ${teamWords(BUSY_TEAM)}`) }),
    ).toBeInTheDocument();
    expect(within(hero).queryByText(/^Referrals · /)).not.toBeInTheDocument();
    expect(within(hero).getByTestId("ward-referral-team-page")).toHaveAttribute(
      "href",
      `/bedchart/community/${communityTeamSlug(BUSY_TEAM)}`,
    );
    expect(within(hero).queryByTestId("ward-referral-meeting")).not.toBeInTheDocument();
    expect(within(hero).queryByTestId("ward-referral-next-overdue")).not.toBeInTheDocument();
    expect(within(hero).queryAllByTestId(/^ward-referral-highlight-/)).toEqual([]);
    expect(within(hero).queryByText(/Beds ready/)).not.toBeInTheDocument();
  });

  it("keeps the desk's own actions: the board is not read only", async () => {
    deskAs(teamDesk(BUSY_TEAM));
    renderBoard({ refer: true });
    const rows = await screen.findAllByTestId(/^ward-referral-board-select-(?!decided)/);
    const id = rows[0]!.getAttribute("data-testid")!.replace("ward-referral-board-select-", "");
    fireEvent.click(rows[0]!);
    const detail = screen.getByTestId("ward-referral-detail");
    expect(within(detail).queryByTestId("ward-referral-read-only")).not.toBeInTheDocument();
    expect(within(detail).queryByTestId("ward-referral-read-only-foot")).not.toBeInTheDocument();
    fireEvent.click(within(detail).getByRole("tab", { name: /^Patient/ }));
    // Take this referral and Log a call are the community desk's own (ASSIGN_REFERRAL, LOG_REFERRAL_CONTACT).
    fireEvent.click(within(detail).getByRole("button", { name: /Owner and calls/ }));
    expect(await within(detail).findByTestId(`ward-referral-assign-${id}`)).toHaveTextContent("Take this referral");
    expect(within(detail).getAllByText("Record a call").length).toBeGreaterThan(0);
  });

  it("does not offer the community arm's Accept and Decline, which would record the coordinator's answer", async () => {
    // Josh, 31 Oct 2026 (answer 33).
    deskAs(teamDesk(BUSY_TEAM));
    renderBoard({ refer: true });
    const rows = await screen.findAllByTestId(/^ward-referral-board-select-(?!decided)/);
    fireEvent.click(rows[0]!);
    const detail = screen.getByTestId("ward-referral-detail");
    const waits = await within(detail).findByTestId("ward-referral-match-waits-on");
    expect(waits).toHaveTextContent("Asked of us");
    expect(within(waits).getByRole("link", { name: "Open team page" })).toHaveAttribute(
      "href",
      `/bedchart/community/${communityTeamSlug(BUSY_TEAM)}`,
    );
    expect(within(detail).queryByTestId("ward-referral-match-accept-community_team")).not.toBeInTheDocument();
    expect(within(detail).queryByTestId("ward-referral-match-decline-controls-community_team")).not.toBeInTheDocument();
  });

  it("says who a referral the team sent is waiting on, with no Accept or Decline (FE-37, D-686)", async () => {
    deskAs(teamDesk(BUSY_TEAM));
    renderBoard({ send: true });
    const hero = await screen.findByTestId("ward-referral-kpis");
    expect(
      await within(hero).findByRole("heading", { name: endsWith("1 sent, waiting on others") }),
    ).toBeInTheDocument();
    expect(within(hero).queryByText(/waiting on the/)).toBeNull();
    const line = screen.getByTestId(/^ward-referral-board-waits-on-/);
    expect(line).toHaveTextContent("Sent by us · waiting on a ward");
    // D-657: no ward name reaches a community team.
    expect(line).not.toHaveTextContent(WARD.name);
    fireEvent.click(screen.getByRole("button", { name: /^Open / }));
    const detail = screen.getByTestId("ward-referral-detail");
    const waits = await within(detail).findByTestId("ward-referral-match-waits-on");
    expect(waits).toHaveTextContent("Waiting on a ward.");
    expect(detail).not.toHaveTextContent(WARD.name);
    expect(within(detail).queryByRole("button", { name: /accept|decline|decide/i })).toBeNull();
    expect(within(detail).queryByTestId("ward-referral-match-not-your-decision")).toBeNull();
  });

  it("stays on the queue and says so when nothing is waiting (D-686)", () => {
    expect(QUIET_TEAM).toBeDefined();
    deskAs(teamDesk(QUIET_TEAM!));
    renderBoard();
    expect(
      screen.getByRole("heading", { name: endsWith(`Nothing waiting on the ${teamWords(QUIET_TEAM!)}`) }),
    ).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: /^Queue/ })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByTestId("ward-referral-board-queued-empty")).toHaveTextContent(
      "No referrals waiting. Answered ones are under History.",
    );
    // D-285: no key hint row on a desk; the demo's own list has none.
    expect(document.querySelector("[data-kbd-hint]")).toBeNull();
    fireEvent.click(screen.getByRole("tab", { name: /^History/ }));
    const decided = screen.getByTestId("ward-referral-board-decided");
    expect(within(decided).queryByTestId("ward-referral-board-decided-note")).not.toBeInTheDocument();
  });

  it("leaves the coordinator's board as it was", () => {
    deskAs({ role: "coordinator", scope: { kind: "statewide" } });
    renderBoard();
    const hero = screen.getByTestId("ward-referral-kpis");
    expect(within(hero).getByText("Referrals")).toBeInTheDocument();
    expect(within(hero).getByRole("heading", { name: /to decide/ })).toBeInTheDocument();
    expect(within(hero).queryByTestId("ward-referral-meeting")).not.toBeInTheDocument();
    expect(within(hero).queryByTestId("ward-referral-team-page")).not.toBeInTheDocument();
    expect(screen.getByRole("tab", { name: /^To decide/ })).toHaveAttribute("aria-selected", "true");
  });
});

describe("the community clinician's top on the phone", () => {
  it("names the team and keeps the team link", async () => {
    const before = window.matchMedia;
    Object.defineProperty(window, "matchMedia", {
      configurable: true,
      writable: true,
      value: (media: string) => ({
        matches: media === "(max-width: 46.4375rem)",
        media,
        addEventListener: () => {},
        removeEventListener: () => {},
        addListener: () => {},
        removeListener: () => {},
      }),
    });
    try {
      deskAs(teamDesk("Midland"));
      renderBoard();
      const hero = await screen.findByTestId("ward-referral-phone-hero");
      expect(within(hero).getByRole("heading", { name: endsWith("Nothing waiting on the Midland team") })).toBeTruthy();
      // Item 42 (30 Nov 2026 rulings): the act line that repeated the title is gone; the chip keeps the link.
      expect(within(hero).queryByTestId("ward-referral-team-act")).toBeNull();
      expect(within(hero).getByTestId("ward-referral-team-page")).toHaveAttribute(
        "href",
        `/bedchart/community/${communityTeamSlug("Midland")}`,
      );
      expect(within(hero).queryByTestId("ward-referral-next-overdue")).toBeNull();
      expect(within(hero).queryByTestId("ward-referral-meeting")).toBeNull();
      expect(within(hero).queryByText(/Beds ready/)).toBeNull();
    } finally {
      Object.defineProperty(window, "matchMedia", { configurable: true, writable: true, value: before });
    }
  });
});

describe("the community clinician's decided list", () => {
  const decided = SEED.referrals.filter(({ id }) => !QUEUED_IDS.has(id));

  it("opens on its first 8 rows, then Show more, with no count or acceptance note", () => {
    expect(decided.length).toBeGreaterThan(8);
    deskAs(teamDesk("Midland"));
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <DecidedSection
          decided={decided}
          decidedTotal={decided.length}
          units={SEED.units}
          now={NOW_ANCHOR}
          onSelect={vi.fn()}
        />
      </WardFlowProvider>,
    );
    const cards = screen.getByTestId("ward-referral-board-decided-cards");
    expect(within(cards).getAllByRole("listitem")).toHaveLength(8);
    expect(screen.queryByTestId("ward-referral-board-decided-note")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: `Show ${decided.length - 8} more` }));
    expect(within(cards).getAllByRole("listitem")).toHaveLength(decided.length);
    expect(screen.getByRole("button", { name: "Show fewer" })).toBeInTheDocument();
  });

  it("shows each decision's day, not a clock time every row would share (D-285)", () => {
    // The clock face carries "am" or "pm" now, which the day-only trim used to miss, so every row
    // read "10:42 am, 30 days ago". The full time stays in the spoken label and the tooltip.
    deskAs(teamDesk("Midland"));
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <DecidedSection
          decided={decided}
          decidedTotal={decided.length}
          units={SEED.units}
          now={NOW_ANCHOR}
          onSelect={vi.fn()}
        />
      </WardFlowProvider>,
    );
    const cards = screen.getByTestId("ward-referral-board-decided-cards");
    const shown = [...cards.querySelectorAll('[title] > span[aria-hidden="true"]')].map((el) => el.textContent ?? "");
    expect(shown.length).toBeGreaterThan(0);
    for (const day of shown) expect(day).not.toMatch(/^\d{1,2}:\d{2}.*(ago|yesterday)/u);
    expect(shown.some((day) => /days ago|yesterday/u.test(day))).toBe(true);
  });

  it("lists every row with the note for the coordinator", () => {
    deskAs({ role: "coordinator", scope: { kind: "statewide" } });
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <DecidedSection
          decided={decided}
          decidedTotal={decided.length}
          units={SEED.units}
          now={NOW_ANCHOR}
          onSelect={vi.fn()}
        />
      </WardFlowProvider>,
    );
    expect(within(screen.getByTestId("ward-referral-board-decided-cards")).getAllByRole("listitem")).toHaveLength(
      decided.length,
    );
    expect(screen.getByTestId("ward-referral-board-decided-note")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Show \d+ more$/ })).toBeNull();
  });
});

describe("the page a community team's phone alert opens (Q72, D-685)", () => {
  const TEAM = "Midland Community Team";
  const UNIT = SEED.units[0]!;
  const OTHER_UNIT = SEED.units[1]!;

  function withUpdates() {
    const own = SEED.patients.find((patient) => patient.catchmentCommunityTeam === TEAM)!;
    const other = SEED.patients.find(
      (patient) => patient.catchmentCommunityTeam && patient.catchmentCommunityTeam !== TEAM,
    )!;
    const sent = SEED.referrals.find((referral) => referral.source === "community")!;
    const stay = SEED.admissions.find((admission) => admission.state === "occupied")!;
    const [line] = sent.destinations;
    const base = { ...stay, referralId: null, movementId: null };
    return {
      own,
      other,
      state: {
        ...SEED,
        movements: SEED.movements.filter((movement) => movement.referralId !== sent.id),
        referrals: [
          {
            ...sent,
            sendingTeamName: TEAM,
            destinations: [
              {
                ...line!,
                destination: {
                  kind: "psychiatric_ward" as const,
                  unitId: UNIT.id,
                  sex: "Female" as const,
                  gender: "Female" as const,
                  secureBedNeeded: false,
                  involuntaryBedNeeded: false,
                  highAcuityNursingNeeded: false,
                },
                state: "declined" as const,
                declineReason: "no_suitable_bed" as const,
                decidedAt: NOW_ANCHOR - 5,
              },
            ],
          },
        ],
        admissions: [
          { ...base, id: "AD-T1", unitId: UNIT.id, patientId: own.id, arrivedAt: NOW_ANCHOR - 30, leftAt: null },
          {
            ...base,
            id: "AD-T2",
            unitId: OTHER_UNIT.id,
            patientId: own.id,
            state: "departed" as const,
            arrivedAt: NOW_ANCHOR - 9000,
            leftAt: NOW_ANCHOR - 60,
          },
          { ...base, id: "AD-T3", unitId: UNIT.id, patientId: other.id, arrivedAt: NOW_ANCHOR - 10, leftAt: null },
        ],
      } as typeof SEED,
    };
  }

  it("lists the answered referral, the admission and the discharge, newest first, for this team only", () => {
    const { own, other, state } = withUpdates();
    const scoped = scopeWardFlowState(state, teamDesk(TEAM), { now: NOW_ANCHOR, places: wardPlaceLookup(state.units) });
    const onSelect = vi.fn();
    render(
      <WardFlowContext.Provider value={{ ...scoped.state, dayZero: new Date(0), dispatch: vi.fn() } as never}>
        <ReferralTeamUpdates now={NOW_ANCHOR} onSelect={onSelect} />
      </WardFlowContext.Provider>,
    );
    const rows = screen.getAllByTestId("ward-referral-team-update");
    expect(rows).toHaveLength(3);
    expect(rows[0]).toHaveTextContent(/Declined$/u);
    expect(rows[1]).toHaveTextContent("Admitted to a ward");
    expect(rows[2]).toHaveTextContent("Left the ward");
    expect(rows[1]).toHaveTextContent(own.umrn);
    const list = screen.getByTestId("ward-referral-team-updates");
    expect(list).not.toHaveTextContent(other.umrn);
    // Question 26: the date only, with no ward name and no decline reason.
    expect(list).not.toHaveTextContent(/no suitable bed/i);
    expect(list).not.toHaveTextContent(UNIT.name);
    expect(list).not.toHaveTextContent(OTHER_UNIT.name);
    expect(list).not.toHaveTextContent(/\d\s?[ap]m/iu);
    fireEvent.click(within(rows[0]!).getByRole("button"));
    expect(onSelect).toHaveBeenCalledWith(state.referrals[0]!.id);
    expect(within(rows[1]!).queryByRole("button")).toBeNull();
  });
});
