import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { BandBar } from "@/components/ward-management/delays/delays-board-parts";

afterEach(cleanup);

describe("N-08: the band bar's name adds up", () => {
  it("names the people with no recorded time", () => {
    render(<BandBar bands={[1, 0, 0, 0]} unrecorded={2} />);
    expect(screen.getByRole("img")).toHaveAccessibleName(/time not recorded: 2$/u);
  });

  it("says nothing extra when every time is recorded", () => {
    render(<BandBar bands={[1, 0, 0, 0]} />);
    expect(screen.getByRole("img").getAttribute("aria-label")).not.toContain("time not recorded");
  });
});
