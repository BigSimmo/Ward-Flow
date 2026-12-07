import { describe, expect, it } from "vitest";

import { referralsAreClear, referralsEmptyLine } from "@/components/ward-management/ward/ward-home-tab-props";

/** FLOW-2: a referral waiting in the ward's inbox is never reported as "none waiting". Synthetic counts only. */
describe("Ward Home referrals line", () => {
  it("says none are waiting only when the inbox is empty", () => {
    expect(referralsEmptyLine(0)).toBe("No referrals waiting.");
    expect(referralsEmptyLine(-1)).toBe("No referrals waiting.");
  });

  it("points to the Referrals tab, singular and plural", () => {
    expect(referralsEmptyLine(1)).toBe("1 referral is waiting in the Referrals tab.");
    expect(referralsEmptyLine(3)).toBe("3 referrals are waiting in the Referrals tab.");
  });

  it("is clear only with nothing incoming and nothing in the inbox", () => {
    expect(referralsAreClear(0, 0)).toBe(true);
    expect(referralsAreClear(0, 1)).toBe(false);
    expect(referralsAreClear(2, 0)).toBe(false);
    expect(referralsAreClear(1, 1)).toBe(false);
  });
});
