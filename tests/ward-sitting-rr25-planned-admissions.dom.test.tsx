import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { ComingIn } from "@/components/ward-management/capacity/capacity-coming-in";
import { PlannedAdmissionsPanel } from "@/components/ward-management/capacity/planned-admissions-panel";
import { PLANNED_ADMISSION_REASONS } from "@/components/ward-management/ward-admissions";
import { WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { allUnits, NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import { givePlannedBookingWhen } from "./helpers/planned-booking-when";

/* RR-25 (clinical sitting 26 Dec 2026): no age group is assumed, and a booking never reads as a kept bed. */
describe("planned admissions", () => {
  afterEach(cleanup);

  it("opens the age group blank and will not book until one is chosen", () => {
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <PlannedAdmissionsPanel now={NOW_ANCHOR} />
      </WardFlowProvider>,
    );
    const set = (id: string, value: string) => fireEvent.change(screen.getByTestId(id), { target: { value } });
    fireEvent.click(screen.getByTestId("ward-planned-book"));
    set("ward-planned-who", "initials");
    set("ward-planned-initials", "cd");
    set("ward-planned-reason", PLANNED_ADMISSION_REASONS[0]);
    set("ward-planned-unit", "sjgs-adult-open");
    set("ward-planned-legal", "Voluntary");
    // D-701: the day, time and stay are asked for too.
    givePlannedBookingWhen();
    expect(screen.getByTestId("ward-planned-age")).toHaveValue("");
    expect(screen.getByTestId("ward-planned-submit")).toHaveAttribute("aria-disabled", "true");
    fireEvent.click(screen.getByTestId("ward-planned-submit"));
    expect(screen.queryByTestId("ward-planned-PA-01")).toBeNull();
    set("ward-planned-age", "Adult");
    fireEvent.click(screen.getByTestId("ward-planned-submit"));
    expect(screen.getByTestId("ward-planned-PA-01")).toBeInTheDocument();
  });

  it("shows the ready mark on today's rows only, and No bed kept on later days", () => {
    const rows = allUnits().map((unit) => ({ unit, ready: 2 }));
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <ComingIn now={NOW_ANCHOR} wardRows={rows as never} />
      </WardFlowProvider>,
    );
    for (const lane of screen.getAllByRole("button", { name: /^(Tomorrow|Later)/ })) {
      fireEvent.click(lane);
      expect(screen.queryByText("Bed ready on ward")).toBeNull();
    }
    expect(screen.getAllByText("No bed kept").length).toBeGreaterThan(0);
  });
});
