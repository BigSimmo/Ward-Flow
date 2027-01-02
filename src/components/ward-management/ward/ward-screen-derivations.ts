// The ward screen's pure derivations: the alerts its Home tab lists and the bed roster its board
// draws. Split out of `ward-screen.tsx` (18 October 2026) to keep that file under the line cap.

import { restrictivePracticeInUse } from "../seclusion-in-use";
import { RECORDED_END_TIME_PASSED } from "@/components/ward-management/ward-legal-end-time";
import { CLINICAL_VALUES, formatClinicalFigure } from "@/components/ward-management/ward-clinical-values";
import { bedIsOccupied, type PlannedAdmission } from "@/components/ward-management/ward-admissions";
import {
  currentLegalDueAt,
  currentLegalStanding,
  FORM_RECORDED_ENDED,
  formProgressionPhrase,
  legalFormEnd,
  legalFormNowWords,
  NEXT_FORM_TO_RECORD,
} from "@/components/ward-management/ward-legal-form-progression";
import { typedTimeLine, typedTimePhrase } from "@/components/ward-management/ward-legal-time-as-typed";
import { criteriaLedTileChip, dischargeCriteriaStatus } from "@/components/ward-management/ward-discharge-criteria";
import {
  daysInBed as admissionStayDays,
  isPastExpectedDischarge,
  stayBand,
  stayDayNumber,
} from "@/components/ward-management/ward-admissions";
import { startsAcceptedJourney } from "@/components/ward-management/ward-accepted-awaiting-pull";
import { bedHold as bedHoldOf } from "@/components/ward-management/ward-bed-hold";
import { BED_STATE_LABELS } from "@/components/ward-management/ward-bed-states";
import { calendarDateOf, dayOf, formatInstantWithDay, splitDuration } from "@/components/ward-management/ward-clock";
import { deliveredAwaitingWard, divertedAwaitingRelease } from "@/components/ward-management/ward-stage-copy";
import { tentativeDiagnosisPhrase } from "@/components/ward-management/ward-diagnosis";
import { admissionCriteriaEligibility, admissionLegalStatus } from "@/components/ward-management/ward-flow-reducer";
import {
  LEAVE_BED_OPEN_WARNING_MINUTES,
  OPERATIONAL_DEFAULT_LABEL,
} from "@/components/ward-management/ward-operational-defaults";
import { patientAgeYears } from "@/components/ward-management/ward-patients";
import { WARD_LOCKED_BED_SPLITS } from "@/components/ward-management/ward-sites";
import { layoutBedNumbers, wardStaySeats } from "./ward-bed-layout";
import { activeClosedBeds } from "@/components/ward-management/ward-ready-beds";
import { lockedBedsFree } from "@/components/ward-management/ward-bed-designation";
import { bedReviewLine } from "../ward-bed-closure-review";
import { arrivalIsLate } from "./ward-screen-helpers";
import type { Admission } from "@/components/ward-management/ward-admissions";
import type {
  AdmittedLegalUpcoming,
  CommunityOrderEndStanding,
} from "@/components/ward-management/ward-legal-admitted";
import type { BedRelease, LeaveBed, Movement, Unit } from "@/components/ward-management/ward-model";
import type { BedStateCounts } from "@/components/ward-management/ward-bed-states";
import type { PatientResolutionSubject, ResolvedPatientInfo } from "@/components/ward-management/ward-patient-resolver";
import { NAME_NOT_RECORDED } from "@/components/ward-management/ward-patient-resolver";
import type { Patient } from "@/components/ward-management/ward-patients";
import type { WardReferralInboxEntry } from "@/components/ward-management/referrals/referral-inbox";
import type { DueSoonThresholds } from "@/components/ward-management/ward-clock";
import { isConstantObservation, observationIsRecorded } from "@/components/ward-management/ward-observation";
import {
  awayStayCountsAsOnOrder,
  legalChangedSincePull,
  legalStatusesDiffer,
  legalStatusesDifferBothRecorded,
  legalStatusesDifferWords,
  stayAbsenceVoluntary,
  stayMovement,
} from "@/components/ward-management/ward-stay-legal";
import {
  leaveReturnPassed,
  leaveStateWords,
  leaveTimeLabel,
  leaveTimeWords,
  neverOnLeave,
} from "@/components/ward-management/ward-model-leave";
import { dischargeDateSlipDays } from "@/components/ward-management/ward-discharge-date-trail";

/** The bed roster the Bed board and bed list draw, derived from this ward's records. */
type WardBedRosterInputs = {
  unit: Unit;
  unitLeaveBeds: LeaveBed[];
  admissions: Admission[];
  bedReleases: BedRelease[];
  states: BedStateCounts;
  accepted: Movement[];
  movements: Movement[];
  resolvePatientIdentity: (subject: PatientResolutionSubject) => ResolvedPatientInfo;
  now: number;
  /** The Settings warnings, for a pulled bed's running-out mark (audit L3, D-210 (Josh, 14 Nov 2026)). */
  thresholds?: DueSoonThresholds;
  criteriaLedOn: boolean;
  patients: Patient[];
  /** The arrived booking still names an older converted stay's legal status (review: CodeRabbit). */
  plannedAdmissions?: PlannedAdmission[];
  dayZero: Date;
  wardReferralInbox: (unitId: string) => WardReferralInboxEntry[];
};

/** The open movement whose pull created this admission's bed: either side may carry the link. */
function pulledBy(movement: Movement, admission: Admission): boolean {
  return movement.id === admission.movementId || movement.admissionId === admission.id;
}

export function wardBedRoster({
  unit,
  unitLeaveBeds,
  admissions,
  bedReleases,
  states,
  accepted,
  movements,
  resolvePatientIdentity,
  now,
  thresholds,
  criteriaLedOn,
  patients,
  plannedAdmissions,
  dayZero,
  wardReferralInbox,
}: WardBedRosterInputs) {
  // Derive bed roster & telemetry for Bed Board matrix
  // D-21 items 4A & 6A: HDU left off; show real recorded bed designations from WARD_LOCKED_BED_SPLITS.
  const lockedBeds = unit.lockedBeds ?? WARD_LOCKED_BED_SPLITS[unit.id] ?? 0;
  const openBedsCount = Math.max(0, unit.beds - lockedBeds);
  const isMixed = lockedBeds > 0 && openBedsCount > 0;

  // Josh, 26 Sept 2026 ("go ahead with all your recommendations"): a bed reads "On leave" only for
  // the admission this ward's OWN leave records actually name — never whichever occupied
  // admission happened to sit first by position. `leaveAdmissionIds` is that ward-scoped set
  // (`unitLeaveBeds` is already filtered to `unit.id` above), and `otherOccupants` is every
  // occupied admission EXCEPT those — so nobody with a leave record is ever also handed an
  // ordinary "occupied" bed slot elsewhere on the same board. The leave slots below are built
  // straight from `unitLeaveBeds` itself, one bed per record, so the number of "On leave" beds can
  // never drift from the number of leave records — there is no separate count to keep in step.
  const leaveAdmissionIds = new Set(unitLeaveBeds.map((leaveBed) => leaveBed.admissionId));
  const unitOccupantAdmissions = admissions?.filter((a) => a.unitId === unit.id && a.state === "occupied") ?? [];
  const otherOccupants = unitOccupantAdmissions.filter((a) => !leaveAdmissionIds.has(a.id));
  const unitPulledAdmissions = admissions?.filter((a) => a.unitId === unit.id && a.state === "pulled") ?? [];
  let otherOccupantCursor = 0;
  // Audit 1, CS-01 (20 Oct 2026): each pulled bed belongs to a pulled admission, named by the open
  // movement that admission belongs to. Never by place in `accepted`: that list also holds referrals
  // accepted with no bed pulled, and one sitting first used to take a held bed's name and timer.
  // Pulled beds keep the order of their movements in `accepted`; seeded ones with none come last.
  const acceptedRank = (admission: Admission) => {
    const rank = accepted.findIndex((movement) => pulledBy(movement, admission));
    return rank < 0 ? accepted.length : rank;
  };
  const pulledSlots = [...unitPulledAdmissions]
    .sort((left, right) => acceptedRank(left) - acceptedRank(right))
    .map((admission) => ({ admission, movement: accepted.find((movement) => pulledBy(movement, admission)) }));
  // A4-24: a vacated bed reads "Being made ready" until someone taps Ready. Each marker belongs to
  // one discharged release, oldest first; the tile it sits on is chosen once bed numbers are known
  // (below), so Ready on a bed clears that bed's own release.
  // D-179 item 8: as many markers as `bedStates` takes off Ready, so the tiles match the figure.
  const preparingReleases = bedReleases
    .filter((r) => r.unitId === unit.id && r.state === "discharged" && r.preparing)
    .sort((left, right) => left.confirmedAt - right.confirmedAt)
    .slice(0, states.beingMadeReady);

  // D-179 item 8: Ready leaves out a bed still being made ready, but that bed is still an empty tile
  // here, marked "Being made ready" below. So the empty tiles are Ready plus being made ready.
  const freeSlots = states.ready + states.beingMadeReady;
  const rawBeds = Array.from({ length: unit.beds }, (_, i) => {
    const bedNumber = i + 1;
    // H10: the Locked/Open tag and pod are set below, once the tile's bed number is known.
    const isHdu = false;

    // v10 "counts agree": the tiles follow the ruled four bed states (`bedStates`), the same
    // partition the hero, the key and the bed figures count. Ready first, then each leave record,
    // then the pulled beds, the occupied beds, and the closed beds last.
    const leaveSlotIndex = i - freeSlots;
    const isLeaveSlot = leaveSlotIndex >= 0 && leaveSlotIndex < unitLeaveBeds.length;
    const pulledSlotIndex = i - freeSlots - unitLeaveBeds.length;
    const isIncomingSlot = !isLeaveSlot && pulledSlotIndex >= 0 && pulledSlotIndex < states.pulled;
    const isClosedSlot = i >= unit.beds - states.closed && !isLeaveSlot && !isIncomingSlot && i >= freeSlots;

    let status: "ready" | "occupied" | "leave" | "incoming" | "closed" = "occupied";
    let statusText = "Inpatient";
    if (i < freeSlots) {
      status = "ready";
      statusText = "Ready";
    } else if (isLeaveSlot) {
      status = "leave";
      // D-38: a bed held for an absence without leave is never shown as approved leave.
      // MR-05 (D-493 item 1): nor is a person past the typed return or check-by time.
      statusText = leaveStateWords(unitLeaveBeds[leaveSlotIndex], now);
    } else if (isIncomingSlot) {
      status = "incoming";
      statusText = "Pulled";
    } else if (isClosedSlot) {
      status = "closed";
      statusText = "Closed";
    }

    const pulledSlot = isIncomingSlot ? pulledSlots[pulledSlotIndex] : undefined;
    const incomingMovement = pulledSlot?.movement;
    // A pulled bed with no live movement is a seeded pull: name the pulled admission itself.
    const pulledAdmission = pulledSlot && incomingMovement === undefined ? pulledSlot.admission : undefined;
    // The person shown "On leave" is whoever THIS leave record names, found by its own
    // `admissionId` — never by position. (Should the named admission ever not be among this
    // ward's occupied admissions, the slot is correctly left empty rather than borrowing someone
    // else's identity.)
    const leaveAdmission = isLeaveSlot
      ? unitOccupantAdmissions.find((a) => a.id === unitLeaveBeds[leaveSlotIndex].admissionId)
      : undefined;
    // An incoming referral has not been admitted to this ward yet, so it has no admission of its
    // own here — never one borrowed from whichever occupied admission next came up by position.
    // That borrowing used to hand an inbound person somebody else's length-of-stay and
    // specialling flag; each bed now shows only the facts that belong to the person shown in it.
    const admission: (typeof unitOccupantAdmissions)[number] | undefined =
      status === "leave"
        ? leaveAdmission
        : status === "occupied"
          ? otherOccupants[otherOccupantCursor++]
          : status === "incoming"
            ? pulledAdmission
            : undefined;
    const linkedMovement =
      incomingMovement ??
      (admission
        ? (stayMovement(admission, { movements }) ??
          movements.find((m) => admission.referralId !== null && m.referralId === admission.referralId))
        : undefined);
    const recordedSubject = linkedMovement ?? admission;
    const patientInfo =
      status === "ready" || status === "closed" || recordedSubject === undefined
        ? undefined
        : resolvePatientIdentity(recordedSubject);
    const patientAlias = status === "ready" || status === "closed" ? undefined : patientInfo?.formalName;
    const stayDays = admission && status !== "incoming" ? admissionStayDays(admission, now) : null;
    const daysInBed = stayDays === null ? undefined : `${stayDays}d`;
    const isSpecialling = admission ? isConstantObservation(admission.observation) : false;

    // D-64, behind the criteria led discharge flag: the Legal tile reads the same records as the
    // criteria card, so the two agree. With the flag off the tile is unchanged.
    const recordLegalStatus =
      criteriaLedOn && admission
        ? admissionLegalStatus({ movements, patients, plannedAdmissions }, admission)
        : undefined;
    const patientLegalStatus = recordLegalStatus ?? linkedMovement?.legalStatus;
    const criteriaLedChip =
      criteriaLedOn && admission?.state === "occupied"
        ? criteriaLedTileChip(
            dischargeCriteriaStatus(
              admission.dischargeCriteria,
              admissionCriteriaEligibility({ movements, patients, plannedAdmissions }, admission),
              now,
            ),
          )
        : null;
    // The movement's form only describes the status when that status came from the movement.
    const patientLegalForm =
      recordLegalStatus === undefined || recordLegalStatus === linkedMovement?.legalStatus
        ? linkedMovement?.legalForm
        : undefined;
    // WT-03 (walk-through, 26 Oct 2026): a form the examination or arrival moved on from is not the
    // stay's authority, so the card names the form still to record, as the person page does.
    // A form recorded as ended is read before the neutral 5A/5B arrival wording (legalFormEnd).
    const legalEnd = legalFormEnd(linkedMovement);
    const stayForm = linkedMovement?.legalForm;
    const stayFormWords =
      legalEnd?.kind === "progressed"
        ? `${NEXT_FORM_TO_RECORD} (${formProgressionPhrase(legalEnd.progression)})`
        : stayForm && `Form ${stayForm.code}${legalEnd ? ` ${FORM_RECORDED_ENDED.toLowerCase()}` : ""}`;
    const legalStatusLabel = !patientLegalForm
      ? patientLegalStatus
      : legalEnd || !patientLegalStatus
        ? stayFormWords
        : `${stayFormWords} ${patientLegalStatus}`;
    // D-210 ruling 5: the patient page's mark. The Legal tile keeps the status the criteria card reads
    // (D-64), so when the stay holds another one both are named, with the stay's own form.
    const legalDiffers =
      linkedMovement && legalStatusesDiffer(linkedMovement, patientInfo?.patient)
        ? {
            words: legalStatusesDifferWords(
              patientInfo?.patient?.legalStatus,
              [linkedMovement.legalStatus, stayFormWords].filter(Boolean).join(". "),
            ),
            bothRecorded: legalStatusesDifferBothRecorded(linkedMovement, patientInfo?.patient),
          }
        : undefined;

    const stayBandObj = admission && stayDays !== null ? stayBand(admission, now) : null;
    const isPastDate = admission ? isPastExpectedDischarge(admission, now) : false;
    const awayHours =
      admission?.awayAtEmergencyDepartmentSince != null
        ? Math.max(0, Math.floor((now - admission.awayAtEmergencyDepartmentSince) / 60))
        : null;
    const expDays =
      admission?.expectedDischargeAt != null && Number.isFinite(admission.expectedDischargeAt)
        ? dayOf(admission.expectedDischargeAt) - dayOf(now)
        : null;
    const tentDiag = admission?.tentativeDiagnosis
      ? (tentativeDiagnosisPhrase(admission.tentativeDiagnosis) ?? undefined)
      : undefined;
    // TC-07 (H-0776): the age is read on the board's own day. `dayZero` is always passed, so there is
    // no real-date fallback here: a demo jumped past a birthday shows the age on the demo day.
    const patientAge = patientInfo?.patient ? patientAgeYears(patientInfo.patient, calendarDateOf(now, dayZero)) : null;
    const patientSex = patientInfo?.patient?.sex ?? patientInfo?.genderOrSex ?? null;
    const patientHomeRegion = admission?.homeRegion ?? null;

    const releaseBlocker = bedReleases.find(
      (r) => r.admissionId === admission?.id && r.state !== "discharged",
    )?.blocker;

    const patient = patientInfo?.patient;
    const expectedDischargeLabel =
      admission?.expectedDischargeAt != null && Number.isFinite(admission.expectedDischargeAt)
        ? formatInstantWithDay(admission.expectedDischargeAt, now)
        : null;

    return {
      bedNumber,
      bedLabel: `Bed ${String(bedNumber).padStart(2, "0")}`,
      isHdu,
      status,
      statusText,
      // Clinical sitting 26 Dec 2026, Q8. A desk without the seclusion view is sent no episodes.
      inUse: admission ? restrictivePracticeInUse(unit.restrictivePractice, admission.id) : undefined,
      patientAlias,
      patientInfo,
      umrn: patientInfo?.umrn,
      daysInBed,
      stayDays,
      stayDay: stayDays === null ? null : stayDayNumber(admission, now),
      // Audit L5, D-210 (Josh, 14 Nov 2026): "Arrived today" by the Perth calendar day (Day 1).
      arrivedToday: stayDays !== null && stayDayNumber(admission, now) === 1,
      stayBand: stayBandObj?.label,
      pastDate: isPastDate,
      awayAtEdHours: awayHours,
      awayAtEdSince: admission?.awayAtEmergencyDepartmentSince ?? undefined,
      expectedDays: expDays,
      tentativeDiagnosis: tentDiag,
      blockReason: releaseBlocker ?? admission?.blockReason ?? undefined,
      dischargeBarrier: admission?.dischargeBarrier ?? undefined,
      isSpecialling,
      observation: admission?.observation,
      legalStatus: patientLegalStatus,
      // The stay's own form, for its typed end on paper, whichever status the label carries.
      legalForm: stayForm,
      legalStatusLabel,
      legalDiffers,
      criteriaLedChip,
      admissionId: admission?.id,
      // Audit 24-1, B-02: the pulled admission this slot belongs to, linked from either side
      // (`pulledBy`). Matching `movementId` alone missed a pull its movement names, so that tile had
      // no seat and moved bed when another pulled bed ended.
      stayAdmissionId: admission?.id ?? pulledSlot?.admission.id,
      heldFor: undefined as string | undefined,
      heldNotPulled: undefined as boolean | undefined,
      preparing: false,
      /** The discharged release this bed is being made ready for, set once bed numbers are known. */
      preparingReleaseId: undefined as string | undefined,
      age: patientAge,
      sex: patientSex,
      homeRegion: patientHomeRegion,
      preferredName: patient?.preferredName,
      gender: patient?.gender,
      suburb: patient?.suburb,
      generalPractitioner: patient?.generalPractitioner,
      catchmentCommunityTeam: patient?.catchmentCommunityTeam,
      highAcuity: admission?.highAcuity === true,
      dischargeDateMoves: admission ? admission.dischargeDateMoves : null,
      eddDriftDays: admission ? dischargeDateSlipDays(admission) : null,
      dischargeConfirmed: admission ? admission.dischargeConfirmedAt != null : null,
      dischargeConfirmedBy: admission?.dischargeConfirmedBy ?? null,
      expectedDischargeLabel,
      leaveBack: isLeaveSlot
        ? {
            dueBack: formatInstantWithDay(unitLeaveBeds[leaveSlotIndex].expectedReturn, now),
            dueAt: unitLeaveBeds[leaveSlotIndex].expectedReturn,
            ...(unitLeaveBeds[leaveSlotIndex].returnTimeNotKnown ? { returnTimeNotKnown: true as const } : {}),
            absentWithoutLeave: unitLeaveBeds[leaveSlotIndex].absentWithoutLeave !== undefined,
            ...(neverOnLeave(unitLeaveBeds[leaveSlotIndex])
              ? { absentSince: formatInstantWithDay(unitLeaveBeds[leaveSlotIndex].expectedReturn, now) }
              : {}),
            // Live ward desk review (20 Dec 2026): the Tools > Due back rule, so the tile agrees.
            returnPassed: leaveReturnPassed(unitLeaveBeds[leaveSlotIndex], now),
            onOrder: admission ? awayStayCountsAsOnOrder(admission, { movements, patients, plannedAdmissions }) : true,
            // D-493: a voluntary patient reads "Not back from leave", as on the patient page.
            voluntary: admission ? stayAbsenceVoluntary(admission, { movements, patients }) : false,
          }
        : undefined,
      // The recorded instant, so the printed list can date it absolutely.
      expectedDischargeAt:
        admission?.expectedDischargeAt != null && Number.isFinite(admission.expectedDischargeAt)
          ? admission.expectedDischargeAt
          : null,
      // Audit A1-3: a pulled bed carries its hold, so a lapsed hold reaches the ward's Act now.
      // WT-07: Delivered stops the pull clock; the bed then awaits the ward's arrival check.
      bedHold:
        status === "incoming" && !(linkedMovement && deliveredAwaitingWard(linkedMovement))
          ? bedHoldOf(linkedMovement?.pullExpiresAt, now, thresholds)
          : undefined,
      deliveredAt:
        status === "incoming" && linkedMovement && deliveredAwaitingWard(linkedMovement)
          ? linkedMovement.transport?.arrivedAt
          : undefined,
      // FM-11 (Ward notes item 9): a pulled bed names the stage of the journey it is held for, so its
      // tile reads "Pulled · moving". Delivered has its own words ("Arrived at ward"), so none here.
      // Together-X1b-3: a diverted journey is not moving to this bed, so the tile reads "Pulled" only.
      pulledStage:
        status === "incoming" &&
        linkedMovement &&
        !deliveredAwaitingWard(linkedMovement) &&
        !divertedAwaitingRelease(linkedMovement)
          ? linkedMovement.stage
          : undefined,
      // R-MOVE-1: a diverted journey's bed reads "Pulled · diverted" until it is released.
      pulledDiverted: status === "incoming" && linkedMovement !== undefined && divertedAwaitingRelease(linkedMovement),
    };
  });

  // v10 pass 3, Bed board: a bed held for an accepted referral (`heldBedNumber`) and a stay placed
  // in a numbered bed (`PLACE_IN_BED`) sit in that bed; every other tile keeps its place.
  // Read from this ward's own inbox projection (FD-23), never the full referrals array.
  const inboxEntries = wardReferralInbox?.(unit.id) ?? [];
  const heldBeds = [
    ...inboxEntries.flatMap((entry) =>
      entry.state === "accepted" && entry.heldBedNumber !== undefined
        ? [
            {
              bed: entry.heldBedNumber,
              name: resolvePatientIdentity(entry).formalName,
              legalChanged: false,
              // D-496: an ED, ambulance or community journey is pulled on the pull sheet. For other
              // referrals (D-181 item 12) naming the bed on the board is the pull.
              notPulled: startsAcceptedJourney(entry),
            },
          ]
        : [],
    ),
    // v10 pass 3: a coordinator-sent person this ward accepted into a numbered bed.
    ...accepted.flatMap((movement) =>
      movement.heldBedNumber !== undefined && movement.stage !== "moving"
        ? [
            {
              bed: movement.heldBedNumber,
              name: resolvePatientIdentity(movement).formalName,
              legalChanged: legalChangedSincePull(movement),
              notPulled: movement.stage === "accepted_awaiting_bed",
            },
          ]
        : [],
    ),
  ];
  const recordedBeds = new Map(
    (admissions ?? []).flatMap((admission) =>
      admission.unitId === unit.id && admission.bedNumber !== undefined ? [[admission.id, admission.bedNumber]] : [],
    ) as [string, number][],
  );
  // Audit A1-1: every stay keeps a fixed bed, so a departure or absence never renumbers others.
  // Audit 24-1 CS2-03: a released pull's span still held its bed, so later stays keep theirs.
  // H-0978: no stay is seated in a bed closed by number. The reducer reads the same seats.
  const seatedBeds = wardStaySeats(unit, admissions ?? []);
  // CARE-2: a discharged stay is no longer current, so its seat is read with ended stays included.
  const vacatedSeats = wardStaySeats(unit, admissions ?? [], true);
  // H-0978 / WS-15 (Josh 26 Oct 2026, "close the exact bed"): a bed closed by number is counted in
  // Closed by `bedStates`, and the layout puts its own number on a Closed tile.
  // H10, D-210 (Josh, 14 Nov 2026): on a mixed ward the Ready tiles sit in beds of the kinds the
  // ward's free figures say are free (locked first), so a free tile never shows a kind the count lacks.
  const lockedReady = isMixed ? Math.min(lockedBedsFree(unit), freeSlots) : 0;
  let readySeen = 0;
  const bedNumbers = layoutBedNumbers(
    rawBeds.map((bed) => ({
      stayAdmissionId: bed.stayAdmissionId,
      free: bed.status === "ready",
      closed: bed.status === "closed",
      ...(isMixed && bed.status === "ready"
        ? { kind: readySeen++ < lockedReady ? ("locked" as const) : ("open" as const) }
        : {}),
    })),
    (admissionId) => recordedBeds.get(admissionId),
    heldBeds.map((held) => held.bed),
    (admissionId) => seatedBeds.get(admissionId),
    activeClosedBeds(unit).map((mark) => mark.bedNumber),
    isMixed ? lockedBeds : 0,
  );
  // H10 (and D-208 B4): a stay's tile reads the bed kind its stay recorded, which is its bed
  // number's kind whenever the records agree; every other tile reads its number's kind.
  const stayKinds = new Map(
    (admissions ?? []).flatMap((admission) =>
      admission.unitId === unit.id && admission.bedKind !== undefined ? [[admission.id, admission.bedKind]] : [],
    ) as [string, "locked" | "open"][],
  );
  // A4-24: place each "Being made ready" marker on the bed its stay vacated when that bed is now a
  // ready tile, then any remaining markers on the lowest-numbered ready beds, oldest release first.
  // The tile then carries its own release, so Ready clears the bed the user opened.
  const readyBedNumbers = rawBeds.flatMap((bed, index) => (bed.status === "ready" ? [bedNumbers[index]] : []));
  const preparingByBed = new Map<number, string>();
  const unplacedReleases: string[] = [];
  for (const release of preparingReleases) {
    const vacated = recordedBeds.get(release.admissionId) ?? vacatedSeats.get(release.admissionId);
    if (vacated !== undefined && readyBedNumbers.includes(vacated) && !preparingByBed.has(vacated)) {
      preparingByBed.set(vacated, release.id);
    } else {
      unplacedReleases.push(release.id);
    }
  }
  for (const bedNumber of [...readyBedNumbers].sort((left, right) => left - right)) {
    const releaseId = preparingByBed.has(bedNumber) ? undefined : unplacedReleases.shift();
    if (releaseId !== undefined) preparingByBed.set(bedNumber, releaseId);
  }
  // Item 6: a bed closed by number carries its review line ("Review 14:00", "Review overdue").
  const closedMarks = new Map(activeClosedBeds(unit).map((mark) => [mark.bedNumber, mark]));
  const bedsList = rawBeds
    .map((bed, index) => {
      const bedNumber = bedNumbers[index];
      const closedMark = bed.status === "closed" ? closedMarks.get(bedNumber) : undefined;
      const preparingReleaseId = bed.status === "ready" ? preparingByBed.get(bedNumber) : undefined;
      const kind =
        (bed.status !== "ready" && bed.stayAdmissionId !== undefined
          ? stayKinds.get(bed.stayAdmissionId)
          : undefined) ?? (bedNumber <= lockedBeds ? "locked" : "open");
      const designation: "Locked" | "Open" | undefined = isMixed ? (kind === "locked" ? "Locked" : "Open") : undefined;
      const held = bed.status === "ready" ? heldBeds.find((item) => item.bed === bedNumber) : undefined;
      return {
        ...bed,
        bedNumber,
        bedLabel: `Bed ${String(bedNumber).padStart(2, "0")}`,
        designation,
        podId: isMixed ? kind : "all",
        podLabel: isMixed ? `${unit.name} ${designation} Beds` : unit.name,
        heldFor: held?.name,
        heldNotPulled: held?.notPulled || undefined,
        heldLegalChanged: held?.legalChanged || undefined,
        preparing: preparingReleaseId !== undefined,
        preparingReleaseId,
        statusText: preparingReleaseId !== undefined ? BED_STATE_LABELS.beingMadeReady : bed.statusText,
        closedReview: closedMark ? (bedReviewLine(closedMark, now) ?? undefined) : undefined,
      };
    })
    .sort((left, right) => left.bedNumber - right.bedNumber);
  return { bedsList, inboxEntries, isMixed };
}

/** The live alerts the Home tab lists: form due times, late arrivals and long leave. Referrals waiting are their own row. */
type WardLiveFormAlertsInputs = {
  resolvePatientIdentity: (subject: PatientResolutionSubject) => ResolvedPatientInfo;
  accepted: Movement[];
  now: number;
  thresholds: DueSoonThresholds;
  overdueLeaveBeds: LeaveBed[];
  unit: Unit;
  /** The board's day 0, so a typed legal time on another day prints its date (D1, D-93). */
  dayZero?: Date;
  /**
   * People admitted to this ward on a form whose typed expiry in force has passed
   * (`admittedLegalExpiryPassed`, audit M1). Left out, none.
   */
  admittedLegalPassed?: readonly Movement[];
  /**
   * D-332 items 1 and 6: people admitted to this ward on a form whose typed end is within the
   * Settings bands, or who have no end time typed (`admittedLegalUpcoming`). Left out, none.
   */
  admittedLegalUpcoming?: readonly AdmittedLegalUpcoming[];
  /**
   * D-332 item 12: this ward's voluntary people whose typed leave return time has passed
   * (`voluntaryLeaveReturnPassed`). Left out, none.
   */
  voluntaryReturnPassed?: readonly { leaveBed: LeaveBed; admission: Admission }[];
  /**
   * Item 3 (30 Nov 2026 rulings), live ward desk review (20 Dec 2026): this ward's people on an order
   * whose typed leave return time has passed (`onOrderLeaveReturnPassed`). The task list raised a red
   * row for the coordinator, but the ward's own Act now never showed it. Left out, none.
   */
  onOrderReturnPassed?: readonly { leaveBed: LeaveBed; admission: Admission }[];
  /**
   * D-332 item 13: this ward's people whose community treatment order's typed end is within the
   * Settings bands or has passed (`communityOrderEndStandings`). Left out, none.
   */
  communityOrderEnds?: readonly CommunityOrderEndStanding[];
  /**
   * R-HOME-11 (Josh, 14 Nov 2026): how many people on this ward have stayed `longStayPrompt` days
   * with no expected discharge date recorded. Left out or 0, no row.
   */
  longStayNoPlanCount?: number;
};

export function wardLiveFormAlerts({
  resolvePatientIdentity,
  accepted,
  now,
  thresholds,
  overdueLeaveBeds,
  unit,
  dayZero,
  admittedLegalPassed = [],
  admittedLegalUpcoming = [],
  voluntaryReturnPassed = [],
  onOrderReturnPassed = [],
  communityOrderEnds = [],
  longStayNoPlanCount = 0,
}: WardLiveFormAlertsInputs) {
  const liveFormAlerts = [
    // Integration QA (3 Nov 2026): a referral waiting is one row, "Referrals waiting", raised by
    // This shift itself and counted once by wardActNowCount, so it is not repeated here.
    ...accepted.flatMap((movement) => {
      const alerts: Array<{
        key: string;
        tone: "critical" | "warning" | "info";
        title: string;
        countdown: string;
        text: string;
        actionLabel: string;
        actionTarget: "arrival";
        movementId: string;
      }> = [];
      const patientName = resolvePatientIdentity(movement).formalName;
      const dueAt = currentLegalDueAt(movement);
      // Audit M4 and D-210 (Josh, 14 Nov 2026), ruling 3: the Settings bands every legal screen uses.
      // Red from the urgent warning on (and once passed), amber within the soon warning, and no row
      // for a typed time beyond it (it used to be amber for any future time, even days away).
      const standing = currentLegalStanding(movement, now, thresholds);
      const formWords = legalFormNowWords(movement);
      if (dueAt !== undefined && standing !== "later" && standing !== "none") {
        alerts.push({
          key: `form-${movement.id}`,
          tone: standing === "soon" ? "warning" : "critical",
          title:
            standing === "passed"
              ? RECORDED_END_TIME_PASSED
              : formWords
                ? `${formWords} recorded end time`
                : "Legal form ending",
          // Legal times only as typed (31 Oct 2026): "Ends 15:42 as typed", never "1h 15m left".
          countdown: typedTimeLine(dueAt, now, dayZero),
          // Owner, 26 Sept 2026: the patient's name, not the WF journey number.
          text: `${patientName}: ${formWords ?? "the form"} ${typedTimePhrase(dueAt, now, dayZero)}.`,
          actionLabel: "Open arrival",
          actionTarget: "arrival",
          movementId: movement.id,
        });
      }
      if (arrivalIsLate(movement, now) && movement.arrivalDetails?.estimatedArrivalAt !== undefined) {
        alerts.push({
          key: `late-${movement.id}`,
          tone: "warning",
          title: "Estimated arrival time has passed",
          countdown: "Not arrived yet",
          text: `${patientName} was expected at ${formatInstantWithDay(movement.arrivalDetails.estimatedArrivalAt, now)} and has not arrived.`,
          actionLabel: "Open arrival",
          actionTarget: "arrival",
          movementId: movement.id,
        });
      }
      return alerts;
    }),
    // Audit M1 and D-210 (Josh, 14 Nov 2026), ruling 2: a person already admitted to this ward on a
    // form whose typed expiry still in force has passed. Act now on the ward desk, as for a journey.
    ...admittedLegalPassed.map((movement) => {
      const dueAt = currentLegalDueAt(movement)!;
      const formWords = legalFormNowWords(movement);
      return {
        key: `form-admitted-${movement.id}`,
        tone: "critical" as const,
        // Clinical sitting 26 Dec 2026, Q10: one sentence for a passed end time on every page.
        title: RECORDED_END_TIME_PASSED,
        countdown: typedTimeLine(dueAt, now, dayZero),
        text: `${resolvePatientIdentity(movement).formalName}: ${formWords ?? "the form"} ${typedTimePhrase(dueAt, now, dayZero)}. Record the next form or how this one ended.`,
        movementId: movement.id,
      };
    }),
    // D-332 items 1 and 6: the same bands before the typed end as an open journey, and one amber
    // row when no end time is typed. Words only ("Ends 3:42 pm"), never a countdown (D-93).
    ...admittedLegalUpcoming.map(({ movement, standing }) => {
      const formWords = legalFormNowWords(movement);
      const name = resolvePatientIdentity(movement).formalName;
      const dueAt = currentLegalDueAt(movement);
      if (standing === "not_recorded" || dueAt === undefined) {
        return {
          key: `form-admitted-${movement.id}`,
          tone: "warning" as const,
          title: "No end time recorded",
          countdown: formWords ?? "Legal form",
          text: `${name}: ${formWords ?? "the form"} has no end time recorded. Type it from the form.`,
          movementId: movement.id,
        };
      }
      return {
        key: `form-admitted-${movement.id}`,
        tone: standing === "soon" ? ("warning" as const) : ("critical" as const),
        title: formWords ? `${formWords} recorded end time` : "Legal form ending",
        countdown: typedTimeLine(dueAt, now, dayZero),
        text: `${name}: ${formWords ?? "the form"} ${typedTimePhrase(dueAt, now, dayZero)}.`,
        movementId: movement.id,
      };
    }),
    // Item 3 (30 Nov 2026): a person on an order whose typed return time has passed. Red, act now on
    // the ward, the same row the coordinator's task list raises. Words only (D-93).
    ...onOrderReturnPassed.map(({ leaveBed, admission }) => ({
      key: `leave-return-${admission.id}`,
      tone: "critical" as const,
      title: "Return time has passed",
      countdown: `${leaveTimeLabel(leaveBed)} ${formatInstantWithDay(leaveBed.expectedReturn, now)}`,
      text: `${resolvePatientIdentity(admission).formalName} ${leaveTimeWords(leaveBed, formatInstantWithDay(leaveBed.expectedReturn, now), true)}. No return recorded.`,
    })),
    // D-332 item 12: a voluntary person's typed return time has passed. Amber, words only.
    ...voluntaryReturnPassed.map(({ leaveBed, admission }) => ({
      key: `leave-return-${admission.id}`,
      tone: "warning" as const,
      title: "Return time has passed",
      countdown: `${leaveTimeLabel(leaveBed)} ${formatInstantWithDay(leaveBed.expectedReturn, now)}`,
      text: `${resolvePatientIdentity(admission).formalName} (voluntary) ${leaveTimeWords(leaveBed, formatInstantWithDay(leaveBed.expectedReturn, now), true)}. No return recorded.`,
    })),
    // D-332 item 13: a community treatment order's typed end, in the same bands as a form.
    ...communityOrderEnds.map(({ admission, dueAt, standing }) => ({
      key: `cto-end-${admission.id}`,
      tone: standing === "soon" ? ("warning" as const) : ("critical" as const),
      title: standing === "passed" ? RECORDED_END_TIME_PASSED : "Form 5A recorded end time",
      countdown: typedTimeLine(dueAt, now, dayZero),
      text: `${resolvePatientIdentity(admission).formalName}: Form 5A ${typedTimePhrase(dueAt, now, dayZero)}.`,
    })),
    ...overdueLeaveBeds.map((leaveBed) => ({
      key: `leave-${leaveBed.id}`,
      tone: "info" as const,
      title: `Leave bed open more than ${LEAVE_BED_OPEN_WARNING_MINUTES / 60} hours (${OPERATIONAL_DEFAULT_LABEL})`,
      // Elapsed time on a leave bed, not a deadline: never the countdown formatter ("5h 10m left").
      countdown: `Open ${splitDuration(Math.max(now - leaveBed.confirmedAt, 0))}`,
      text: leaveBed.absentWithoutLeave
        ? `A bed held for a person marked absent at ${unit.name} is still recorded. Absent since ${formatInstantWithDay(leaveBed.absentWithoutLeave.since, now)}.`
        : // Time audit T-9 (D-210, Josh, 14 Nov 2026): a return from leave is often days away, so it names the day.
          `A bed on leave at ${unit.name} is still recorded. Expected return ${formatInstantWithDay(leaveBed.expectedReturn, now)}.`,
      actionLabel: "Open discharges",
      actionTarget: "discharges" as const,
    })),
    // R-HOME-11 and Demo-Rules-RV1b-7 (Josh, 14 Nov 2026): a quiet, words-only prompt after the
    // 48 hour line (D-339 item 4, was the seven-day line). It blocks nothing and clears when a discharge plan (expected date) is recorded.
    ...(longStayNoPlanCount > 0
      ? [
          {
            key: "no-expected-date",
            tone: "info" as const,
            title: "No expected discharge date",
            countdown: `${longStayNoPlanCount} ${longStayNoPlanCount === 1 ? "stay" : "stays"}`,
            text: `${longStayNoPlanCount === 1 ? "One stay has" : `${longStayNoPlanCount} stays have`} been here ${formatClinicalFigure(CLINICAL_VALUES.noExpectedDatePrompt.value, CLINICAL_VALUES.noExpectedDatePrompt.unit)} or more with no expected discharge date. A prompt only. Clears when an expected discharge date is recorded.`,
            actionLabel: "Open discharges",
            actionTarget: "discharges" as const,
          },
        ]
      : []),
  ];
  return { liveFormAlerts };
}

/** One bed on the ward screen's roster. */
export type WardScreenBed = ReturnType<typeof wardBedRoster>["bedsList"][number];

/**
 * Wave 4 (D-191, ruling 10, A16-16): stays on this ward with no observation level recorded, the
 * hero's quiet "Obs not recorded" count. A count only; no level is shown or proposed. Moved here from
 * the hero's page file (review F-4) so the page holds no count rule.
 */
export function obsNotRecordedCount(unitId: string, admissions: readonly Admission[]): number {
  return admissions.filter(
    (admission) =>
      admission.unitId === unitId && bedIsOccupied(admission) && !observationIsRecorded(admission.observation),
  ).length;
}

/** Bug B1 (4 Nov 2026): the Ward answer note under the facts, only for what this movement does not
 *  record. No linked person means no name and no age; a linked person without a date of birth has no
 *  age. Nothing when both are held. */
export function identityAbsenceNote(identity: ResolvedPatientInfo): string | undefined {
  if (identity.formalName === NAME_NOT_RECORDED) return "Patient name and age are not recorded for this movement.";
  if (identity.patient && !identity.patient.dateOfBirth) return "Age is not recorded for this movement.";
  return undefined;
}
