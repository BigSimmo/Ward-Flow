import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { WardGroupHeading } from "@/components/ward-management/ward-record-row";

describe("WardGroupHeading", () => {
  it("counts people and says so, because a patient carries several delays at once", () => {
    render(<WardGroupHeading title="No suitable bed anywhere" people={2} />);
    expect(screen.getByText("2 people")).toBeInTheDocument();
  });

  it("says '1 person', not '1 people'", () => {
    render(<WardGroupHeading title="Legal authority running out" people={1} />);
    expect(screen.getByText("1 person")).toBeInTheDocument();
  });

  it("refuses a group heading of nought — an empty group is stated in words, not headed", () => {
    expect(() => render(<WardGroupHeading title="Awaiting transport" people={0} />)).toThrow(/nought/u);
  });
});
