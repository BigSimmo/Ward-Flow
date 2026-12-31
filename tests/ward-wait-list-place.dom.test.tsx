import "@testing-library/jest-dom/vitest";
import { wardReferralInboxEntries } from "@/components/ward-management/referrals/referral-inbox";
import { render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/link", () => ({
  default: ({ children, href, ...rest }: { children: ReactNode; href: string }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

import type { Admission } from "@/components/ward-management/ward-admissions";
import { WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import {
  nextDischargeWords,
  nextExpectedDischarge,
  referralRowLegalStatus,
  waitListAhead,
  WardWaitList,
  wardWaitList,
  wardWaitListEntries,
} from "@/components/ward-management/ward/ward-wait-list";

/**
 * 0.5 (approved 1 Dec 2026): a person on a full ward's wait list sees their place in it and the
 * ward's next expected discharge, from dates already held. It ranks no one: the place is the list's
 * own oldest-first order. Synthetic data only.
 */
const state = seedWardFlowState();
const UNIT = "rph-adult-secure";

describe("waitListAhead", () => {
  it("counts the people ahead in the ward's own oldest-first order", () => {
    const list = wardWaitList(state.movements, UNIT);
    expect(list.length).toBeGreaterThan(1);
    list.forEach((movement, index) => expect(waitListAhead(state.movements, UNIT, movement.id)).toBe(index));
  });

  it("puts a referral the ward wait-listed in the same order, once, until it is answered (R2-3-3)", () => {
    const listed = wardWaitList(state.movements, UNIT);
    const base = state.referrals.find((item) =>
      item.destinations.some((line) => line.destination.kind === "psychiatric_ward"),
    )!;
    const line = base.destinations.find((item) => item.destination.kind === "psychiatric_ward")!;
    const asked = {
      ...base,
      id: "RF-R233",
      raisedAt: 1,
      destinations: [
        {
          ...line,
          destination: { ...line.destination, unitId: UNIT } as typeof line.destination,
          state: "queued" as const,
          withdrawnAt: undefined,
          addedBy: undefined,
          waitlistedAt: 5,
        },
      ],
    };
    const entries = wardWaitListEntries(state.movements, wardReferralInboxEntries([asked], UNIT), UNIT);
    expect(entries.map((entry) => entry.id)).toEqual(["RF-R233", ...listed.map((movement) => movement.id)]);
    expect(waitListAhead(state.movements, UNIT, listed[0]!.id, wardReferralInboxEntries([asked], UNIT))).toBe(1);
    const answered = { ...asked, destinations: [{ ...asked.destinations[0]!, state: "accepted" as const }] };
    expect(wardWaitListEntries(state.movements, wardReferralInboxEntries([answered], UNIT), UNIT)).toHaveLength(
      listed.length,
    );
    expect(
      wardWaitListEntries(state.movements, wardReferralInboxEntries([asked], "another-ward"), "another-ward"),
    ).toHaveLength(0);
  });

  it("is undefined for someone not on that ward's list", () => {
    const listed = wardWaitList(state.movements, UNIT);
    const other = state.movements.find((movement) => !listed.includes(movement))!;
    expect(waitListAhead(state.movements, UNIT, other.id)).toBeUndefined();
  });
});

describe("nextExpectedDischarge", () => {
  const stay = (id: string, stayState: string, expectedDischargeAt: number | null, unitId = "u1") =>
    ({ id, unitId, state: stayState, expectedDischargeAt }) as unknown as Admission;

  it("takes the earliest date still to come on a stay now on the ward", () => {
    const stays = [
      stay("a", "occupied", 500),
      stay("b", "occupied", 200),
      stay("c", "occupied", null),
      stay("d", "pulled", 150),
      stay("e", "occupied", 50),
    ];
    expect(nextExpectedDischarge(stays, "u1", 100)).toEqual({ at: 200, passed: false });
  });

  it("says a passed date as passed when no date is still to come, and nothing when none is held", () => {
    expect(nextExpectedDischarge([stay("a", "occupied", 50), stay("b", "occupied", 80)], "u1", 100)).toEqual({
      at: 50,
      passed: true,
    });
    expect(nextDischargeWords([stay("a", "occupied", 50)], "u1", 100)).toMatch(/^expected discharge passed /u);
    expect(nextDischargeWords([stay("a", "occupied", 500, "u2")], "u1", 100)).toBe("no discharge date recorded");
  });
});

describe("the ward's Wait list", () => {
  it("says when the ward next expects a discharge beside its order", () => {
    const unit = state.units.find((candidate) => candidate.id === UNIT)!;
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <WardWaitList unit={unit} />
      </WardFlowProvider>,
    );
    expect(screen.getByTestId("ward-wait-list-note")).toHaveTextContent(
      `Oldest referral first, ${nextDischargeWords(state.admissions, UNIT, NOW_ANCHOR)}`,
    );
  });
});

describe("a referral row's legal status (NEW-40)", () => {
  it("shows what the referral stated, then the patient record, then says it is not recorded", () => {
    expect(referralRowLegalStatus("Voluntary", undefined)).toBe("Voluntary");
    expect(referralRowLegalStatus("Not recorded", "Voluntary")).toBe("Voluntary");
    expect(referralRowLegalStatus(undefined, undefined)).toBe("Legal status not recorded");
  });
});
