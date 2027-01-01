/**
 * The accepted-referral queries the shell reads (the bell, the phone Menu and the Alerts figures).
 * Q260 review (#1296): split out of `accepted-ward-referral.ts`, which re-exports them, so the
 * shell bundle carries these two queries and not the pull sheet's legal-form wording beside them.
 */
import { byRecordOrder } from "@/components/ward-management/ward-record-order";
import type { HealthService, Movement, Referral, ReferralSource, Unit } from "./ward-model";
import { acceptedAddressing } from "./ward-referrals";
import { movementBedReservation, pendingNumberedReservations } from "./ward-movement-bed-hold";
import { boundedBedAvailability, pulledBedAvailability } from "./ward-ready-beds";
import { allEmergencyDepartments, siteByCode } from "./ward-sites";
import type { WardChromeRole } from "./ward-chrome-role";
import type { WardAccess } from "./ward-role-access";

/**
 * A9-13: the sources whose referral is made from inside an emergency department, so an accepted
 * journey starts at the department the referral is recorded at: an ED referral, and a person the
 * ambulance brought in. A community referral starts at its referring service (D-76). Other
 * sources (GP, crisis service, another hospital) do not say the person is in an ED, so they keep
 * the ward board's pull until a ruling says where their journey starts.
 */
export function startsAcceptedJourneyAtEd(source: ReferralSource): boolean {
  return source === "ed_medical" || source === "ambulance";
}

/**
 * A9-13: an accepted referral the coordinator can start a journey from in one step, so a bed
 * pulled for it is the one kind of pull every screen reads (a movement), never a referral hold
 * only the ward's board sees. Mirrors RAISE_REFERRAL's direct continuation.
 */
export function startsAcceptedJourney(referral: Pick<Referral, "source" | "originSiteCode">): boolean {
  if (referral.source === "community" || referral.source === "ed_medical") return true;
  return (
    startsAcceptedJourneyAtEd(referral.source) &&
    allEmergencyDepartments().some((department) => department.siteCode === referral.originSiteCode)
  );
}

/**
 * S-9 (audit 13 Oct 2026): accepting a referral into a ward pulls no bed and creates no movement
 * (`ACCEPT_REFERRAL`, by design), so the referral and the patient record both read as a dead end.
 * This names the ward that accepted, so both can show the next step: hold the bed on that ward.
 * Callers build the link to that ward themselves.
 */
export function acceptedWardOf(
  referral: Referral,
  units: readonly Pick<Unit, "id" | "name">[],
): { unitId: string; unitName: string } | undefined {
  const accepted = acceptedAddressing(referral);
  if (!accepted) return undefined;
  const unitId =
    accepted.acceptedUnitId ??
    (accepted.destination.kind === "psychiatric_ward" ? accepted.destination.unitId : undefined);
  if (unitId === undefined) return undefined;
  const unitName = units.find((unit) => unit.id === unitId)?.name ?? "the accepting ward";
  return { unitId, unitName };
}

/**
 * An accepted ward referral the coordinator can pull a bed for, with the ward that accepted it.
 * `movementId` is set when its journey is already open without a bed because a pull was undone
 * (review P4-1): Pull the bed then pulls on that journey instead of starting a new one.
 */
export type AcceptedAwaitingPull = {
  referral: Referral;
  unitId: string;
  unitName: string;
  movementId?: string;
  /**
   * Whether the coordinator can start a journey from this referral in one step (A9-13, D-76). When
   * false (a GP or crisis referral, say) the row is listed and links to the accepting ward's bed
   * board, where the bed is pulled; the pull sheet never opens for it.
   */
  startsJourney: boolean;
  /**
   * D-809: the accepting ward has no bed ready and none is kept for this person, so there is no
   * "Pull the bed" job yet. They stay listed and counted, as `ACCEPTED_NO_BED_TITLE`.
   */
  noBedReady?: true;
};

/** The two names of an accepted person: a bed to pull, or (D-809) none ready on that ward yet. */
export const ACCEPTED_PULL_TITLE = "Accepted, bed not pulled";
export const ACCEPTED_NO_BED_TITLE = "Accepted, waiting for a bed";
export const NO_BED_READY_YET = "No bed ready yet";

/** The bed records the pull's own check reads, when the caller holds them. */
export type BedRecords = Parameters<typeof pendingNumberedReservations>[1];

/**
 * D-809: whether this ward is known to have no bed ready for this person. It is the figure the pull
 * itself is refused on (`PULL_PATIENT`): closed wards and beds, live pulls and beds named for other
 * people all come off it. A ward whose figures are not in this view is never said to have none.
 */
export function wardHasNoBedReady(
  units: readonly (Pick<Unit, "id"> | Unit)[],
  unitId: string | undefined,
  records?: BedRecords,
  person: { movementId?: string; referralId?: string } = {},
): boolean {
  const unit = units.find((candidate) => candidate.id === unitId);
  if (!unit || !("allocatable" in unit)) return false;
  if (!records) return boundedBedAvailability(unit).available <= 0;
  const livePulled = records.admissions.filter(
    (admission) => admission.unitId === unit.id && admission.state === "pulled" && admission.movementId !== null,
  ).length;
  const named = pendingNumberedReservations(unit, records, person.movementId, person.referralId).total;
  return pulledBedAvailability(unit, livePulled).ready - named <= 0;
}

/** D-809: the same for an open movement. A bed still pulled or named for this person is theirs to use. */
export function movementHasNoBedReady(movement: Movement, units: readonly Unit[], records: BedRecords): boolean {
  if (movement.acceptedUnitId === undefined || movement.admissionId !== undefined) return false;
  if (movementBedReservation(movement, records.referrals, movement.acceptedUnitId).bedNumber !== undefined)
    return false;
  return wardHasNoBedReady(units, movement.acceptedUnitId, records, {
    movementId: movement.id,
    referralId: movement.referralId,
  });
}

type PullJourney = Pick<Movement, "id" | "referralId" | "closure" | "stage" | "unwinds">;

/**
 * Review P4-1: a journey whose bed pull was undone. Undo releases the pull and leaves the journey
 * open at "accepted, awaiting a bed", so the person still needs a bed and stays on the list.
 */
function releasedPullJourney(movement: PullJourney): boolean {
  return (
    !movement.closure && movement.stage === "accepted_awaiting_bed" && movement.unwinds.at(-1)?.kind === "pull_released"
  );
}

/**
 * WS-02 (workflow speed audit, 26 Oct 2026): every referral a ward has accepted that still has no
 * bed pulled, oldest decision first, whatever its source (mechanism review 1 Dec 2026, Q1). One a
 * journey can start from directly (an ED referral, a community referral (D-76), or one recorded at an
 * emergency department (A9-13)) has `startsJourney` true; any other is listed with it false and links
 * to the accepting ward's bed board. Accepted on a ward arm that its referrer has not
 * withdrawn, with no bed held on that arm and no live journey raised from it. A journey that closed
 * "did not proceed" does not count, as `RAISE_REFERRAL` allows a new one then. Nor does a journey
 * whose pull was undone and that waits for a bed again (review P4-1): the item then names it.
 */
export function acceptedReferralsAwaitingPull(
  referrals: readonly Referral[],
  units: readonly (Pick<Unit, "id" | "name"> | Unit)[],
  movements: readonly PullJourney[],
  /** Passed by the screens that offer the pull, so their job list matches the pull's own bed check. */
  records?: BedRecords,
): AcceptedAwaitingPull[] {
  return referrals
    .flatMap((referral) => {
      const accepted = acceptedAddressing(referral);
      if (!accepted || accepted.destination.kind !== "psychiatric_ward" || accepted.withdrawnAt !== undefined)
        return [];
      // P-611: a bed named for someone whose journey can start still has no movement, so they stay
      // listed until it is pulled, or no ED or coordinator list shows them.
      // PJ-02: nor does a ward's transfer, which has no journey until its bed is pulled.
      const wardTransfer =
        referral.source === "psychiatric_ward" && referral.originUnitId !== undefined && !!referral.patientId;
      if (accepted.heldBedNumber !== undefined && !startsAcceptedJourney(referral) && !wardTransfer) return [];
      const live = movements.filter(
        (movement) => movement.referralId === referral.id && movement.closure?.outcome !== "did_not_proceed",
      );
      const released = live.length === 1 && releasedPullJourney(live[0]!) ? live[0] : undefined;
      if (live.length > 0 && !released) return [];
      const ward = acceptedWardOf(referral, units);
      return ward
        ? [
            {
              referral,
              ...ward,
              startsJourney: startsAcceptedJourney(referral),
              ...(released ? { movementId: released.id } : {}),
              noBedReady:
                accepted.heldBedNumber === undefined &&
                wardHasNoBedReady(units, ward.unitId, records, { movementId: released?.id, referralId: referral.id }),
              decidedAt: accepted.decidedAt ?? referral.raisedAt,
            },
          ]
        : [];
    })
    .sort((a, b) => a.decidedAt - b.decidedAt || byRecordOrder(a.referral, b.referral))
    .map(({ referral, unitId, unitName, movementId, startsJourney, noBedReady }) => ({
      referral,
      unitId,
      unitName,
      startsJourney,
      ...(noBedReady ? { noBedReady: true as const } : {}),
      ...(movementId === undefined ? {} : { movementId }),
    }));
}

/**
 * FLOW-1 (owner ruling, 7 Dec 2026): a person a ward has accepted whose bed is not yet pulled is
 * listed on Home, so the counts that sit beside Home's list count them too, or every figure jumps by
 * one the moment the bed is pulled. Accepting makes no movement (by design), so these are added to
 * the movement counts here, from the one query Home's list reads. An item with a `movementId` is a
 * released pull journey: already an open movement, so it is left out (no double count).
 */
export function acceptedNotPulled(items: readonly AcceptedAwaitingPull[]): AcceptedAwaitingPull[] {
  return items.filter((item) => item.movementId === undefined);
}

/** The ones of those whose person is in an emergency department: the Waiting in ED population. */
export function acceptedNotPulledInEd(items: readonly AcceptedAwaitingPull[]): AcceptedAwaitingPull[] {
  return acceptedNotPulled(items).filter(
    (item) =>
      startsAcceptedJourneyAtEd(item.referral.source) &&
      allEmergencyDepartments().some((department) => department.siteCode === item.referral.originSiteCode),
  );
}

/** Those in `edItems` in one department (by site code), or in one health service. */
export function acceptedInEdAt(edItems: readonly AcceptedAwaitingPull[], siteCode: string): number {
  return edItems.filter((item) => item.referral.originSiteCode === siteCode).length;
}

export function acceptedInEdOfService(edItems: readonly AcceptedAwaitingPull[], service: HealthService): number {
  return edItems.filter((item) => {
    const code = item.referral.originSiteCode;
    return code !== undefined && siteByCode(code)?.service === service;
  }).length;
}

/**
 * How many of those wait in an ED, all of them when `inScope` is null, else those whose referral
 * belongs to the chosen service (`referralBelongsToService`, passed in by the caller to keep this
 * shell module free of the service-scope module): Waiting's own count, with the same membership
 * Waiting and Home use (origin site or accepting ward).
 */
export function acceptedWaitingInEd(
  referrals: readonly Referral[],
  units: readonly Pick<Unit, "id" | "name">[],
  movements: readonly PullJourney[],
  inScope: ((referral: Referral) => boolean) | null,
): number {
  const inEd = acceptedNotPulledInEd(acceptedReferralsAwaitingPull(referrals, units, movements));
  return inScope === null ? inEd.length : inEd.filter((item) => inScope(item.referral)).length;
}

/** The short line a list shows when its count includes them but its rows (movements) do not. */
export function acceptedNotPulledNote(count: number): string {
  return `${acceptedNotPulledLead(count).slice(0, -1)}; pull the bed from Home.`;
}

/** The first half of that line: the quiet line beside a count, away from Home (clinical sitting 26 Dec 2026, Q14). */
export function acceptedNotPulledLead(count: number): string {
  return `Includes ${count} accepted, bed not pulled.`;
}

/** Read out when a desk other than the accepting ward or the coordinator opens Pull the bed. */
export const PULL_DESK_REFUSAL = "Only the ward that accepted or the bed coordinator can pull this bed";

/**
 * Who pulls an accepted referral's bed, and as which desk (D-191 build answers, settling D-188):
 * the ward-desk clinician of the ward that accepted, or the ward coordinator. There are no personal
 * sign-ins, so the pull is recorded under the desk's role (`Movement.stageChanges[].by`). A ward
 * desk always names its own ward, as `referral-match.tsx` does; the engine refuses any other
 * (`RAISE_REFERRAL` and `PULL_PATIENT` with `actingUnitId`).
 */
export function acceptedPullDesk(
  deskRole: WardChromeRole,
  access: WardAccess,
  unitId: string,
): { role: "coordinator" } | { role: "ward"; actingUnitId: string } | { refusal: string } {
  if (deskRole === "coordinator") return { role: "coordinator" };
  if (deskRole !== "ward") return { refusal: PULL_DESK_REFUSAL };
  // A demonstration ward desk with no ward scope acts as the ward that accepted.
  if (access.scope.kind === "ward" && !access.scope.unitIds.includes(unitId)) return { refusal: PULL_DESK_REFUSAL };
  return { role: "ward", actingUnitId: unitId };
}
