// General audit fault 53: a desk covering two wards headed both wards' work with the first ward's
// name. Synthetic data only.
import { renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { ownWardName } from "@/components/ward-management/alerts/alerts-checking";
import { useWaitingDeskWords } from "@/components/ward-management/delays/waiting-desk-words";
import { useWardDeskPlace, wardDeskTitle } from "@/components/ward-management/referrals/referral-ward-desk";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";

const desk = vi.hoisted(() => ({
  access: { role: "ward", scope: { kind: "ward", unitIds: ["rph-adult-secure", "rph-older-adult"] } },
}));
vi.mock("@/components/ward-management/shell/ward-access-store", async (original) => ({
  ...(await original<typeof import("@/components/ward-management/shell/ward-access-store")>()),
  useEffectiveWardAccess: () => desk.access,
}));

const units = seedWardFlowState().units;

describe("a desk covering two wards", () => {
  it('says "your wards", and the ward\'s name with only one', () => {
    const { result, rerender } = renderHook(() => ({
      place: useWardDeskPlace(units),
      waiting: useWaitingDeskWords(units),
    }));
    expect(wardDeskTitle(result.current.place.ownWardName, 2)).toBe("2 for your wards to answer");
    expect(result.current.waiting.ownWardName).toBe("your wards");
    // Alerts said "No alert for" the first ward over both wards' alerts.
    expect(
      ownWardName({ role: "ward", scope: { kind: "ward", unitIds: ["rph-adult-secure", "rph-older-adult"] } }, units),
    ).toBe("your wards");
    desk.access = { role: "ward", scope: { kind: "ward", unitIds: ["rph-older-adult"] } };
    rerender();
    const name = units.find((unit) => unit.id === "rph-older-adult")!.name;
    expect(result.current.place.ownWardName).toBe(name);
    expect(result.current.waiting.ownWardName).toBe(name);
    expect(ownWardName({ role: "ward", scope: { kind: "ward", unitIds: ["rph-older-adult"] } }, units)).toBe(name);
  });
});
