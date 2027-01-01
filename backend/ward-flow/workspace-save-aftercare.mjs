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

/**
 * Runs `run` in one transaction. `onError` hears a failure before the rollback is awaited.
 *
 * `readOnly`: nothing was written, so COMMIT only lets the locks go and its answer can change
 * nothing. The result is handed back without waiting a round trip for it; the connection returns to
 * the pool once it has answered.
 * @param {any} pool
 * @param {() => Date} clock
 * @param {(error: any) => void} onError
 */
export function createTransaction(pool, clock, onError) {
  return async (
    /** @type {(client: any, at: Date) => Promise<any>} */ run,
    /** @type {{ readOnly?: boolean }} */ { readOnly = false } = {},
  ) => {
    const client = await pool.connect();
    /** @type {unknown} */
    let rollbackFailure;
    let committing = false;
    try {
      await client.query("BEGIN");
      // A transaction owns this clock value; lock() refreshes it after any row-lock wait.
      const result = await run(client, new Date(clock().getTime()));
      if (readOnly) {
        committing = true;
        void client.query("COMMIT").then(
          () => client.release(),
          (/** @type {unknown} */ error) => client.release(error),
        );
        return result;
      }
      await client.query("COMMIT");
      return result;
    } catch (error) {
      onError(error);
      try {
        await client.query("ROLLBACK");
      } catch (rollbackError) {
        rollbackFailure = rollbackError;
      }
      throw error;
    } finally {
      if (!committing) client.release(rollbackFailure);
    }
  };
}

/**
 * Start-up: opens the connections the pool keeps, then lets `readBoard` put the board into this
 * process, so no desk waits for either. Read only, and best effort: a
 * failure leaves the next request to do the same work.
 * @param {any} pool
 * @param {() => Promise<void>} readBoard
 */
export async function warmStore(pool, readBoard) {
  const wanted = pool.options?.min ?? 0;
  if (pool.totalCount < wanted) {
    const opened = await Promise.allSettled(Array.from({ length: wanted }, () => pool.connect()));
    for (const client of opened) if (client.status === "fulfilled") client.value.release();
  }
  await readBoard();
}
