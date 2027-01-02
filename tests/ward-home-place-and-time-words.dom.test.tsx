/**
 * Audit of 2 Jan 2027, faults 24, 25, 31, 32 and 33: Home and Alerts name who was asked, where the person
 * is and how long they have waited. Synthetic people only.
 */
import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { resolveAlertSubject } from "@/components/ward-management/alerts/alerts-model";
import type { QueueEntry } from "@/components/ward-management/alerts/alerts-queue";
import { CoordinatorScreen } from "@/components/ward-management/coordinator/coordinator-screen";
import { ChosenAlertCard } from "@/components/ward-management/coordinator/chosen-alert-card";
import { MyListCard } from "@/components/ward-management/coordinator/my-list-card";
import { originPlace } from "@/components/ward-management/origin-place";
import { askedLabel, referralAsked } from "@/components/ward-management/referral-asked-words";
import { KindGroup, groupSameKind } from "@/components/ward-management/ward-alerts-queue-groups";
import { DECISION_TARGET_STEPS } from "@/components/ward-management/ward-decision-targets";
import { WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { INBOX_CATEGORIES } from "@/components/ward-management/ward-inbox-reducer";
import type { Referral, ReferralDestination } from "@/components/ward-management/ward-model";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import { stuckRowItems } from "@/components/ward-management/ward-stuck-rows";
import { ToastProvider } from "@/components/wf";

vi.mock("next/navigation", () => ({
  usePathname: () => "/bedchart",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn(), prefetch: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

const seed = seedWardFlowState();
const ward = seed.units.find((unit) => unit.siteCode === "RPH")!;
const handlers = { selectedId: undefined, onSelect: vi.fn(), onRelease: vi.fn(), onReturn: vi.fn() };

function asking(...destinations: ReferralDestination[]): Referral {
  return {
    ...seed.referrals[0]!,
    destinations: destinations.map((destination) => ({ destination, state: "queued", referredAt: NOW_ANCHOR })),
  } as Referral;
}
const team: ReferralDestination = { kind: "community_team", teamName: "Midland" };
const review: ReferralDestination = { kind: "emergency_department", edId: "rph-ed", purpose: "psychiatric_review" };
const bed = (unitId?: string): ReferralDestination => ({
  kind: "psychiatric_ward",
  unitId,
  sex: "Female",
  secureBedNeeded: false,
  involuntaryBedNeeded: false,
  highAcuityNursingNeeded: false,
});

describe("fault 24: what a referral asks", () => {
  it("names the community team or ED, never any suitable ward", () => {
    expect(referralAsked(asking(team), seed.units)).toBe("Midland");
    expect(referralAsked(asking(review), seed.units)).toBe("Royal Perth ED");
    expect(referralAsked(asking(team, bed(ward.id)), seed.units)).toBe("Midland and 1 more");
    for (const referral of [asking(team), asking(review), asking(team, bed(ward.id))])
      expect(askedLabel(referral)).toBe("Asked");
  });

  it("keeps the ward words for a bed request", () => {
    expect(referralAsked(asking(bed(ward.id)), seed.units)).toBe(ward.name);
    expect(referralAsked(asking(bed()), seed.units)).toBe("Any suitable ward");
    expect(askedLabel(asking(bed()))).toBe("Ward asked");
  });
});

describe("fault 25: where a referral came from", () => {
  it.each(["gp", "crisis_service", "community", "psychiatric_ward"] as const)("%s is not in the ED", (source) => {
    const words = originPlace({ originSiteCode: "RPH", source: source as Referral["source"] });
    expect(words).toBe("Royal Perth");
  });

  it("keeps the ED for an ED or ambulance referral, and names a sending ward", () => {
    expect(originPlace({ originSiteCode: "RPH", source: "ed_medical" })).toBe("Royal Perth ED");
    expect(originPlace({ originSiteCode: "RPH", source: "ambulance" })).toBe("Royal Perth ED");
    expect(originPlace({ originSiteCode: "RPH", source: "psychiatric_ward", originUnitId: ward.id })).toBe(ward.name);
  });
});

it("fault 31: no running target reads as if the transport is booked", () => {
  const step = DECISION_TARGET_STEPS.find((entry) => entry.step === "transport_booked");
  expect(step?.label).toBe("Transport not booked yet");
});

const declinedItem = stuckRowItems(seed, NOW_ANCHOR).find((item) => item.movementId === "" && item.personId)!;
function entryFor(item = declinedItem, over: Partial<QueueEntry> = {}): QueueEntry {
  return {
    item,
    movement: undefined,
    subject: resolveAlertSubject(undefined, "", seed, seed.units, undefined, undefined, item.personId, item.place),
    group: "wait",
    owner: "Bed coordinator",
    mine: true,
    raised: undefined,
    seen: undefined,
    ownedSince: undefined,
    snooze: undefined,
    action: { kind: "link", label: "Open referral", href: "/bedchart/referrals" },
    highlighted: false,
    dimmed: false,
    ...over,
  } as unknown as QueueEntry;
}

describe("fault 32: a person every ward declined", () => {
  it("shows where they are", () => {
    const { from, displayName } = entryFor().subject;
    expect(from).not.toBe("Location not recorded");
    expect(from).toBe(declinedItem.place);
    expect(displayName).not.toBe(declinedItem.place);
  });

  it("shows how long they have waited in the sheet", () => {
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <ChosenAlertCard entry={entryFor()} now={NOW_ANCHOR} />
      </WardFlowProvider>,
    );
    const card = screen.getByTestId("home-chosen-alert");
    expect(card).not.toHaveTextContent("Time not recorded");
    expect(card).toHaveTextContent("since referred");
  });

  it.each([
    [["Every ward asked declined"], "Show all 6 declined by every ward"],
    [["No ward asked yet"], "Show all 6 with no ward asked yet"],
    [["No ward asked yet", "Every ward asked declined"], "Show all 6 still needing a ward"],
  ])("folds %j as %s", (titles, words) => {
    const entries = [0, 1, 2, 3, 4, 5].map((n) =>
      entryFor({
        ...declinedItem,
        id: `${INBOX_CATEGORIES.no_ward_asked.idPrefix}T${n}`,
        title: titles[n % titles.length]!,
      }),
    );
    const [group] = groupSameKind(entries.map((entry) => ({ kind: "single", key: entry.item.id, entry }) as never));
    if (group?.kind !== "kind") throw new Error("expected one folded group");
    render(<KindGroup group={group} now={NOW_ANCHOR} listClassName="" renderEntry={(entry) => entry.item.id} />);
    expect(screen.getByTestId("ward-alerts-show-unasked")).toHaveTextContent(new RegExp(`^${words}$`, "u"));
  });
});

it("fault 33: the phone row shows the wait the desktop shows", () => {
  render(
    <WardFlowProvider initialNow={NOW_ANCHOR}>
      <MyListCard
        pull={{ pulling: undefined, setPulling: vi.fn(), kept: [], undo: vi.fn() }}
        act={[entryFor()]}
        referrals={[]}
        units={[]}
        now={NOW_ANCHOR}
        phone
        handlers={handlers}
        selectedReferralId={undefined}
        onSelectReferral={vi.fn()}
        decideHref={() => "/bedchart/referrals"}
      />
    </WardFlowProvider>,
  );
  expect(screen.queryByText(/No time recorded/u)).toBeNull();
  expect(screen.getByText(/since referred/u)).toBeInTheDocument();
});

it("fault 8: Home sends a person every ward declined to their referral, where more wards are asked", () => {
  const { container } = render(
    <ToastProvider>
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <CoordinatorScreen />
      </WardFlowProvider>
    </ToastProvider>,
  );
  for (const fold of screen.queryAllByTestId("ward-alerts-show-unasked")) fireEvent.click(fold);
  const row = container.querySelector<HTMLElement>(`[data-alert-id="${declinedItem.id}"]`)!;
  expect(within(row).getByRole("link", { name: /Open referral/u })).toHaveAttribute("href", declinedItem.href);
  expect(within(row).queryByRole("button", { name: /^Find a bed/u })).toBeNull();
});
