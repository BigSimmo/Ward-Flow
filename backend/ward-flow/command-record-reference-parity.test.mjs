import assert from "node:assert/strict";
import { test } from "node:test";
import * as engine from "./dist/engine.mjs";
import { missingCommandRecords, planSave } from "./records.mjs";

test("stale-save candidates use the same record targets as command scope", () => {
  const at = new Date("2026-11-04T12:00:00Z");
  const world = engine.seedWorld(at);
  const access = { role: "coordinator", scope: { kind: "service", service: "East Metro" } };
  const role = "coordinator";
  const now = engine.worldNow(world, at);
  const changeUrgency = (movementId) => ({ type: "CHANGE_URGENCY", role, now, movementId, urgency: 2 });
  const movement = world.state.movements.find(
    (row) => !engine.commandRefusal(world, access, changeUrgency(row.id), at),
  );
  assert.ok(movement);
  const commands = [
    changeUrgency(movement.id),
    { type: "ACKNOWLEDGE_INBOX_ITEM", role, now, inboxItemId: `arrival-late-${movement.id}` },
    {
      type: "COMPLETE_BED_MEETING_ACTION",
      role,
      now,
      action: "chase_ward",
      subject: { kind: "movement", id: movement.id },
    },
  ];
  const priorRevision = 2;
  const core = planSave([], world, 1).core;
  const withoutMovement = {
    ...world,
    state: { ...world.state, movements: world.state.movements.filter((row) => row.id !== movement.id) },
  };
  for (const command of commands) {
    assert.equal(engine.validCommand(command), true, command.type);
    assert.equal(engine.commandRefusal(world, access, command, at), null, command.type);
    assert.ok(engine.commandRefusal(withoutMovement, access, command, at), command.type);
    const commandReferences = () => engine.commandRecordReferences(command);
    const candidates = (before) =>
      missingCommandRecords({ core, before, commandReferences, expectedRevision: 1, priorRevision, seen: undefined });
    assert.deepEqual(candidates(world), [], command.type);
    assert.deepEqual(candidates(withoutMovement), [{ collection: "movements", record_id: movement.id, since: 1 }]);
  }
});
