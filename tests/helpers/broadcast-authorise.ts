import { fireEvent, screen } from "@testing-library/react";

/**
 * Item 22 (30 Nov 2026 rulings): a Critical broadcast says in one line why it is Critical, and the
 * "I'm authorised" tick shows only for Critical and for a send to Everyone. This fills the reason when
 * the composer asks for one, then ticks the box named by `tickLabel` when it is shown.
 */
export function authoriseBroadcast(tickLabel: string | RegExp = /I'm authorised to send this to/i): void {
  const reason = screen.queryByTestId("ward-alerts-broadcast-critical-reason");
  if (reason) fireEvent.change(reason, { target: { value: "Synthetic reason for this test" } });
  const tick = screen.queryByLabelText(tickLabel);
  if (tick) fireEvent.click(tick);
}
