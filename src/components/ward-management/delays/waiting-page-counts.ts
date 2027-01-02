import type { Admission } from "@/components/ward-management/ward-admissions";
import type { Instant } from "@/components/ward-management/ward-clock";
import type { Movement, Referral, Unit } from "@/components/ward-management/ward-model";
import type { Patient } from "@/components/ward-management/ward-patients";
import { resolveSubjectPatient } from "@/components/ward-management/ward-patient-resolver";
import type { WardAccess } from "@/components/ward-management/ward-role-access";
import { sameNameIds } from "@/components/ward-management/ward-same-name";
import { stillListedRows } from "@/components/ward-management/ward-still-listed";
import { askedByDeskWards, referralDeskCount } from "@/components/ward-management/referrals/home-ward-offers";
import type { BoardRow } from "./delays-board-model";
import { queuedReferralCount } from "./waiting-views";

/* The Waiting page's two list-wide readings, moved unchanged from `delays-board.tsx`. */

/** DA-055: one same-name rule over everybody the page names, the "stays" card included. */
export function waitingSameNames(
  rows: readonly BoardRow[],
  lookup: { patients: Patient[]; referrals: Referral[]; movements: Movement[]; admissions: Admission[] },
  now: Instant,
): ReadonlySet<string> {
  const umrnOf = (subject: Movement | Referral) => resolveSubjectPatient(subject, lookup).umrn;
  return sameNameIds([
    ...rows.map(({ movement }) => ({ id: movement.id, ...resolveSubjectPatient(movement, lookup) })),
    ...stillListedRows(lookup.referrals, lookup.movements, lookup.admissions, now, umrnOf).map((row) => ({
      id: row.id,
      ...resolveSubjectPatient(row.kind === "declined" ? row.referral : row.movement, lookup),
    })),
  ]);
}

/** REG-77: a ward or site desk also counts the beds offered to its wards, by the menu's own rule. */
export function waitingReferralCount(
  access: WardAccess,
  wardDesk: boolean,
  referrals: Referral[],
  movements: Movement[],
  service: Parameters<typeof queuedReferralCount>[1],
  units: Unit[],
): number {
  const ownPlace = wardDesk || access.role === "bed_manager";
  // PJ-21: on a ward desk, a request the ward sent is not its own to decide, as Referrals counts it.
  const deskScope = access.scope;
  const toDecide =
    deskScope.kind === "ward"
      ? referrals.filter((referral) => !askedByDeskWards(referral, deskScope.unitIds))
      : referrals;
  const queued = queuedReferralCount(toDecide, service, units, ownPlace);
  if (!ownPlace) return queued;
  const deskUnitIds = access.scope.kind === "ward" ? access.scope.unitIds : undefined;
  return referralDeskCount(wardDesk ? { kind: "ward", deskUnitIds } : { kind: "site" }, queued, movements, referrals);
}

/** Whose answer the counted referrals wait for. */
export function waitingAnswerWords(role: WardAccess["role"], wardDesk: boolean): string {
  return role === "bed_manager"
    ? "waiting for your wards to answer"
    : `awaiting ${wardDesk ? "your ward's" : "a"} decision`;
}
