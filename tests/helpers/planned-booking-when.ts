import { fireEvent, screen } from "@testing-library/react";

/** D-701: a booking opens with no day, time or stay, so a test that books gives them here. */
export function givePlannedBookingWhen({ day = "1", time = "10:00", stay = "7" } = {}) {
  fireEvent.change(screen.getByTestId("ward-planned-day"), { target: { value: day } });
  fireEvent.change(screen.getByTestId("ward-planned-time"), { target: { value: time } });
  fireEvent.change(screen.getByTestId("ward-planned-stay"), { target: { value: stay } });
}
