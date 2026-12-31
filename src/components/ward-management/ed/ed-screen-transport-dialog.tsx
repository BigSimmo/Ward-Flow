// When the "Log transport booking" popup is open. The popup itself is `ed-transport-booking-dialog.tsx`,
// which loads with the board's other press-to-open forms so the booking form stays out of the board's
// first load on a phone.
import type { ReactNode } from "react";
import { bookTransportBlockedReason } from "./ed-blocked-reasons";
import { EdTransportDialog } from "./ed-row-dialogs-lazy";
import type { EdBoardRowModel } from "./ed-screen-board-row";
import type { EdScreenContext } from "./ed-screen-context";

/**
 * The dialog stays open while booking is possible. A lapsed hold no longer blocks it (D-355): booking
 * goes ahead once the person confirms the bed is still held. A journey that cannot be booked at all
 * (diverted, already moving, no bed pulled, already booked) closes it and leaves an open draft in place.
 */
export function isEdTransportDialogOpen(row: Pick<EdBoardRowModel, "movement" | "transportOpen">): boolean {
  return row.transportOpen && !bookTransportBlockedReason(row.movement);
}

export function renderEdTransportDialog(row: EdBoardRowModel, ctx: EdScreenContext): ReactNode {
  return isEdTransportDialogOpen(row) ? <EdTransportDialog key={row.movement.id} row={row} ctx={ctx} /> : null;
}
