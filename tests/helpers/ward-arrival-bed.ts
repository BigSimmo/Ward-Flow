/** MR-21 (26 Dec 2026): WF-014 travels with no bed pulled, so check-in asks for the bed first. */
import { fireEvent, screen, within } from "@testing-library/react";

/** Chooses the first ready bed in the check-in bed step and returns its number, "07". */
export async function chooseFirstArrivalBed(): Promise<string> {
  const step = await screen.findByTestId("ward-pull-then-arrive");
  const bed = within(step).getAllByRole("radio")[0] as HTMLInputElement;
  fireEvent.click(bed);
  fireEvent.click(within(step).getByRole("button", { name: "Use this bed" }));
  return bed.value.padStart(2, "0");
}
