// V2-49 (D-436): a hero band that asks for phone columns sits in an even grid on a phone, so
// Movements' six stages show whole (3 x 2) instead of being cut after the fourth. Synthetic data.
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { HeroBand } from "@/components/wf/hero-top";

afterEach(cleanup);

const cells = ["Referred", "Review", "Accepted", "Pulled", "Handover", "Moving"].map((label, index) => ({
  id: label,
  label,
  value: index + 1,
}));

describe("HeroBand phone columns", () => {
  it("marks the list with its columns when it fits the phone", () => {
    render(<HeroBand title="Stages" cells={cells} fitPhone phoneColumns={3} />);
    expect(screen.getByRole("list", { name: "Stages" })).toHaveAttribute("data-phone-cols", "3");
  });

  it("leaves a scrolling band alone", () => {
    render(<HeroBand title="Stages" cells={cells} phoneColumns={3} />);
    expect(screen.getByRole("list", { name: "Stages" })).not.toHaveAttribute("data-phone-cols");
  });
});
