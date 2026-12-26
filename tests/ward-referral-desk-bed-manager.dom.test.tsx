// Referrals desk views (Josh, 31 Oct 2026): the site bed manager's branches on the one real board.
// It is headed with its site, shows no recipient-type highlights or Beds ready, stays read only
// (D-80) with the read-only note in the bottom bar, and leaves out what an empty queue has nothing
// to act on. The coordinator's board is unchanged. Synthetic seed data only.
import "@testing-library/jest-dom/vitest";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  usePathname: () => "/bedchart/referrals",
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn(), back: vi.fn() }),
}));
vi.mock("next/link", () => ({
  default: ({ children, href, ...rest }: { children: ReactNode; href: string }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

import { ReferralBoard } from "@/components/ward-management/referrals/referral-board";
import { WardAccessScope } from "@/components/ward-management/shell/ward-access";
import { resetWardAccessStoreForTests, setWardAccess } from "@/components/ward-management/shell/ward-access-store";
import { setWardFeatureFlagOnDevice } from "@/components/ward-management/shell/ward-feature-flag-store";
import { WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { wardPlaceLookup } from "@/components/ward-management/ward-access-places";
import { scopeWardFlowState } from "@/components/ward-management/ward-access-state";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { referralQueueOrder } from "@/components/ward-management/ward-referrals";
import { wardOffersOutsideQueue } from "@/components/ward-management/referrals/home-ward-offers";
import type { WardAccess } from "@/components/ward-management/ward-role-access";
import { NOW_ANCHOR, siteByCode } from "@/components/ward-management/ward-sites";
import { WorkedExamplesOn } from "./helpers/ward-worked-examples-on";

// A16-14 (Josh, 13 Nov 2026): the only queued referral a site bed manager can see on the standard day
// is a worked example (RF-RD06), and those are now off until the presenter switches them on. The desk
// is rendered with them on, the same way the Tools, Demo switch does, and the sites are chosen from
// that same world.
const SEED = seedWardFlowState("standard", { workedExamples: true });
const QUEUED_IDS = new Set(referralQueueOrder(SEED.referrals).map(({ id }) => id));
const bedManagerAt = (siteCode: string): WardAccess => ({ role: "bed_manager", scope: { kind: "site", siteCode } });
const scopedAt = (siteCode: string) =>
  scopeWardFlowState(SEED, bedManagerAt(siteCode), {
    now: NOW_ANCHOR,
    places: wardPlaceLookup(SEED.units),
  }).state;
const linesAt = (siteCode: string) => scopedAt(siteCode).referrals;
// D-285: a bed offered straight to one of the site's wards is a row in its Queue tab and counts.
const offersAt = (siteCode: string) =>
  wardOffersOutsideQueue(scopedAt(siteCode).movements, scopedAt(siteCode).referrals).length;
const queuedAt = (siteCode: string) => linesAt(siteCode).filter(({ id }) => QUEUED_IDS.has(id)).length;
const SITES = [...new Set(SEED.units.map((unit) => unit.siteCode))];
// A site with a referral still queued, and one whose own lines are all decided.
const QUEUED_SITE = SITES.find((siteCode) => queuedAt(siteCode) > 0)!;
const EMPTY_SITE = SITES.find(
  (siteCode) => queuedAt(siteCode) === 0 && offersAt(siteCode) === 0 && linesAt(siteCode).length > 0,
)!;
// A site with nothing queued but a bed offered straight to one of its wards.
const OFFER_SITE = SITES.find((siteCode) => queuedAt(siteCode) === 0 && offersAt(siteCode) > 0);
const RECIPIENT_HIGHLIGHTS = ["ward", "ed", "both", "community", "refused"];
const ACTION = /accept|decline|decide|assign|take this|log a call|place|pull/i;

/** Desk layout: the detail sits beside the queue. Phone: the 48rem phone layout. */
function layout(kind: "desk" | "phone") {
  const query = kind === "desk" ? "(min-width: 64rem)" : "(max-width: 46.4375rem)";
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    writable: true,
    value: (media: string) => ({
      matches: media === query,
      media,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
    }),
  });
}

function renderAs(access: WardAccess | null) {
  act(() => {
    setWardFeatureFlagOnDevice("role-access", access === null ? null : true);
    if (access) setWardAccess(access);
  });
  render(
    <WardFlowProvider initialNow={NOW_ANCHOR}>
      <WorkedExamplesOn />
      <WardAccessScope>
        <ReferralBoard />
      </WardAccessScope>
    </WardFlowProvider>,
  );
}

/** The scoped workspace loads after the first draw; wait for the desk's own rows. */
async function settled(kind: "queued" | "decided") {
  if (kind === "queued") await screen.findAllByTestId(/^ward-referral-board-select-(?!decided)/);
  else await screen.findByRole("tab", { name: /^History\D*[1-9]/ });
}

afterEach(() => {
  cleanup();
  act(() => {
    setWardFeatureFlagOnDevice("role-access", null);
    resetWardAccessStoreForTests();
  });
});

describe("the site bed manager's Referrals desk", () => {
  it("heads the board with its site and drops the recipient highlights and Beds ready", async () => {
    expect(QUEUED_SITE).toBeDefined();
    layout("desk");
    renderAs(bedManagerAt(QUEUED_SITE));
    await settled("queued");
    const hero = screen.getByTestId("ward-referral-kpis");
    // D-285: the plain title carries the site; no uppercase label above it.
    expect(within(hero).getByRole("heading")).toHaveTextContent(`at ${siteByCode(QUEUED_SITE)!.name} wards`);
    expect(within(hero).queryByText(/^Referrals · /)).not.toBeInTheDocument();
    expect(hero).toHaveTextContent("Read only");
    for (const key of RECIPIENT_HIGHLIGHTS) {
      expect(screen.queryByTestId(`ward-referral-highlight-${key}`)).not.toBeInTheDocument();
    }
    expect(screen.queryByTestId("ward-referral-beds-ready")).not.toBeInTheDocument();
    expect(screen.getByTestId("ward-referral-board-order-note")).toBeInTheDocument();
  });

  it("says read only once, in the bottom bar, and offers no decision", async () => {
    layout("desk");
    renderAs(bedManagerAt(QUEUED_SITE));
    const rows = await screen.findAllByTestId(/^ward-referral-board-select-(?!decided)/);
    fireEvent.click(rows[0]!);
    const detail = screen.getByTestId("ward-referral-detail");
    const notes = within(detail).getAllByTestId("ward-referral-read-only");
    expect(notes).toHaveLength(1);
    expect(notes[0]).toHaveTextContent("Read only. The coordinator and the receiving ward answer this referral.");
    expect(within(detail).queryByTestId("ward-referral-read-only-foot")).not.toBeInTheDocument();
    expect(within(detail).queryByTestId("ward-referral-foot-decide")).not.toBeInTheDocument();
    const names = within(detail)
      .queryAllByRole("button")
      .map((button) => button.getAttribute("aria-label") ?? button.textContent ?? "");
    expect(names.filter((name) => ACTION.test(name))).toEqual([]);
  });

  it("with nothing queued, leaves out the highlights, band and sort note and says who answers", async () => {
    expect(EMPTY_SITE).toBeDefined();
    layout("desk");
    renderAs(bedManagerAt(EMPTY_SITE));
    await settled("decided");
    const hero = screen.getByTestId("ward-referral-kpis");
    expect(hero).toHaveTextContent("Nothing to decide");
    expect(hero).not.toHaveTextContent(/Oldest|Longest referral wait/);
    // No zero figure or highlight sits over an empty queue; the Bed meeting chip is gone (item 82).
    expect(within(hero).queryByTestId("ward-referral-figure-overdue")).not.toBeInTheDocument();
    expect(within(hero).queryByTestId("ward-referral-meeting")).not.toBeInTheDocument();
    expect(document.querySelector("[data-kbd-hint]")).toBeNull();
    expect(within(hero).queryByTestId("ward-referral-highlight-ward")).not.toBeInTheDocument();
    expect(screen.queryByTestId("ward-referral-board-order-note")).not.toBeInTheDocument();
    // Drawer review (6 Nov 2026): no empty detail column; the note sits under the full-width queue.
    const note = screen.getByTestId("ward-referral-read-only-empty");
    expect(note).toHaveTextContent("Read only");
    expect(note).toHaveTextContent("The coordinator and the receiving ward answer each referral.");
    expect(screen.queryByText(/Select a queued referral/)).not.toBeInTheDocument();
  });

  it("counts the beds offered to its wards in the title and the Queue tab, with no empty queue line (D-285)", async () => {
    expect(OFFER_SITE).toBeDefined();
    layout("desk");
    renderAs(bedManagerAt(OFFER_SITE!));
    await screen.findByTestId("ward-referral-board-ward-offers");
    const offers = offersAt(OFFER_SITE!);
    const hero = screen.getByTestId("ward-referral-kpis");
    expect(within(hero).getByRole("heading")).toHaveTextContent(`${offers} waiting on a ward at`);
    // Item 79: the count is in the title and the rail badge; the tab no longer repeats it.
    expect(screen.getByRole("tab", { name: /^Queue$/ })).toBeInTheDocument();
    expect(screen.queryByText("No referrals queued.")).not.toBeInTheDocument();
  });

  it("on the phone, names its site and read only, with no Beds ready figure", async () => {
    layout("phone");
    renderAs(bedManagerAt(QUEUED_SITE));
    await settled("queued");
    const hero = screen.getByTestId("ward-referral-phone-hero");
    expect(within(hero).getByRole("heading")).toHaveTextContent(`at ${siteByCode(QUEUED_SITE)!.name} wards`);
    expect(hero).toHaveTextContent("Read only");
    expect(within(hero).queryByTestId("ward-referral-phone-beds")).not.toBeInTheDocument();
    expect(within(hero).queryByTestId("ward-referral-beds-ready")).not.toBeInTheDocument();
    expect(within(hero).getByTestId("ward-referral-figure-overdue")).toBeInTheDocument();
    expect(within(hero).queryByTestId("ward-referral-meeting")).not.toBeInTheDocument();
  });

  it("on the phone with nothing queued, shows no zero figures", async () => {
    layout("phone");
    renderAs(bedManagerAt(EMPTY_SITE));
    await settled("decided");
    const hero = screen.getByTestId("ward-referral-phone-hero");
    expect(hero).toHaveTextContent("Nothing to decide");
    expect(within(hero).queryByTestId("ward-referral-figure-overdue")).not.toBeInTheDocument();
    expect(within(hero).queryAllByTestId(/^ward-referral-highlight-/)).toEqual([]);
    // The second line stays only for the median of decided referrals; nothing is "Oldest".
    expect(hero).not.toHaveTextContent(/Oldest|Longest referral wait/);
  });
});

describe("the coordinator's Referrals board beside it", () => {
  it("keeps the statewide heading and Beds ready, and hides the recipient highlights on a short list (item 79)", async () => {
    layout("desk");
    renderAs(null);
    await settled("queued");
    const hero = screen.getByTestId("ward-referral-kpis");
    expect(within(hero).getByText("Referrals", { exact: true })).toBeInTheDocument();
    expect(hero).toHaveTextContent(/\d+ to decide/);
    expect(screen.getByTestId("ward-referral-beds-ready")).toBeInTheDocument();
    const rows = screen.queryAllByTestId(/^ward-referral-board-select-(?!decided)/).length;
    expect(RECIPIENT_HIGHLIGHTS.some((key) => screen.queryByTestId(`ward-referral-highlight-${key}`) !== null)).toBe(
      rows > 8,
    );
  });

  it("keeps the statewide phone eyebrow and the Beds ready figure", async () => {
    layout("phone");
    renderAs(null);
    await settled("queued");
    const hero = screen.getByTestId("ward-referral-phone-hero");
    // Page tops (Josh, 9 Nov 2026): no eyebrow on the slate; the heading still names the page, and the
    // coordinator's top carries no site's name.
    expect(within(hero).getByText("Referrals")).toBeInTheDocument();
    expect(hero).toHaveTextContent(/\d+ to decide/u);
    expect(hero).not.toHaveTextContent(/Fiona Stanley|Royal Perth/u);
    expect(within(hero).getByTestId("ward-referral-phone-beds")).toBeInTheDocument();
  });
});
