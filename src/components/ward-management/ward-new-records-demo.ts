import type { Instant } from "./ward-clock";
import type { Movement, ReferredByKind, Referral } from "./ward-model";
import type { Patient } from "./ward-patients";
import { completeSyntheticReferralIntake } from "./ward-referral-intake-seed";

/**
 * NEW RECORDS DEMO (items 111, 116 and 119, Josh's 14 Dec 2026 review): synthetic marks, so each new
 * record shows in the standard demo without clicking. Every figure here is invented. A record missing
 * from the seed, or no longer in the shape a mark needs, is left alone, so a changed fixture never
 * breaks the seed.
 *
 * - Item 111: one NEW synthetic referral (RF-OPEN-01, a new synthetic person) that names Fremantle
 *   Adult Open as the ward asked, opened at 10:11 am. No existing referral is touched, so nobody's
 *   "Wards that fit" count or any other ward's queue changes (review fix, 18 Dec 2026).
 * - Item 116: five people still in an emergency department carry a "Referred by".
 * - Item 119: WF-003's accepting ward said "Bed from about 2 pm" at 10:40 am.
 */
const OPENED_PERSON: Patient = {
  id: "PT-OPEN-01",
  umrn: "UM190111",
  givenName: "Maren",
  familyName: "Pellingrove",
  dateOfBirth: "1979-05-14",
  sex: "Female",
  gender: "Female",
  suburb: "Spearwood",
};
const OPENED_REFERRAL = { id: "RF-OPEN-01", unitId: "fre-adult-open", raisedBefore: 45, openedBefore: 31 };

/** A new named ask to one ward, already opened by that ward. Synthetic. */
function openedReferral(now: Instant): Referral {
  const raisedAt = now - OPENED_REFERRAL.raisedBefore;
  return completeSyntheticReferralIntake({
    id: OPENED_REFERRAL.id,
    patientId: OPENED_PERSON.id,
    ageBand: "Adult",
    destinations: [
      {
        destination: {
          kind: "psychiatric_ward",
          unitId: OPENED_REFERRAL.unitId,
          sex: "Female",
          gender: "Female",
          secureBedNeeded: false,
          involuntaryBedNeeded: false,
          highAcuityNursingNeeded: false,
        },
        state: "queued",
        referredAt: raisedAt + 2,
        openedAt: now - OPENED_REFERRAL.openedBefore,
      },
    ],
    homeRegion: "Perth Metropolitan",
    suburb: { kind: "named", name: "Spearwood" },
    source: "gp",
    raisedAt,
    urgency: 3,
    originSiteCode: "FSH",
    transportNeeded: false,
    history:
      "Synthetic. GP asks for an adult open bed after a week of low mood and poor sleep. Lives with a partner who is worried. Known to the local community team.",
  });
}

const REFERRED_BY: Record<string, ReferredByKind> = {
  "WF-003": "gp",
  "WF-022": "police",
  // REG-142 (sitting, 26 Dec 2026): on a Form 1A, so a GP referred, not a court.
  "WF-312": "gp",
  "WF-009": "police",
  "WF-017": "prison",
};
const EXPECTED_BED = { movementId: "WF-003", atClock: 14 * 60, saidBefore: 2 };

export function applyNewRecordsDemoOverlay<
  T extends { movements: Movement[]; referrals: Referral[]; patients?: Patient[] },
>(state: T, now: Instant): T {
  // Item 111: added only when neither the referral nor the person is already there.
  const addOpened =
    !state.referrals.some((referral) => referral.id === OPENED_REFERRAL.id) &&
    !(state.patients ?? []).some((patient) => patient.id === OPENED_PERSON.id);
  const referrals = addOpened ? [...state.referrals, openedReferral(now)] : state.referrals;
  const patients = addOpened && state.patients ? [...state.patients, { ...OPENED_PERSON }] : state.patients;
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
  return { ...state, referrals, movements, ...(patients ? { patients } : {}) };
}
