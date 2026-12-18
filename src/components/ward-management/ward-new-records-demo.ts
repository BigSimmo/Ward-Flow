import type { Instant } from "./ward-clock";
import type { Movement, ReferredByKind, Referral, ReferralAddressing } from "./ward-model";

/**
 * NEW RECORDS DEMO (items 111, 116 and 119, Josh's 14 Dec 2026 review): synthetic marks, so each new
 * record shows in the standard demo without clicking. Every figure here is invented. A record missing
 * from the seed, or no longer in the shape a mark needs, is left alone, so a changed fixture never
 * breaks the seed.
 *
 * - Item 111: RF-011 (a ward bed and an ED review) names Fremantle Adult Open as the ward asked,
 *   opened at 10:11 am. RF-005 is asked of two older adult wards; FSH Older Adult opened it. RF-001
 *   is left alone: the stored-state fence sweeps the first referral's exact shape.
 * - Item 116: five people still in an emergency department carry a "Referred by".
 * - Item 119: WF-003's accepting ward said "Bed from about 2 pm" at 10:40 am.
 */
const OPENED_SINGLE: { referralId: string; unitId: string; openedBefore: number } = {
  referralId: "RF-011",
  unitId: "fre-adult-open",
  openedBefore: 31,
};
const OPENED_PAIR: { referralId: string; opened: string; notOpened: string; openedBefore: number } = {
  referralId: "RF-005",
  opened: "fsh-older-adult",
  notOpened: "fre-older-adult",
  openedBefore: 12,
};
const REFERRED_BY: Record<string, ReferredByKind> = {
  "WF-003": "gp",
  "WF-022": "police",
  "WF-312": "court",
  "WF-009": "police",
  "WF-017": "prison",
};
const EXPECTED_BED = { movementId: "WF-003", atClock: 14 * 60, saidBefore: 2 };

function namedAsk(
  arm: ReferralAddressing,
  unitId: string,
  referredAt: Instant,
  openedAt?: Instant,
): ReferralAddressing {
  if (arm.destination.kind !== "psychiatric_ward") return arm;
  return {
    ...arm,
    destination: { ...arm.destination, unitId },
    referredAt,
    ...(openedAt !== undefined ? { openedAt } : {}),
  };
}

/** The second ward has made no commitment of its own; the first ward's stay with the first. */
function withoutCommitments(arm: ReferralAddressing): ReferralAddressing {
  const copy = { ...arm };
  delete copy.commitments;
  return copy;
}

/** The one open "any ward" ask a referral holds, or `undefined` when it is not in that shape. */
function soleAnyWardArm(referral: Referral): ReferralAddressing | undefined {
  const wardArms = referral.destinations.filter((arm) => arm.destination.kind === "psychiatric_ward");
  if (wardArms.length !== 1) return undefined;
  const arm = wardArms[0]!;
  return arm.destination.kind === "psychiatric_ward" &&
    arm.destination.unitId === undefined &&
    arm.state === "queued" &&
    arm.openedAt === undefined
    ? arm
    : undefined;
}

/** The referral's destinations with its one ward ask replaced. */
function withWardArms(referral: Referral, arm: ReferralAddressing, replacement: ReferralAddressing[]) {
  return referral.destinations.flatMap((line) => (line === arm ? replacement : [line]));
}

export function applyNewRecordsDemoOverlay<T extends { movements: Movement[]; referrals: Referral[] }>(
  state: T,
  now: Instant,
): T {
  const referrals = state.referrals.map((referral): Referral => {
    const arm = soleAnyWardArm(referral);
    if (!arm) return referral;
    const askedAt = Math.min(referral.raisedAt + 2, now);
    if (referral.id === OPENED_SINGLE.referralId) {
      return {
        ...referral,
        destinations: withWardArms(referral, arm, [
          namedAsk(arm, OPENED_SINGLE.unitId, askedAt, Math.max(askedAt, now - OPENED_SINGLE.openedBefore)),
        ]),
      };
    }
    if (referral.id === OPENED_PAIR.referralId) {
      return {
        ...referral,
        destinations: withWardArms(referral, arm, [
          namedAsk(arm, OPENED_PAIR.opened, askedAt, Math.max(askedAt, now - OPENED_PAIR.openedBefore)),
          withoutCommitments(namedAsk(arm, OPENED_PAIR.notOpened, askedAt)),
        ]),
      };
    }
    return referral;
  });
  const movements = state.movements.map((movement): Movement => {
    if (movement.closure) return movement;
    let next = movement;
    const referredBy = REFERRED_BY[movement.id];
    if (referredBy && movement.referredBy === undefined && movement.originEdId !== undefined)
      next = { ...next, referredBy };
    if (
      movement.id === EXPECTED_BED.movementId &&
      movement.stage === "accepted_awaiting_bed" &&
      movement.acceptedUnitId !== undefined &&
      movement.expectedBedTime === undefined &&
      EXPECTED_BED.atClock > now
    ) {
      next = {
        ...next,
        expectedBedTime: {
          at: EXPECTED_BED.atClock,
          saidAt: Math.max(movement.acceptedAt ?? now - EXPECTED_BED.saidBefore, now - EXPECTED_BED.saidBefore),
          unitId: movement.acceptedUnitId,
          ...(movement.acceptedAt !== undefined ? { acceptedAt: movement.acceptedAt } : {}),
          by: "Ward manager",
        },
      };
    }
    return next;
  });
  return { ...state, referrals, movements };
}
