import { describe, expect, it } from "vitest";

import { ACCEPT_SECOND_TAP_GUARD_MS as boardGuard } from "@/components/ward-management/referrals/referral-tap-guard";
import { ACCEPT_SECOND_TAP_GUARD_MS as matchGuard } from "@/components/ward-management/referrals/use-referral-match-state";

describe("referral double-tap guard", () => {
  it("is the same window on the board and in the match panel", () => {
    expect(boardGuard).toBe(matchGuard);
  });
});
