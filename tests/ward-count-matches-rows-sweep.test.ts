/** @vitest-environment node */
// Item 56: one sweep. Every count chip or badge on the seed is read next to the rows its screen
// lists, and the two must be equal. A count that differs ON PURPOSE is listed in EXCEPTIONS with the
// reason and the exact gap, so a new disagreement fails here and a stale exception fails too.
// Synthetic seed data only. Add a row to CHIPS when a chip or badge is added.
import { describe, expect, it } from "vitest";

import { referralsAwaitingDecision } from "@/components/ward-management/figures/decision-counts";
import { activeActNowItems, activeTaskItems } from "@/components/ward-management/ward-act-now-items";
import {
  acceptedNotPulled,
  acceptedReferralsAwaitingPull,
  acceptedWaitingInEd,
} from "@/components/ward-management/ward-accepted-awaiting-pull";
import { totalReadyBedsNow } from "@/components/ward-management/ward-bed-states";
import { DEFAULT_DUE_SOON_THRESHOLDS } from "@/components/ward-management/ward-clock";
import { isOpen } from "@/components/ward-management/ward-derivations";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { wardNavCounts } from "@/components/ward-management/ward-nav-counts";
import { waitingInEds } from "@/components/ward-management/ward-shared-figures";
import { NOW_ANCHOR, wardSites } from "@/components/ward-management/ward-sites";

const state = seedWardFlowState();
const now = NOW_ANCHOR;
const nav = wardNavCounts({
  movements: state.movements,
  units: state.units,
  sites: wardSites,
  referrals: state.referrals,
  bedReleases: state.bedReleases,
  leaveBeds: state.leaveBeds,
  admissions: state.admissions,
  now,
  thresholds: DEFAULT_DUE_SOON_THRESHOLDS,
});
const acceptedItems = acceptedReferralsAwaitingPull(state.referrals, state.units, state.movements);

type Chip = {
  /** The chip or badge, by where it shows. */
  name: string;
  /** The number the chip prints. */
  chip: number;
  /** How many rows the screen lists under it. */
  rows: number;
};

/** Counts that differ on purpose: the exact gap (chip minus rows) and why. */
const EXCEPTIONS: Readonly<Record<string, { gap: number; why: string }>> = {
  "Menu: Movements (still open)": {
    gap: acceptedNotPulled(acceptedItems).length,
    why: "Also counts accepted referrals whose bed is not pulled yet. They have no movement row, so they are listed in the pull-the-bed cards, not in the journey list.",
  },
  "Menu: Waiting in ED": {
    gap: acceptedWaitingInEd(state.referrals, state.units, state.movements, null),
    why: "Also counts people in an ED whose accepting ward has not pulled the bed. They sit in the accepted list, not in the open-journey rows.",
  },
};

const CHIPS: readonly Chip[] = [
  {
    name: "Menu: Beds ready now",
    chip: nav.capacity!.value,
    rows: (nav.capacity!.readyWards ?? []).reduce((sum, ward) => sum + ward.ready, 0),
  },
  {
    name: "Menu: Beds ready now (shared Ready figure)",
    chip: nav.capacity!.value,
    rows: totalReadyBedsNow(state.units, state.admissions, state.bedReleases, [...state.movements, ...state.referrals]),
  },
  {
    name: "Menu: Referrals to decide",
    chip: nav.referrals!.value,
    rows: referralsAwaitingDecision(state.referrals).length,
  },
  {
    name: "Menu: Movements (still open)",
    chip: nav.movements!.value,
    rows: state.movements.filter(isOpen).length,
  },
  {
    name: "Menu: Waiting in ED",
    chip: nav.delays!.value,
    rows: waitingInEds(state.movements, now).people.length,
  },
  {
    name: "Header: Act now (red rows)",
    chip: activeActNowItems(state, now).length,
    rows: activeTaskItems(state, now).filter((item) => item.tone === "danger").length,
  },
  {
    name: "Header: Tasks badge",
    chip: activeTaskItems(state, now).length,
    rows: new Set(activeTaskItems(state, now).map((item) => item.id)).size,
  },
];

describe("every count chip matches the rows under it, except the listed exceptions", () => {
  it("is non-vacuous: the seed gives each chip something to compare", () => {
    for (const row of CHIPS) expect(Number.isFinite(row.chip) && Number.isFinite(row.rows), row.name).toBe(true);
    expect(CHIPS.some((row) => row.chip > 0)).toBe(true);
  });

  for (const row of CHIPS) {
    const exception = EXCEPTIONS[row.name];
    it(
      exception
        ? `${row.name}: differs on purpose (${exception.why})`
        : `${row.name}: ${row.chip} chip, ${row.rows} rows`,
      () => {
        expect(row.chip - row.rows, row.name).toBe(exception?.gap ?? 0);
      },
    );
  }

  it("lists no exception for a chip that is not swept, and none that no longer differs", () => {
    const names = new Set(CHIPS.map((row) => row.name));
    for (const name of Object.keys(EXCEPTIONS)) expect(names.has(name), `${name} is not in the sweep`).toBe(true);
    // A zero gap would mean the count now matches: delete the exception rather than keep a stale one.
    for (const [name, exception] of Object.entries(EXCEPTIONS)) expect(exception.gap, `${name} is stale`).not.toBe(0);
  });
});
