import { formatInstantWithDay, type Instant } from "../ward-clock";
import type { LeaveBed } from "../ward-model";
import { leaveStateWords } from "../ward-model-leave";
import type { ShiftTileItem } from "./ward-board-model";

/**
 * Clinical sitting 26 Dec 2026, Q28a: Decisions' Before handover band lists people on leave, not back
 * or absent without leave, so the Full bed list need not keep a second copy of it. The words are the
 * one leave rule's (MR-05). `first` is what needs a person now; `last` is leave still running to time.
 */
export function leaveShiftTiles(
  unit: { id: string; name: string },
  leaveBeds: readonly LeaveBed[],
  now: Instant,
  deps: {
    subjectOf: (admissionId: string) => string;
    onOrder: (admissionId: string) => boolean;
    /** D-493: stays absent and recorded Voluntary (`voluntaryAbsenceIds`). */
    voluntaryIds?: ReadonlySet<string>;
  },
): { first: ShiftTileItem[]; last: ShiftTileItem[] } {
  const rows = leaveBeds
    .filter((leave) => leave.unitId === unit.id)
    .map((leave) => {
      const voluntary = deps.voluntaryIds?.has(leave.admissionId) ?? false;
      const label = leaveStateWords(leave, now, voluntary);
      const at = formatInstantWithDay(leave.expectedReturn, now);
      const absent = leave.absentWithoutLeave !== undefined;
      const late = !absent && label !== "On leave";
      const item: ShiftTileItem = {
        key: `leave-${leave.id}`,
        selectableKey: leave.admissionId,
        subject: deps.subjectOf(leave.admissionId),
        label,
        // An absence is red unless recorded Voluntary (D-493).
        // Late back is red for a person on an order and amber when recorded Voluntary (D-332 item 12).
        tone: (absent && !voluntary) || (late && deps.onOrder(leave.admissionId)) ? "danger" : "warn",
        when: "",
        chip: leave.absentWithoutLeave
          ? `since ${formatInstantWithDay(leave.absentWithoutLeave.since, now)}`
          : leave.returnTimeNotKnown
            ? `check by ${at}`
            : `${late ? "due" : "back"} ${at}`,
        text: `Away from ${unit.name}. Bed still held for them.`,
        acts: [{ word: "Mark them back", say: "would record that the person is back on the ward" }],
      };
      return { item, rank: absent ? 0 : late ? 1 : 2, at: leave.absentWithoutLeave?.since ?? leave.expectedReturn };
    })
    .sort((a, b) => a.rank - b.rank || a.at - b.at);
  return {
    first: rows.filter((row) => row.rank < 2).map((row) => row.item),
    last: rows.filter((row) => row.rank === 2).map((row) => row.item),
  };
}
