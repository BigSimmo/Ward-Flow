import { fireEvent, within } from "@testing-library/react";

/**
 * D-436 item 4 (FLOW-14): the booking's legal answer starts from Legal now as one line with Change.
 * Opens the two choices when they are folded away; does nothing when they already show.
 */
export function openTransportLegalChoice(scope: HTMLElement = document.body) {
  const change = scope.querySelector<HTMLElement>("[data-legal-change]");
  if (change) fireEvent.click(change);
}

/** Chooses a legal answer explicitly, pressing Change first when the choices are folded away. */
export function chooseTransportLegal(testId: string, scope: HTMLElement = document.body) {
  if (!within(scope).queryByTestId(testId)) openTransportLegalChoice(scope);
  fireEvent.click(within(scope).getByTestId(testId));
}
