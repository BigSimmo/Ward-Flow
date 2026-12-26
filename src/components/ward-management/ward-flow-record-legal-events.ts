// The RECORD_* events about legal forms and orders: typed expiries, forms written, country
// extensions, continuations and community treatment orders. Moved out of
// `ward-flow-record-events.ts` unchanged, which hands these events here.
import { expiryRecorder } from "@/components/ward-management/ward-expiry-recorder";
import type { AuditDecision } from "./ward-audit";
import type { WardFlowState } from "./ward-flow-reducer";
import type { RecordedFactEvent, RecordedFactEventHelpers } from "./ward-flow-record-events";
import { WARD_FLOW_ROLE_LABELS } from "@/components/ward-management/ward-flow-events";
import {
  form3CRefusedAfter3D,
  isContinuationFormCode,
  isLegalClockFormCode,
  movementRefuses3C,
} from "@/components/ward-management/ward-legal-clock";
import { currentLegalPosition } from "@/components/ward-management/ward-legal-form-progression";
import { countryExtensionEligible } from "@/components/ward-management/ward-legal-forms";
import type { Instant } from "@/components/ward-management/ward-clock";
import type { WardFlowRole } from "@/components/ward-management/ward-flow-events";
import type { LegalForm, LegalFormDetails, Movement } from "@/components/ward-management/ward-model";
import { admittedStayForArrival } from "@/components/ward-management/ward-admissions";
import {
  LEGAL_FORM_CONSENT_STATES,
  LEGAL_FORM_COPY_STATES,
  LEGAL_FORM_ENDINGS,
  LEGAL_FORM_MAKER_ROLES,
  PAPER_EXPIRY_CORRECTION_REASONS,
} from "./ward-model-vocabulary";
import { ED_PRESENTATION_CHOICES, isEdPresentation } from "./ed/ed-presentation";
import { legalFormTimeOrderProblem } from "./ward-legal-form-time-order";
import { stayStandInById, withStayFormMovement } from "./ward-stay-form-movement";
import { correctingDeskOf, correctionDeskRefusal, entryRecorder } from "./ward-record-corrections";
import { AFTER_3E_REFUSAL, isAfter3EReason, refusedAfter3E } from "./ward-legal-after-3e";

type RecordedLegalEvent = Extract<
  RecordedFactEvent,
  {
    type:
      | "RECORD_LEGAL_FORM_EXPIRY"
      | "RECORD_COMMUNITY_TREATMENT_ORDER"
      | "RECORD_LEGAL_FORM_WRITTEN"
      | "RECORD_LEGAL_FORM_CODE"
      | "RECORD_ED_PRESENTATION"
      | "RECORD_LEGAL_FORM_DETAILS"
      | "RECORD_COUNTRY_EXTENSION"
      | "RECORD_LEGAL_FORM_CONTINUATION";
  }
>;

/** The ED or ward whose form this is, for the desk that types it: kept so only that desk corrects it. */
function formDeskPlace(role: WardFlowRole, movement: Movement, state: WardFlowState): string | undefined {
  if (role === "ed") return movement.originEdId;
  return role === "ward" ? admittedStayForArrival(movement, state.admissions)?.unitId : undefined;
}

export function reduceRecordedLegalEvent(
  state: WardFlowState,
  event: RecordedLegalEvent,
  decision: AuditDecision,
  helpers: RecordedFactEventHelpers,
): WardFlowState {
  const { findMovement, reduceClinicalEvent, reject, replaceMovement } = helpers;
  switch (event.type) {
    /**
     * T2 (owner answer 1, item 5): the clinician types the expiry written on the form, for any
     * form, and later any extension from a fresh form. Whether this is an extension is read off the
     * state, never a caller flag.
     */
    case "RECORD_LEGAL_FORM_EXPIRY": {
      const movement = findMovement(state, event.movementId);
      if (!movement) return reject(state, event, `no movement found for id ${event.movementId}`);
      // #219 (Josh, 27 Oct 2026): a ward records the expiry only for a person admitted to its own
      // bed, as it records the form (WT-03). Which ward is checked by scope, as for that event.
      const wardAdmitted = event.role === "ward" && admittedStayForArrival(movement, state.admissions) !== undefined;
      if (event.role === "ward" && !wardAdmitted) {
        return reject(state, event, "A ward records a form's end time only for a person admitted to its own bed.");
      }
      // T2r finding 11: a fixed sentence, never interpolating the clinical `closure.reason`.
      if (movement.closure && !wardAdmitted) {
        return reject(state, event, "This record is closed, so no end time can be added to it.");
      }
      // §2's exact sentence — there is no form here to attach a typed expiry to, so this refuses
      // rather than inventing one.
      if (!movement.legalForm) {
        return reject(state, event, "There is no legal form on this record to add an end time to.");
      }
      // T2r finding 8: `Instant` is a bare number, so a non-finite value is refused before it
      // becomes an expiry nothing can compare or render.
      if (!Number.isFinite(event.dueAt)) {
        return reject(state, event, "Enter the end time written on the form.");
      }
      // Audit M13e (14 Nov 2026): a form a person recorded as ended takes no new expiry or
      // extension; its typed end stays as history (gap list item 5). A correction of the paper
      // facts is still allowed.
      if (event.correction === undefined && currentLegalPosition(movement).ended) {
        return reject(state, event, "This form is recorded as ended, so no end time or extension can be added to it.");
      }
      // Audit M13b, D-189 item 9(g): the same order check as a written form. The typed expiry must
      // come after the time the form was written.
      const expiryOrderProblem = legalFormTimeOrderProblem(movement.formedAt, event.dueAt, event.now);
      if (expiryOrderProblem) return reject(state, event, `${expiryOrderProblem}.`);
      const currentDueAt = currentLegalPosition(movement).typedEndAt;
      // Legacy calculated clocks are not paper authority. The six authored fixture values and
      // current entered values are; absence of an old actor-history record does not discard them.
      const legacyCalculatedExpiry =
        movement.legalClock !== undefined && currentDueAt === movement.legalClock.expiresAt;
      const correction = event.correction;
      if (correction !== undefined) {
        if (
          correction === null ||
          typeof correction !== "object" ||
          Array.isArray(correction) ||
          Object.keys(correction).sort().join() !== "expectedDueAt,expectedFormCode,expectedFormWrittenAt,reason" ||
          !PAPER_EXPIRY_CORRECTION_REASONS.includes(correction.reason) ||
          !Number.isFinite(correction.expectedDueAt) ||
          (correction.expectedFormWrittenAt !== null && !Number.isFinite(correction.expectedFormWrittenAt))
        ) {
          return reject(state, event, "Record the checked paper facts and a correction reason.");
        }
        if (
          currentDueAt === undefined ||
          legacyCalculatedExpiry ||
          correction.expectedDueAt !== currentDueAt ||
          correction.expectedFormCode !== movement.legalForm.code ||
          correction.expectedFormWrittenAt !== (movement.formedAt ?? null)
        ) {
          return reject(
            state,
            event,
            "The recorded paper facts changed. Check the current form before correcting its end time.",
          );
        }
        // Q11 (clinical sitting 26 Dec 2026): the desk that recorded the end time, or the coordinator.
        const deskRefusal = correctionDeskRefusal(
          correctingDeskOf(event),
          expiryRecorder(movement.legalFormExpiryHistory, currentDueAt),
        );
        if (deskRefusal) return reject(state, event, deskRefusal);
        if (event.dueAt === currentDueAt) {
          return reject(state, event, "The corrected end time must differ from the end time already recorded.");
        }
      }
      const isExtension = currentDueAt !== undefined && !legacyCalculatedExpiry;
      // An extension only ever moves an expiry later; the clinician types it, this only orders it
      // against what is recorded.
      if (correction === undefined && isExtension && event.dueAt <= currentDueAt) {
        return reject(state, event, "An extension's new end time must be later than the end time already recorded.");
      }
      const basis = correction
        ? ("correction" as const)
        : isExtension
          ? ("extension" as const)
          : ("written_on_form" as const);
      const historyEntry = {
        at: event.now,
        ...entryRecorder(event, formDeskPlace(event.role, movement, state)),
        dueAt: event.dueAt,
        basis,
        formInstance: movement.legalForm.earlierForms?.length ?? 0,
      };
      const updated: Movement = {
        ...movement,
        legalForm: { ...movement.legalForm, dueAt: event.dueAt },
        legalClock: undefined,
        legalFormExpiryHistory: [...(movement.legalFormExpiryHistory ?? []), historyEntry],
        ...(correction
          ? {
              legalFormExpiryCorrections: [
                ...(movement.legalFormExpiryCorrections ?? []),
                {
                  at: event.now,
                  by: event.role,
                  formCode: movement.legalForm.code,
                  ...(movement.formedAt === undefined ? {} : { formWrittenAt: movement.formedAt }),
                  previousDueAt: correction.expectedDueAt,
                  dueAt: event.dueAt,
                  reason: correction.reason,
                },
              ],
            }
          : {}),
      };
      decision.outcome = "accepted";
      decision.reasonCode = "none";
      return replaceMovement(state, movement.id, updated);
    }

    case "RECORD_COMMUNITY_TREATMENT_ORDER": {
      const patient = state.patients.find((candidate) => candidate.id === event.patientId);
      if (!patient) return reject(state, event, `no patient found for id ${event.patientId}`);
      // Only an order still in force refuses a new one. An ended order is kept below (D-40), so a
      // patient can be placed on a second CTO without the first leaving Documents.
      if (patient.communityTreatmentOrder && patient.communityTreatmentOrder.endedAt === undefined) {
        return reject(state, event, `patient ${patient.id} already has a community treatment order recorded`);
      }
      // The Patient page shows an open placement or occupied stay ahead of a CTO, so an order
      // recorded now would save unseen. Refused until the placement closes or the stay ends. A
      // waitlisted or pulled stay alone does not count.
      const openStay = state.admissions.some((stay) => stay.patientId === patient.id && stay.state === "occupied");
      const openPlacement = state.movements.some(
        (movement) => movement.patientId === patient.id && !movement.closure && movement.stage !== "arrived",
      );
      if (openStay || openPlacement) {
        return reject(
          state,
          event,
          `patient ${patient.id} has an open placement or stay; record the order once it has closed`,
        );
      }
      // D-332 item 13: an end time typed from the form, when given, must be a time later than now.
      if (
        event.dueAt !== undefined &&
        (typeof event.dueAt !== "number" || !Number.isFinite(event.dueAt) || event.dueAt <= event.now)
      ) {
        return reject(state, event, "The end time on the form must be a time later than now.");
      }
      // D-40: an ended order is kept in `earlier` rather than overwritten, so Documents still lists it.
      const previous = patient.communityTreatmentOrder;
      const earlier =
        previous?.endedAt !== undefined
          ? [
              ...(previous.earlier ?? []),
              {
                form: previous.form,
                recordedAt: previous.recordedAt,
                recordedBy: previous.recordedBy,
                endedAt: previous.endedAt,
                ...(previous.dueAt === undefined ? {} : { dueAt: previous.dueAt }),
              },
            ]
          : undefined;
      const order = {
        form: "5A" as const,
        recordedAt: event.now,
        recordedBy: WARD_FLOW_ROLE_LABELS[event.role],
        ...(event.dueAt === undefined ? {} : { dueAt: event.dueAt }),
        ...(earlier ? { earlier } : {}),
      };
      return {
        ...state,
        patients: state.patients.map((candidate) =>
          candidate.id === patient.id ? { ...candidate, communityTreatmentOrder: order } : candidate,
        ),
      };
    }

    case "RECORD_ED_PRESENTATION": {
      // Q103 (Josh, 1 Nov 2026): a fixed list chosen in the ED handover table; no typed text.
      if (event.role !== "ed" && event.role !== "coordinator") {
        return reject(state, event, `${event.role} cannot record an ED presentation; only ed and coordinator may`);
      }
      const movement = findMovement(state, event.movementId);
      if (!movement) return reject(state, event, `no movement found for id ${event.movementId}`);
      if (movement.closure) return reject(state, event, "cannot record a presentation for a closed movement");
      if (!Array.isArray(event.presentations) || !event.presentations.every(isEdPresentation)) {
        return reject(state, event, "Choose the presentation from the list.");
      }
      const chosen = ED_PRESENTATION_CHOICES.filter((choice) => event.presentations.includes(choice));
      const next: Movement = { ...movement, edPresentations: chosen };
      if (chosen.length === 0) delete next.edPresentations;
      return replaceMovement(state, movement.id, next);
    }

    case "RECORD_LEGAL_FORM_DETAILS": {
      const movement = findMovement(state, event.movementId);
      if (!movement) return reject(state, event, `no movement found for id ${event.movementId}`);
      const admitted = admittedStayForArrival(movement, state.admissions) !== undefined;
      if (event.role === "ward" && !admitted) {
        return reject(state, event, "A ward records form details only for a person admitted to its own bed.");
      }
      if (movement.closure && !(admitted && event.role !== "ed")) {
        return reject(state, event, "Form details can't be recorded for a closed movement.");
      }
      const form = movement.legalForm;
      // Clinical sitting 26 Dec 2026, Q10 (REG-8): how a form a later one replaced ended. Only the
      // ending is recorded on it; every other detail stays as it was on the paper.
      if (event.earlierFormIndex !== undefined) {
        const earlier = form?.earlierForms?.[event.earlierFormIndex];
        if (!form || !earlier || earlier.code !== event.formCode) {
          return reject(state, event, "The form changed. Check the current form before recording its details.");
        }
        if (
          event.endedBy == null ||
          event.endedBy === "form_3e" ||
          !LEGAL_FORM_ENDINGS.includes(event.endedBy) ||
          [event.madeBy, event.copyGiven, event.consent, event.reviewBy].some((value) => value !== undefined)
        ) {
          return reject(state, event, "Choose how the earlier form ended from the list.");
        }
        if (earlier.endedBy !== undefined) {
          return reject(state, event, `Form ${earlier.code} is already recorded as ended.`);
        }
        const endedBy = event.endedBy;
        return replaceMovement(state, movement.id, {
          ...movement,
          legalForm: {
            ...form,
            earlierForms: form.earlierForms!.map((entry, index) =>
              index === event.earlierFormIndex ? { ...entry, endedBy } : entry,
            ),
          },
        });
      }
      if (!form || form.code !== event.formCode) {
        return reject(state, event, "The form changed. Check the current form before recording its details.");
      }
      const offList = <T extends string>(value: T | null | undefined, allowed: readonly T[]) =>
        value != null && !allowed.includes(value);
      if (
        offList(event.madeBy, LEGAL_FORM_MAKER_ROLES) ||
        offList(event.copyGiven, LEGAL_FORM_COPY_STATES) ||
        offList(event.endedBy, LEGAL_FORM_ENDINGS) ||
        offList(event.consent, LEGAL_FORM_CONSENT_STATES) ||
        (event.reviewBy != null && !Number.isFinite(event.reviewBy))
      ) {
        return reject(state, event, "Choose each detail from the list.");
      }
      // D-210 (Josh, 14 Nov 2026), ruling 6 (audit M13c): a Form 3E is recorded one way, as a new form
      // that supersedes the 3A. "Form 3E made" stays readable on old records, and an old record keeps
      // it when other details are saved, but it is no longer a new ending.
      if (event.endedBy === "form_3e" && form.endedBy !== "form_3e") {
        return reject(state, event, "Record a Form 3E as a new form. It replaces the Form 3A on the record.");
      }
      if (event.consent != null && form.code !== "6B") {
        return reject(state, event, "Chief Psychiatrist consent is recorded only for a Form 6B.");
      }
      // Omitted keeps the recorded value; null clears it.
      // A function, not a generic arrow, so the TSX import walks in the tests can parse this file.
      function pick<V>(value: V | null | undefined, kept: V | undefined): V | undefined {
        return value === undefined ? kept : (value ?? undefined);
      }
      const details: LegalFormDetails = {
        madeBy: pick(event.madeBy, form.madeBy),
        copyGiven: pick(event.copyGiven, form.copyGiven),
        endedBy: pick(event.endedBy, form.endedBy),
        consent: pick(event.consent, form.consent),
        reviewBy: pick(event.reviewBy, form.reviewBy),
      };
      const next: LegalForm = { ...form };
      delete next.madeBy;
      delete next.copyGiven;
      delete next.endedBy;
      delete next.consent;
      delete next.reviewBy;
      return replaceMovement(state, movement.id, {
        ...movement,
        legalForm: { ...next, ...legalFormDetailsOf(details) },
      });
    }

    case "RECORD_LEGAL_FORM_CODE":
    case "RECORD_LEGAL_FORM_WRITTEN": {
      // CARE-3: a form for a person already on a ward with no journey first makes the stay's Movement,
      // then records the form on it here; a refusal keeps neither (`ward-stay-form-movement.ts`).
      const standIn = findMovement(state, event.movementId) ? undefined : stayStandInById(state, event.movementId);
      if (standIn) {
        return withStayFormMovement(state, standIn, (withStay) =>
          reduceRecordedLegalEvent(withStay, event, decision, helpers),
        );
      }
      // Q124 (Josh, 1 Nov 2026): the form-only record carries no written time. The time stays blank
      // until typed on the Forms page; it is never defaulted to now (Q120).
      const writtenAt = event.type === "RECORD_LEGAL_FORM_WRITTEN" ? event.writtenAt : undefined;
      const region = event.type === "RECORD_LEGAL_FORM_WRITTEN" ? event.region : undefined;
      const ageBand = event.type === "RECORD_LEGAL_FORM_WRITTEN" ? event.ageBand : undefined;
      const paperExpiresAt = event.type === "RECORD_LEGAL_FORM_WRITTEN" ? event.paperExpiresAt : undefined;
      if (event.role !== "ed" && event.role !== "coordinator" && event.role !== "ward") {
        return reject(
          state,
          event,
          `${event.role} cannot record a written legal form; only ed, coordinator and the admitting ward may record written forms`,
        );
      }
      const movement = findMovement(state, event.movementId);
      if (!movement) return reject(state, event, `no movement found for id ${event.movementId}`);
      // Walk-through WT-03 (Josh, 26 Oct 2026): once the person has arrived, the ward (or the
      // coordinator for it) records the next form from the paper while they are still in the bed.
      // ED records only while the journey is open. Which ward may record is checked by scope.
      const admitted = admittedStayForArrival(movement, state.admissions) !== undefined;
      if (event.role === "ward" && !admitted) {
        return reject(state, event, "A ward records a written form only for a person admitted to its own bed.");
      }
      if (movement.closure && !(admitted && event.role !== "ed")) {
        return reject(state, event, `cannot record a written form for a closed movement (${movement.closure.reason})`);
      }
      if (
        (region !== undefined && !["metro", "country"].includes(region)) ||
        (ageBand != null && !["adult", "under_18"].includes(ageBand)) ||
        (event.type === "RECORD_LEGAL_FORM_WRITTEN" && !Number.isFinite(writtenAt)) ||
        (paperExpiresAt !== undefined && !Number.isFinite(paperExpiresAt))
      ) {
        return reject(state, event, "Enter the time and end time written on the form.");
      }
      // F2: a written time later than now, or a typed expiry not after it, is refused (MHA 2014 fields).
      const writtenOrderProblem = legalFormTimeOrderProblem(writtenAt, paperExpiresAt, event.now);
      if (writtenOrderProblem) return reject(state, event, `${writtenOrderProblem}.`);
      if (!isLegalClockFormCode(event.formCode)) {
        return reject(state, event, "That form is not a recognised legal form in this prototype");
      }
      if (event.formCode === "3C" && form3CRefusedAfter3D(movement.legalForm?.code ?? movement.legalClock?.code)) {
        return reject(state, event, `Form 3C is refused when the person arrived on a Form 3D`);
      }
      // D-226: a continuation-type form after a Form 3E is refused unless a coordinator picks a reason.
      if (refusedAfter3E(movement, event.formCode) && !after3EOverride(event)) {
        return reject(state, event, AFTER_3E_REFUSAL);
      }
      const kind =
        event.formCode === "1A"
          ? ("examination" as const)
          : event.formCode === "3A" || event.formCode === "3C" || event.formCode === "3D"
            ? ("detention" as const)
            : undefined;
      // Editing the current form's written time preserves its recorded paper facts. A different
      // form starts new facts; a legacy calculated expiry is never promoted to paper authority.
      // MR-08 (clinical sitting 26 Dec 2026, Q10): once a person recorded a form as ended, the same
      // form recorded again is a new form. Only the form panel's Change, which says so, still
      // corrects the ended paper's written time.
      const sameFormInForce = movement.legalForm?.code === event.formCode && !currentLegalPosition(movement).ended;
      const correctsEnded =
        event.type === "RECORD_LEGAL_FORM_WRITTEN" &&
        event.correctsEndedForm === true &&
        movement.legalForm?.code === event.formCode;
      const sameFormTimeEdit = (sameFormInForce || correctsEnded) && paperExpiresAt === undefined;
      if (event.type === "RECORD_LEGAL_FORM_CODE" && sameFormInForce) {
        return reject(state, event, `Form ${event.formCode} is already recorded for this person.`);
      }
      // A different form starts without a written time; the old form's time stays in its history.
      const movementWithoutWrittenTime: Movement = { ...movement };
      delete movementWithoutWrittenTime.formedAt;
      const currentPaperExpiry =
        movement.legalClock !== undefined && movement.legalForm?.dueAt === movement.legalClock.expiresAt
          ? undefined
          : movement.legalForm?.dueAt;
      // A1-5: A written form expiry cannot shorten an existing recorded expiry on the same form.
      if (
        sameFormInForce &&
        currentPaperExpiry !== undefined &&
        paperExpiresAt !== undefined &&
        paperExpiresAt < currentPaperExpiry
      ) {
        return reject(state, event, "A written form end time cannot shorten an existing recorded end time.");
      }
      const dueAt = paperExpiresAt ?? (sameFormTimeEdit ? currentPaperExpiry : undefined);
      // Audit M13b, D-189 item 9(g): editing the written time of the same form is checked against the
      // expiry it keeps, so a written time can never be moved after the typed expiry.
      if (sameFormTimeEdit) {
        const keptOrderProblem = legalFormTimeOrderProblem(writtenAt, dueAt, event.now);
        if (keptOrderProblem) return reject(state, event, `${keptOrderProblem}.`);
      }
      const updated: Movement = {
        ...movementWithoutWrittenTime,
        ...(writtenAt === undefined ? {} : { formedAt: writtenAt }),
        legalForm: {
          code: event.formCode,
          kind,
          ...(region
            ? { region: region }
            : sameFormTimeEdit && movement.legalForm?.region
              ? { region: movement.legalForm.region }
              : {}),
          ...(ageBand
            ? { ageBand: ageBand }
            : ageBand === undefined && sameFormTimeEdit && movement.legalForm?.ageBand
              ? { ageBand: movement.legalForm.ageBand }
              : {}),
          ...(dueAt === undefined ? {} : { dueAt }),
          // Gap list items 3 to 7: a same-form time edit keeps the details typed from that paper.
          ...(sameFormTimeEdit && movement.legalForm ? legalFormDetailsOf(movement.legalForm) : {}),
          ...formHistoryAfter(movement, sameFormTimeEdit, event),
        },
        legalClock: undefined,
        legalFormReceivedAt: sameFormTimeEdit ? movement.legalFormReceivedAt : undefined,
        legalFormReceivedTyped: sameFormTimeEdit ? movement.legalFormReceivedTyped : undefined,
        legalFormReceivedBy: sameFormTimeEdit ? movement.legalFormReceivedBy : undefined,
        legalFormReceivedLateReason: sameFormTimeEdit ? movement.legalFormReceivedLateReason : undefined,
        legalFormExpiryHistory:
          paperExpiresAt === undefined
            ? movement.legalFormExpiryHistory
            : [
                ...(movement.legalFormExpiryHistory ?? []),
                {
                  at: event.now,
                  ...entryRecorder(event, formDeskPlace(event.role, movement, state)),
                  dueAt: paperExpiresAt,
                  basis: "written_on_form",
                },
              ],
      };
      return replaceMovement(state, movement.id, updated);
    }

    case "RECORD_COUNTRY_EXTENSION": {
      const movement = findMovement(state, event.movementId);
      if (!movement) return reject(state, event, `no movement found for id ${event.movementId}`);
      if (movement.closure || event.paperExpiresAt === undefined || !Number.isFinite(event.paperExpiresAt))
        return reject(
          state,
          event,
          "Country extensions are recorded as a typed end time. Enter the new end time written on the country extension form.",
        );
      if (!countryExtensionEligible(movement))
        return reject(
          state,
          event,
          "A country extension requires a current Form 1A with its paper setting recorded as country.",
        );
      const next = reduceClinicalEvent(
        state,
        {
          type: "RECORD_LEGAL_FORM_EXPIRY",
          role: event.role,
          now: event.now,
          movementId: event.movementId,
          dueAt: event.paperExpiresAt,
        },
        decision,
      );
      if (next.rejections.length === state.rejections.length) {
        decision.outcome = "accepted";
        decision.reasonCode = "none";
      }
      return next;
    }

    case "RECORD_LEGAL_FORM_CONTINUATION": {
      const movement = findMovement(state, event.movementId);
      if (!movement) return reject(state, event, `no movement found for id ${event.movementId}`);
      if (movement.closure) return reject(state, event, "This record is closed, so no continuation can be added.");
      // D-128: on a ward desk only the ward that accepted the person records a continuation, not a
      // ward that was only referred them.
      if (
        event.role === "ward" &&
        (movement.acceptedUnitId === undefined || event.actingUnitId !== movement.acceptedUnitId)
      )
        return reject(state, event, "Only the ward that accepted this person can record a continuation.");
      if (
        (event.region !== undefined && !["metro", "country"].includes(event.region)) ||
        !Number.isFinite(event.startedAt) ||
        (event.paperExpiresAt !== undefined && !Number.isFinite(event.paperExpiresAt))
      ) {
        return reject(state, event, "Enter the time and end time written on the form.");
      }
      // F2: the same order check as a written form, on the continuation's start time.
      const continuationOrderProblem = legalFormTimeOrderProblem(event.startedAt, event.paperExpiresAt, event.now);
      if (continuationOrderProblem) return reject(state, event, `${continuationOrderProblem}.`);
      if (!isLegalClockFormCode(event.formCode)) {
        return reject(state, event, "That form is not a recognised legal form in this prototype");
      }
      // Audit M13d (14 Nov 2026): the picker and the engine read one list (`CONTINUATION_FORM_CODES`).
      // Ruling 6: a Form 3E is recorded as a new form on the Forms page, not as a continuation.
      if (!isContinuationFormCode(event.formCode)) {
        return reject(
          state,
          event,
          `Form ${event.formCode} is not recorded as a continuation. Record it as a new form.`,
        );
      }
      // Ruling 6: the same 3C after 3D refusal as a written form.
      if (event.formCode === "3C" && movementRefuses3C(movement)) {
        return reject(state, event, `Form 3C is refused when the person arrived on a Form 3D`);
      }
      // D-226: the same refusal after a Form 3E as a written form.
      if (refusedAfter3E(movement, event.formCode) && !after3EOverride(event)) {
        return reject(state, event, AFTER_3E_REFUSAL);
      }
      // A Form 5B continues a current Form 5A; it cannot continue one a person recorded as ended.
      if (event.formCode === "5B" && movement.legalForm?.code === "5A" && currentLegalPosition(movement).ended) {
        return reject(
          state,
          event,
          "This Form 5A is recorded as ended, so a Form 5B cannot continue it. If the end was recorded in error, correct it first.",
        );
      }
      // D-187 item 6 / D-186 item 5: a continuation with no form on file is accepted. The screen warns
      // (`followOnFormWarning` in `ward-legal-order-rules.ts`); the engine never refuses for it.
      const expiryHistory =
        event.paperExpiresAt === undefined
          ? movement.legalFormExpiryHistory
          : [
              ...(movement.legalFormExpiryHistory ?? []),
              {
                at: event.now,
                ...entryRecorder(event, formDeskPlace(event.role, movement, state)),
                dueAt: event.paperExpiresAt,
                basis: "written_on_form" as const,
              },
            ];
      // Owner ruling: a Form 5B continues a current Form 5A (one community treatment order) rather
      // than replacing it. The 5A record, `formedAt` and receipt stay; the 5B is recorded as
      // `continuedBy`, and the current end is the 5B's typed end. Nothing is computed.
      if (event.formCode === "5B" && movement.legalForm?.code === "5A") {
        // A second 5B updates the continuation; the 5A's own typed end is kept from the first.
        const { dueAt: currentDueAt, continuedBy: earlier, ...fiveA } = movement.legalForm;
        // Audit 2 E-15: the very same 5B again (same start, no new end) is refused rather than
        // rewriting its recorded times; a later or corrected 5B keeps the earlier one in
        // `earlierContinuations`.
        if (
          earlier !== undefined &&
          earlier.code === event.formCode &&
          earlier.startedAt === event.startedAt &&
          (event.paperExpiresAt ?? currentDueAt) === currentDueAt
        ) {
          return reject(state, event, "This 5B is already recorded with that start time.");
        }
        const continuedFormDueAt = earlier === undefined ? currentDueAt : earlier.continuedFormDueAt;
        const continued: Movement = {
          ...movement,
          legalForm: {
            ...fiveA,
            ...(event.paperExpiresAt === undefined ? {} : { dueAt: event.paperExpiresAt }),
            ...(earlier === undefined
              ? {}
              : { earlierContinuations: [...(fiveA.earlierContinuations ?? []), earlier] }),
            continuedBy: {
              code: event.formCode,
              startedAt: event.startedAt,
              recordedAt: event.now,
              by: event.role,
              ...(continuedFormDueAt === undefined ? {} : { continuedFormDueAt }),
            },
          },
          legalClock: undefined,
          legalFormExpiryHistory: expiryHistory,
        };
        decision.outcome = "accepted";
        decision.reasonCode = "none";
        return replaceMovement(state, movement.id, continued);
      }
      // Any other continuation replaces current paper facts while retaining the earlier expiry history.
      const updated: Movement = {
        ...movement,
        formedAt: event.startedAt,
        legalForm: {
          code: event.formCode,
          ...(event.region ? { region: event.region } : {}),
          ...(event.paperExpiresAt === undefined ? {} : { dueAt: event.paperExpiresAt }),
          ...formHistoryAfter(movement, false, event),
        },
        legalClock: undefined,
        legalFormReceivedAt: undefined,
        legalFormReceivedTyped: undefined,
        legalFormExpiryHistory: expiryHistory,
      };
      decision.outcome = "accepted";
      decision.reasonCode = "none";
      return replaceMovement(state, movement.id, updated);
    }
  }
  return state;
}

/**
 * Audit 2 E-16 (Josh, 20 Oct 2026): a new form keeps the one it replaces as history, as the CTO and
 * examinations already do. A time edit of the same form replaces nothing, so carries the list on.
 */
function formHistoryAfter(
  movement: Movement,
  sameFormTimeEdit: boolean,
  event: { now: Instant; role: WardFlowRole },
): Pick<LegalForm, "earlierForms"> {
  const current = movement.legalForm;
  if (current === undefined) return {};
  const { earlierForms = [], ...replaced } = current;
  if (sameFormTimeEdit) return earlierForms.length === 0 ? {} : { earlierForms };
  return {
    earlierForms: [
      ...earlierForms,
      {
        ...replaced,
        ...(movement.formedAt === undefined ? {} : { writtenAt: movement.formedAt }),
        ...(movement.legalFormReceivedAt === undefined ? {} : { receivedAt: movement.legalFormReceivedAt }),
        at: event.now,
        by: event.role,
      },
    ],
  };
}

/** The paper details recorded on a form (gap list items 3 to 7), and nothing else. */
function legalFormDetailsOf(form: LegalFormDetails): LegalFormDetails {
  const { madeBy, copyGiven, endedBy, consent, reviewBy } = form;
  return {
    ...(madeBy ? { madeBy } : {}),
    ...(copyGiven ? { copyGiven } : {}),
    ...(endedBy ? { endedBy } : {}),
    ...(consent ? { consent } : {}),
    ...(reviewBy === undefined ? {} : { reviewBy }),
  };
}

/** D-226: only a coordinator's listed reason records a form that is refused after a Form 3E. */
function after3EOverride(event: { role: WardFlowRole; after3EReason?: unknown }): boolean {
  return event.role === "coordinator" && isAfter3EReason(event.after3EReason);
}
