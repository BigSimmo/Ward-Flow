import { describe, expect, it } from "vitest";

import { edMyListCount } from "@/components/ward-management/ed/ed-lists-desktop";
import type { EdScreenContext } from "@/components/ward-management/ed/ed-screen-context";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";

/** REG-56: the My list tab counts people, so somebody in two of its lists is one. Synthetic seed only. */
describe("edMyListCount", () => {
  const state = seedWardFlowState();
  const [first, second] = state.movements.filter((movement) => movement.patientId !== undefined);
  const referral = state.referrals.find(
    (candidate) => candidate.patientId !== first!.patientId && candidate.patientId !== second!.patientId,
  )!;
  const context = (lists: Partial<EdScreenContext>) =>
    ({
      movements: state.movements,
      referrals: state.referrals,
      registryPatients: state.patients,
      needsYouItems: [],
      awaitingReviewPatients: [],
      clearedPatients: [],
      underFormPatients: [],
      outbox: [],
      inbox: [],
      expects: [],
      answeredAll: [],
      ...lists,
    }) as unknown as EdScreenContext;

  it("counts a person in several lists once", () => {
    const needsYouItems = [{ recordId: first!.id }, { recordId: first!.id }] as EdScreenContext["needsYouItems"];
    expect(
      edMyListCount(
        context({
          needsYouItems,
          awaitingReviewPatients: [first!],
          clearedPatients: [first!, second!],
          underFormPatients: [first!],
          outbox: [second!],
        }),
      ),
    ).toBe(2);
  });

  it("does not grow when a legal time puts somebody already listed on Needs you too", () => {
    const before = context({ underFormPatients: [first!] });
    const after = context({
      underFormPatients: [first!],
      needsYouItems: [{ recordId: first!.id }] as EdScreenContext["needsYouItems"],
    });
    expect(edMyListCount(after)).toBe(edMyListCount(before));
  });

  it("still counts a person held only as a referral, and nobody when every list is empty", () => {
    const inbox = [{ referral }] as unknown as EdScreenContext["inbox"];
    expect(edMyListCount(context({ awaitingReviewPatients: [first!], inbox }))).toBe(2);
    expect(edMyListCount(context({}))).toBe(0);
  });

  it("leaves out an answered review, which is finished", () => {
    const answeredAll = [{ referral }] as unknown as EdScreenContext["answeredAll"];
    expect(edMyListCount(context({ awaitingReviewPatients: [first!], answeredAll }))).toBe(1);
  });
});
