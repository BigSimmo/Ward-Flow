// @ts-check
// The background board warm-up after a save: skipped on an idempotent replay, and one read in flight
// per desk and access however many saves arrive meanwhile.
import assert from "node:assert/strict";
import { test } from "node:test";
import { warmBoardAfterSave } from "./workspace-save-aftercare.mjs";

const view = { access: { role: "ward", scope: { kind: "ward", unitIds: ["A"] } } };

function gate() {
  /** @type {() => void} */
  let open = () => {};
  const done = new Promise((resolve) => {
    open = () => resolve(undefined);
  });
  return { done, open };
}

test("a replayed save does not warm the board", async () => {
  let reads = 0;
  const warm = warmBoardAfterSave(async () => ({ reads: (reads += 1) }), true);
  warm("actor", view, true);
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(reads, 0);
});

test("saves in a burst share one read in flight, then one more for the newest row", async () => {
  let reads = 0;
  const first = gate();
  const warm = warmBoardAfterSave(async () => {
    reads += 1;
    if (reads === 1) await first.done;
    return {};
  }, true);
  warm("actor", view);
  warm("actor", view);
  warm("actor", view);
  assert.equal(reads, 1);
  first.open();
  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.equal(reads, 2);
});

test("a different desk is not held behind another", async () => {
  let reads = 0;
  const hold = gate();
  const warm = warmBoardAfterSave(async () => {
    reads += 1;
    await hold.done;
    return {};
  }, true);
  warm("actor-a", view);
  warm("actor-b", view);
  assert.equal(reads, 2);
  hold.open();
});
