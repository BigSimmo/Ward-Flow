// K9 (Josh, 5 Dec 2026, "Yes, add an Act now row"): a ward's yes to Ask wards is a movement-level
// answer, so the coordinator gets one Act now row per movement at "bed agreed" with no bed pulled.
// Clinical sitting 26 Dec 2026, Q16: accepted is neutral, listed and counted, and never act now.
// Synthetic data only.
import { describe, expect, it } from "vitest";

import { alertActionFor, alertGroupOf, alertKindOf } from "@/components/ward-management/alerts/alerts-model";
import { inboxItemsForRole, taskItems } from "@/components/ward-management/ward-act-now-items";
import { acceptedPullTaskRows, alertsNowFigures } from "@/components/ward-management/ward-alerts-figures";
import { seedWardFlowState, wardFlowReducer, type WardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { INBOX_CATEGORIES, inboxItemIsActNow } from "@/components/ward-management/ward-inbox-reducer";
import { acceptedReferralsAwaitingPull } from "@/components/ward-management/referrals/accepted-awaiting-pull";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

const NOW = NOW_ANCHOR;
const MOVEMENT = "WF-003";
const UNIT = "rph-adult-secure";
const ROW_ID = `${INBOX_CATEGORIES.bed_agreed_pull.idPrefix}${MOVEMENT}`;

const rows = (state: WardFlowState) =>
  taskItems(
    {
      movements: state.movements,
      units: state.units,
      configuration: state.configuration,
      inboxSnoozes: state.inboxSnoozes,
      referrals: state.referrals,
    },
    NOW,
  );

describe("K9: Accepted, bed not pulled (movement row)", () => {
  it("shows once per movement, as a neutral accepted row that opens the movement's Pull the bed", () => {
    const state = seedWardFlowState();
    const found = rows(state).filter((item) => item.id === ROW_ID);
    expect(found).toHaveLength(1);
    const row = found[0]!;
    expect(row).toMatchObject({ title: "Accepted, bed not pulled", tone: "neutral", movementId: MOVEMENT });
    expect(inboxItemIsActNow(row.id)).toBe(false);
    expect(alertGroupOf(row)).toBe("accepted");
    expect(alertKindOf(row.id)).toBe("agreed");
    const action = alertActionFor(row, { displayName: "x", from: "x" } as never);
    expect(action).toMatchObject({ kind: "link", label: "Pull the bed" });
    expect((action as { href: string }).href).toMatch(/^\/bedchart\/movements\//);
    expect(alertsNowFigures(rows(state), 0).accepted).toBeGreaterThanOrEqual(1);
    expect(alertsNowFigures([row], 0)).toMatchObject({ actNow: 0, accepted: 1 });
  });

  it("leaves when the bed is pulled", () => {
    const state = wardFlowReducer(seedWardFlowState(), {
      type: "PULL_PATIENT",
      role: "coordinator",
      now: NOW,
      movementId: MOVEMENT,
      unitId: UNIT,
    });
    expect(state.movements.find((m) => m.id === MOVEMENT)?.stage).toBe("pulled");
    expect(rows(state).some((item) => item.id === ROW_ID)).toBe(false);
  });

  it("is not shown to desks that cannot pull, and is never a second row beside Accepted, bed not pulled", () => {
    const state = seedWardFlowState();
    const all = rows(state);
    expect(inboxItemsForRole(all, "coordinator").some((i) => i.id === ROW_ID)).toBe(true);
    expect(inboxItemsForRole(all, "bed_manager").some((i) => i.id === ROW_ID)).toBe(false);
    expect(inboxItemsForRole(all, "ward", ["Rockingham"]).some((i) => i.id === ROW_ID)).toBe(false);
    expect(inboxItemsForRole(all, "ed").some((i) => i.id === ROW_ID)).toBe(false);
    // A movement the referral row already names (a pull that was undone) gets only that row.
    const listed = acceptedReferralsAwaitingPull(state.referrals, state.units, state.movements).filter(
      (entry) => entry.movementId !== undefined,
    );
    for (const entry of listed) {
      expect(all.some((i) => i.id === `${INBOX_CATEGORIES.bed_agreed_pull.idPrefix}${entry.movementId}`)).toBe(false);
    }
    expect(acceptedPullTaskRows([], NOW)).toEqual([]);
  });
});
