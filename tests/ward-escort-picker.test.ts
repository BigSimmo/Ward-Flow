import { describe, expect, it } from "vitest";
import { handoverEscortWords } from "@/components/ward-management/handover/handover-model";
import { escortBadge, escortText, escortValue } from "@/components/ward-management/ward-model-movement-parts";

describe("escort words (item 14)", () => {
  it("names each escort type", () => {
    expect(escortText({ escortRequired: true, escortType: "nurse_and_security" })).toBe("Nurse and security escort");
    expect(escortText({ escortRequired: true, escortType: "police" })).toBe("Police escort");
    expect(escortValue({ escortRequired: true, escortType: "security" })).toBe("Security");
  });
  it("keeps old yes and no bookings readable without guessing a type", () => {
    expect(escortText({ escortRequired: true })).toBe("Escort required");
    expect(escortValue({ escortRequired: true })).toBe("Required");
    expect(escortBadge({ escortRequired: true })).toBe("Escort");
    expect(escortText({ escortRequired: false })).toBe("No escort");
    expect(escortValue({ escortRequired: false })).toBe("Not required");
    expect(escortBadge({ escortRequired: false })).toBe("No escort");
  });
  it("says No escort only when the booking answered none (R2-23-9)", () => {
    for (const unanswered of [undefined, {}]) {
      expect(escortText(unanswered)).toBe("Escort not recorded");
      expect(escortValue(unanswered)).toBe("Not recorded");
      expect(escortBadge(unanswered)).toBe("Escort not recorded");
    }
    expect(handoverEscortWords({})).toBe("Escort not recorded");
  });
});

describe("handover Transport cell escort words (5 Dec 2026)", () => {
  it("shows the escort type, and stays plain for old or no-escort bookings", () => {
    expect(handoverEscortWords({ escort: true, escortType: "police" })).toBe("Police escort");
    expect(handoverEscortWords({ escort: true })).toBe("Escort required");
    expect(handoverEscortWords({ escort: false })).toBe("No escort");
  });
});
