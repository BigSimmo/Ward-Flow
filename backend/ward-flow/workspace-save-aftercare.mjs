// @ts-check
// What the workspace store (postgres.mjs) does after or around a save: how an audit row's changes
// are stored, and the background preparation of the saving desk's board.
import { createHash } from "node:crypto";
import { warmPart } from "./reply-cache.mjs";

/**
 * The audit row's `changes` as stored. A reset or new scenario replaces the whole board, so the
 * engine names every audit entry of the new scenario as this command's domain audit (H-0642). The
 * permanent audit row keeps how many there were and their SHA-256 instead of the whole list; the
 * entries themselves are in the saved workspace and can be regenerated from the scenario.
 */
export function storedAuditChanges(changes) {
  if (!changes || changes.reset !== true || !Array.isArray(changes.domainAudit)) return changes;
  return {
    ...changes,
    domainAudit: {
      summary: true,
      count: changes.domainAudit.length,
      sha256: createHash("sha256").update(JSON.stringify(changes.domainAudit)).digest("hex"),
    },
  };
}

/**
 * After a save (group 3 check, 5 Dec 2026): builds the saving desk's scoped board for the new row in
 * the background, so the first reconnect after a save is answered from the reply cache instead of
 * rebuilding and compressing the board while every other desk waits behind it. Never awaited by the
 * save, and a failure only means the next reconnect builds it as before.
 *
 * @param {(actorId: string, view: any) => Promise<any>} read The store's own board read.
 * @param {boolean} warmAfterSave Off for tests that count a save's own work.
 */
export function warmBoardAfterSave(read, warmAfterSave) {
  /** Per desk and access: a warm-up in flight, and whether another save asked for one meanwhile. */
  const running = new Map();
  const warm = (key, actorId, view) =>
    read(actorId, view ? { ...view } : view)
      .then((board) => Promise.all([warmPart(board.payload), warmPart(board.partialView?.view)]))
      .catch(() => {})
      .then(() => {
        // One save arrived while this ran: build once more for the newest row, then stop.
        if (running.get(key) === "again") {
          running.set(key, "running");
          return warm(key, actorId, view);
        }
        running.delete(key);
      });
  return (actorId, view, replayed = false) => {
    if (!warmAfterSave || replayed || view?.access?.role === "executive") return;
    const key = JSON.stringify([actorId, view?.access ?? null]);
    // Single flight per access: saves in a burst share one background read, never one each.
    if (running.has(key)) {
      running.set(key, "again");
      return;
    }
    running.set(key, "running");
    void warm(key, actorId, view);
  };
}
