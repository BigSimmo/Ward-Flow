import type { WardFlowEvent } from "./ward-flow-events";
import type { WardFlowState } from "./ward-flow-reducer";
import { waitingBedKeys } from "./ward-shared-pending-command";

/**
 * Item 27 (18 Dec 2026): the D-421 stay steps that show on their row at once, before the shared
 * save confirms. Each has the standard Undo toast and a bed tile that says "Waiting to save" while
 * it goes (D-151). Accept, decline and collect are never shown early: a row that looks saved but
 * failed would mislead, so those wait for the server as before.
 */
export const OPTIMISTIC_STEP_TYPES: ReadonlySet<string> = new Set([
  "RECORD_LEAVE_BED",
  "RECORD_STAY_DISCHARGE_BLOCKER",
  "CLEAR_STAY_DISCHARGE_BLOCKER",
  "SET_DISCHARGE_BARRIER",
  "UPDATE_EXPECTED_DISCHARGE",
  "RECORD_RESTRICTIVE_PRACTICE_START",
]);

type BoardStays = Parameters<typeof waitingBedKeys>[1];

/**
 * The waiting saves to show early: a listed step, not failed, whose bed tile can say it is still
 * saving. A failed or uncertain save is never shown as done: its row goes back to the board.
 */
export function optimisticStepEvents(
  commands: readonly ({ event: WardFlowEvent; commandId: string } | null)[],
  failed: ReadonlySet<string>,
  board: BoardStays,
): WardFlowEvent[] {
  return commands.flatMap((command) =>
    command &&
    OPTIMISTIC_STEP_TYPES.has(command.event.type) &&
    !failed.has(command.commandId) &&
    waitingBedKeys([command], board).length > 0
      ? [command.event]
      : [],
  );
}

type Command = { event: WardFlowEvent; commandId: string };
type ViewBoard = NonNullable<BoardStays> & { revision: number };

/**
 * The shared client's record of early steps: which saves failed (their rows show the board), and
 * accepted steps whose reply carried no board, kept until a board at their revision arrives so the
 * row does not flick back meanwhile.
 */
export class OptimisticSteps {
  private failed = new Set<string>();
  private ahead: (Command & { revision: number })[] = [];
  settled(commandId: string, status: string) {
    if (status === "failed") this.failed.add(commandId);
    else this.failed.delete(commandId);
  }
  landed(command: Command, revision: number) {
    if (OPTIMISTIC_STEP_TYPES.has(command.event.type)) this.ahead.push({ ...command, revision });
  }
  /**
   * The view's save markers: the beds a waiting save will change (D-151) and the steps to show
   * early over the board about to be published (`next`; null when cleared), else the one shown now.
   */
  view(waiting: readonly (Command | null)[], next: ViewBoard | null | undefined, current: ViewBoard | null) {
    const board = next === undefined ? current : next;
    this.ahead = board ? this.ahead.filter((landed) => landed.revision > board.revision) : [];
    return {
      waitingBeds: waitingBedKeys(waiting, next, current),
      optimisticEvents: optimisticStepEvents([...this.ahead, ...waiting], this.failed, board),
    };
  }
}

/**
 * The board with the waiting steps applied, in order. A step the engine would refuse here is left
 * out, so an early row never adds a refusal the server has not made. The provider passes the
 * reducer, so the shared client that lists these steps does not load it.
 */
export function applyOptimisticSteps(
  state: WardFlowState,
  events: readonly WardFlowEvent[],
  reduce: (state: WardFlowState, event: WardFlowEvent) => WardFlowState,
): WardFlowState {
  let shown = state;
  for (const event of events) {
    try {
      const next = reduce(shown, event);
      if (next.rejections.length === shown.rejections.length) shown = next;
    } catch {
      /* The server's answer decides; this step simply waits. */
    }
  }
  return shown;
}
