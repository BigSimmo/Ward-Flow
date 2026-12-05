import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { ReviewAndCorrections } from "@/components/ward-management/referrals/folded-history";

describe("ReviewAndCorrections (psychology audit P16)", () => {
  it("draws nothing when there is nothing to review", () => {
    const { container } = render(<ReviewAndCorrections count={0}>x</ReviewAndCorrections>);
    expect(container).toBeEmptyDOMElement();
  });

  it("is one closed group that names its count", () => {
    render(
      <ReviewAndCorrections count={2}>
        <button type="button">Withdraw</button>
      </ReviewAndCorrections>,
    );
    const group = screen.getByTestId("ward-referral-match-review-group");
    expect(group).not.toHaveAttribute("open");
    expect(group).toHaveTextContent("Review and corrections");
    expect(group).toHaveTextContent("2");
  });
});
