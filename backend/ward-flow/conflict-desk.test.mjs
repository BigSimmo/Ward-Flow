import assert from "node:assert/strict";
import { test } from "node:test";
import { conflictDesk } from "./conflict-desk.mjs";

const client = (rows) => ({ query: async () => ({ rows }) });
const save = (revision, actor_role, outcome = "accepted") => ({ revision: String(revision), actor_role, outcome });

test("R2-11-3: names the one role that saved since the sender's board", async () => {
  const rows = [save(6, "ed", "stale"), save(6, "ward"), save(5, "ward"), save(4, "coordinator")];
  assert.deepEqual(await conflictDesk(client(rows), "w", 4), { desk: "Nurse in charge" });
});

test("R2-11-3: keeps 'Another desk' when two roles saved, none is known, or the board is far behind", async () => {
  assert.deepEqual(await conflictDesk(client([save(6, "ward"), save(5, "ed")]), "w", 4), {});
  assert.deepEqual(await conflictDesk(client([save(4, "ward")]), "w", 4), {});
  const many = Array.from({ length: 50 }, (_, index) => save(100 - index, "ward"));
  assert.deepEqual(await conflictDesk(client(many), "w", 4), {});
  assert.deepEqual(await conflictDesk(client(many), "w", 99), { desk: "Nurse in charge" });
});

test("FD-23: a ward is told a nurse in charge saved only when it was its own ward", async () => {
  const from = (...unitIds) => ({ ...save(5, "ward"), actor_scope: { kind: "ward", unitIds } });
  const ward = { role: "ward", scope: { kind: "ward", unitIds: ["rph-adult-secure"] } };
  const manager = { role: "bed_manager", scope: { kind: "site", siteCode: "RPH" } };
  const ask = (rows, asking) => conflictDesk(client(rows), "w", 4, asking);
  assert.deepEqual(await ask([from("gry-adult-secure")], ward), {});
  assert.deepEqual(await ask([from("gry-adult-secure")], manager), {});
  assert.deepEqual(await ask([from("rph-adult-secure"), from("gry-adult-secure")], ward), {});
  assert.deepEqual(await ask([save(5, "ward")], ward), {});
  assert.deepEqual(await ask([from("rph-adult-secure")], ward), { desk: "Nurse in charge" });
  assert.deepEqual(await ask([save(5, "coordinator")], ward), { desk: "Bed coordinator" });
  const coordinator = { role: "coordinator", scope: { kind: "statewide" } };
  assert.deepEqual(await ask([from("gry-adult-secure")], coordinator), { desk: "Nurse in charge" });
});
