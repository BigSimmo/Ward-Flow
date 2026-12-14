import { describe, expect, it } from "vitest";
import {
  catchmentForSuburb,
  catchmentFromAddress,
  catchmentLetterWords,
  catchmentReadyRow,
} from "@/components/ward-management/referrals/referral-catchment-suggestion";

/*
 * D-436 item 8 (V3-13, Josh 13 Dec 2026): once the address is known, a new referral collapses the
 * catchment to one confirmed line with Change. Only an unambiguous, reviewed lookup with a region
 * counts; everything else stays for the referrer to confirm. Synthetic suburbs and teams.
 */
describe("catchment from the address on the record (D-436 item 8)", () => {
  // D-444 (Josh, 14 Dec 2026): a region that comes only from the unverified prototype clinic mapping
  // is suggested, never confirmed by itself. The reviewed S2015 list gives no region fact, so Midland
  // still gets a suggestion but is not auto-confirmed.
  it("does not auto-confirm a region that comes only from the unverified clinic mapping", () => {
    expect(catchmentForSuburb("Midland", "Midland")).toMatchObject({ team: "Midland", region: "Perth Metropolitan" });
    expect(catchmentFromAddress("Midland", "Midland")).toBeNull();
    expect(catchmentFromAddress("Midland", "Midland", "Midland Community Team")).toBeNull();
  });

  it("leaves it to the referrer when the record names another team", () => {
    expect(catchmentFromAddress("Nedlands", "Subiaco", "Inner City Community Team")).toBeNull();
  });

  it("leaves a country suburb, whose region the sources cannot give, to the referrer", () => {
    expect(catchmentFromAddress("Geraldton", "Geraldton HS")).toBeNull();
  });

  it("leaves an unknown or blank suburb, or a team the lookup does not name, to the referrer", () => {
    expect(catchmentFromAddress("Nowhere Synthetic", "Midland")).toBeNull();
    expect(catchmentFromAddress("", "Midland")).toBeNull();
    expect(catchmentFromAddress("Midland", "Bentley")).toBeNull();
  });

  it("names the catchment the same way in Before you send and the letter", () => {
    expect(catchmentReadyRow({ notKnown: false, confirmed: true, team: "Midland" })).toEqual({
      label: "Catchment",
      value: "Midland",
      state: "done",
    });
    expect(catchmentReadyRow({ notKnown: false, confirmed: false, team: "Midland" }).value).toBe("Midland, suggested");
    expect(catchmentReadyRow({ notKnown: false, confirmed: false, team: "" }).value).toBe("To confirm");
    expect(catchmentLetterWords({ notKnown: true, confirmed: false, team: "" })).toBe("Catchment not known");
    expect(catchmentLetterWords({ notKnown: false, confirmed: false, team: "Midland" })).toBeUndefined();
  });
});
