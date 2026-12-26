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
