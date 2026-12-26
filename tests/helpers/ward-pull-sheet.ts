import { fireEvent, screen, within } from "@testing-library/react";

/**
 * Finishes the Pull the bed sheet the ward's Bed board opens for an ED, ambulance or community
 * referral (P-611): answers the facts it asks for, then confirms the pull. Synthetic answers only.
 */
export async function finishPullSheet() {
  const sheet = await screen.findByTestId("home-pull-accepted-sheet");
  const confirm = await within(sheet).findByTestId("ward-pull-accepted-confirm");
  fireEvent.click(within(sheet).getByRole("radio", { name: "Voluntary" }));
  fireEvent.change(within(sheet).getByRole("combobox", { name: /legal form/i }), { target: { value: "none" } });
  fireEvent.click(within(sheet).getByRole("radio", { name: /general/i }));
  fireEvent.click(confirm);
}
