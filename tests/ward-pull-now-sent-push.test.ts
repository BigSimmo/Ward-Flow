// D-329 item 3 (Josh, 1 Dec 2026): a Pull now reaches the asked wards' phones the moment it is
// sent, before its answer time, once per alert. Push only: no screen row, and the later overdue
// red row keeps its own id. Synthetic data only.
import { describe, expect, it } from "vitest";

import { actNowAlerts, scopedActNowAlerts, seedWorld, worldNow, type SharedWorld } from "../backend/ward-flow/engine";
// Loaded by path so the untyped push module stays out of the typecheck program.
const PUSH_MODULE: string = "../backend/ward-flow/push.mjs";
type PushPayload = (alerts: ReadonlyArray<Record<string, unknown>>) => { title: string; body: string; tag: string };
const pushPayload: PushPayload = ((await import(/* @vite-ignore */ PUSH_MODULE)) as { pushPayload: PushPayload })
  .pushPayload;
import { PULL_NOW_ANSWER_MINUTES } from "../src/components/ward-management/alerts/ward-broadcast-model";
import { activeActNowItems, taskItems } from "../src/components/ward-management/ward-act-now-items";
import type { WardFlowEvent } from "../src/components/ward-management/ward-flow-events";
import { wardFlowReducer } from "../src/components/ward-management/ward-flow-reducer";
import type { WardAccess } from "../src/components/ward-management/ward-role-access";

const at = new Date("2026-10-24T02:00:00Z");
const base = seedWorld(at);
const now = worldNow(base, at);
const MOVEMENT = "WF-003";
const ward = (unitId: string): WardAccess => ({ role: "ward", scope: { kind: "ward", unitIds: [unitId] } });
const ids = (alerts: readonly { id: string }[]) => alerts.map((alert) => alert.id);

function raised(): { world: SharedWorld; asked: string; other: string; id: string } {
  const state = wardFlowReducer(base.state, { type: "RAISE_PULL_NOW", role: "coordinator", now, movementId: MOVEMENT });
  const alert = state.broadcastAlerts.at(-1)!;
  const asked = alert.targetUnitIds![0];
  const other = state.units.find((unit) => !alert.targetUnitIds!.includes(unit.id))!.id;
  return { world: { ...base, state }, asked, other, id: `pull-now-sent-${alert.id}` };
}
const at_ = (minutes: number) => new Date(at.getTime() + minutes * 60_000);

describe("a Pull now is on the asked ward's phone the moment it is sent", () => {
  it("gives the asked ward one alert at once, before the answer time, and none to an unasked ward", () => {
    const { world, asked, other, id } = raised();
    expect(PULL_NOW_ANSWER_MINUTES).toBeGreaterThan(1);
    expect(ids(scopedActNowAlerts(world, ward(asked), at_(1)))).toContain(id);
    expect(scopedActNowAlerts(world, ward(asked), at_(1)).find((a) => a.id === id)?.kind).toBe("pull-now");
    expect(ids(scopedActNowAlerts(world, ward(other), at_(1)))).not.toContain(id);
    expect(ids(actNowAlerts(world, at_(1))).filter((x) => x === id)).toHaveLength(1);
  });

  it("is announced once: the same id on the next sweep, and a different id for the later overdue row", () => {
    const { world, asked, id } = raised();
    const early = ids(scopedActNowAlerts(world, ward(asked), at_(1)));
    expect(ids(scopedActNowAlerts(world, ward(asked), at_(2)))).toEqual(early);
    const late = ids(scopedActNowAlerts(world, ward(asked), at_(PULL_NOW_ANSWER_MINUTES + 2)));
    expect(late).toContain(id);
    // Clinical sitting 26 Dec 2026, Q18: the overdue row has one owner, the coordinator.
    const overdue = (access: WardAccess) =>
      ids(scopedActNowAlerts(world, access, at_(PULL_NOW_ANSWER_MINUTES + 2))).filter(
        (x) => x !== id && x.includes(MOVEMENT),
      );
    expect(overdue({ role: "coordinator", scope: { kind: "statewide" } }).length).toBeGreaterThan(0);
    expect(overdue(ward(asked))).toEqual([]);
  });

  it("is not heard by the coordinator or a bed manager, and is never a screen row", () => {
    const { world, id } = raised();
    for (const access of [
      { role: "coordinator", scope: { kind: "statewide" } },
      { role: "bed_manager", scope: { kind: "statewide" } },
    ] as WardAccess[])
      expect(ids(scopedActNowAlerts(world, access, at_(1)))).not.toContain(id);
    expect(ids(activeActNowItems(world.state, now + 1))).not.toContain(id);
    expect(ids(taskItems(world.state, now + 1))).not.toContain(id);
  });

  it("stops once the ward answers, and once the alert ends", () => {
    const { world, asked, id } = raised();
    const alert = world.state.broadcastAlerts.at(-1)!;
    const answered = wardFlowReducer(world.state, {
      type: "REPLY_BROADCAST_ALERT",
      role: "ward",
      now: now + 1,
      alertId: alert.id,
      unitId: asked,
      answer: "pulling_now",
    } as WardFlowEvent);
    expect(ids(scopedActNowAlerts({ ...world, state: answered }, ward(asked), at_(2)))).not.toContain(id);
    expect(ids(scopedActNowAlerts(world, ward(asked), at_(alert.expiresAt - now + 1)))).not.toContain(id);
  });

  it("words the push as a count only, with no ward, patient or bed named", () => {
    const one = pushPayload([{ id: "x", site: "Secret Site", kind: "pull-now" }]);
    expect(one).toMatchObject({ title: "BedChart: Pull now. A bed is needed.", tag: "ward-flow-act-now" });
    expect(`${one.title} ${one.body}`).not.toMatch(/Secret Site|WF-|BCAST/);
    expect(pushPayload([{ kind: "pull-now" }, { kind: "pull-now" }]).title).toBe("BedChart: 2 Pull now requests");
  });
});
