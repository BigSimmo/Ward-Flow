import { describe, expect, it } from "vitest";

import { needsYouCount } from "@/components/ward-management/figures/decision-counts";
import { INBOX_CATEGORIES } from "@/components/ward-management/ward-inbox-reducer";
import { alertsNowFigures, bellCountTitle } from "@/components/ward-management/ward-alerts-figures";

// Item 85 (18 Dec 2026): Home's "Needs you", the bell and Alerts' "Act now" are three honest figures built
// from the one `alertsNowFigures` rule. This pins how they relate so they cannot drift apart.
describe("Needs you, the bell and Alerts agree", () => {
  const act = { id: `${INBOX_CATEGORIES.target_referral_decision.idPrefix}a-1` };
  const act2 = { id: `${INBOX_CATEGORIES.target_referral_decision.idPrefix}a-2` };
  const rows = [act, act2];

  it("share one act-now figure: Alerts' Act now is Home's act now is the bell's act-now part", () => {
    const awaitingPull = 3;
    const figures = alertsNowFigures(rows, awaitingPull);
    // Clinical sitting 26 Dec 2026, Q16: an accepted person is counted and listed, never as act now.
    expect(figures.actNow).toBe(rows.length);
    expect(figures.accepted).toBe(awaitingPull);
    // Home: act now plus the referrals to decide.
    expect(needsYouCount(figures.actNow, 7)).toBe(figures.actNow + 7);
    // The bell: act now, waiting and accepted, never less than Act now.
    expect(figures.outstanding).toBe(figures.actNow + figures.waiting + figures.accepted);
    expect(figures.outstanding).toBeGreaterThanOrEqual(figures.actNow);
  });

  // Q17: the bell counts this desk's own alerts, so the rest are not "waiting on someone else".
  it("the bell's title names its split, so it adds up", () => {
    expect(bellCountTitle(31, 22)).toBe("31 open alerts: 22 act now, 9 waiting or accepted");
    expect(bellCountTitle(1, 1)).toBe("1 open alert: 1 act now, 0 waiting or accepted");
    expect(bellCountTitle(5, undefined)).toBeUndefined();
  });
});
