import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { PatientWardChangeCard } from "@/components/ward-management/patients/patient-ward-change-card";
import { onPerthDate } from "@/components/ward-management/ward-entered-late-field";
import { perthIsoDay } from "@/components/ward-management/ward-clock";
import { BedConfirmedValue } from "@/components/ward-management/ward/ward-bed-confirm-date";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

const DEMO_DAY_ZERO = new Date("2026-10-23T16:00:00.000Z"); // midnight in Perth

describe("Change return time (R2-46-13)", () => {
  it("takes any date typed after Another date, and keeps the quick days", () => {
    const onChangeReturn = vi.fn();
    render(
      <PatientWardChangeCard
        now={NOW_ANCHOR}
        dayZero={DEMO_DAY_ZERO}
        form="return"
        onFormChange={vi.fn()}
        onRecordLeave={vi.fn()}
        onGoneToEd={vi.fn()}
        onSaveDischarge={vi.fn()}
        onChangeReturn={onChangeReturn}
        roleLimit={() => undefined}
      />,
    );
    const day = screen.getByLabelText("Day");
    expect(Array.from(day.querySelectorAll("option"), (option) => option.textContent)).toEqual([
      "Today",
      "Tomorrow",
      expect.stringMatching(/^In 2 days/u),
      expect.stringMatching(/^In 3 days/u),
      expect.stringMatching(/^In 7 days/u),
      "Another date",
    ]);
    fireEvent.change(screen.getByLabelText("Expected back time"), { target: { value: "2:30 pm" } });
    fireEvent.change(day, { target: { value: "another" } });
    const save = screen.getByRole("button", { name: "Save return time" });
    fireEvent.click(save);
    expect(onChangeReturn).not.toHaveBeenCalled();

    const target = new Date(DEMO_DAY_ZERO.getTime() + 40 * 24 * 60 * 60_000);
    const iso = perthIsoDay(target);
    const [year, month, date] = iso.split("-");
    fireEvent.change(screen.getByTestId("ward-patient-leave-other-date"), {
      target: { value: `${date}/${month}/${year}` },
    });
    fireEvent.click(save);
    expect(onChangeReturn).toHaveBeenCalledWith(onPerthDate(iso, "14:30", DEMO_DAY_ZERO), undefined);
  });
});

describe("The bed page's Confirmed row (FE-30)", () => {
  it("offers Confirm discharge date beside Not yet confirmed, and words only when there is nothing to confirm", () => {
    const onConfirm = vi.fn();
    const { container, rerender } = render(<BedConfirmedValue words="Not yet confirmed" onConfirm={onConfirm} />);
    fireEvent.click(screen.getByRole("button", { name: "Confirm discharge date" }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
    rerender(<BedConfirmedValue words="Confirmed" />);
    expect(container).toHaveTextContent(/^Confirmed$/u);
  });
});
