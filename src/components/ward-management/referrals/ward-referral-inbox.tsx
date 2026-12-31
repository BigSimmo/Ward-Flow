"use client";

import { withRecordedGuardian } from "@/components/ward-management/referral-risk-flags";
import { useId, useState } from "react";
import { usePathname } from "next/navigation";
import { Button, ChipGroup, FilterChip, ShowMoreRow } from "@/components/wf";
import { formatInstantWithDay } from "../ward-clock";
import { GENDER_PLACEMENT_REASONS, GENDER_PLACEMENT_REFUSAL, type GenderPlacementReason } from "../ward-change-reasons";
import { ageBandWords } from "@/components/ward-management/ward-model-vocabulary";
import { useWardFlowClock, useWardFlowSelect } from "../ward-flow-provider";
import { genderReviewNeeded, REFERRAL_DECLINE_REASONS, type ReferralDeclineReason } from "../ward-model";
import { DECLINE_REASON_LABELS, wardTransferNeedsCoordinator } from "../ward-referrals";
import { wardRouteUnitId } from "../ward-chrome-role";
import { useRouteRole } from "../ward-role-gate";
import { rolesOnlyReason } from "../ward-role-permissions";
import { urgencyTierLabel } from "../ward-priority";
import { acceptFacts, clearanceWords, referralLegalWords } from "../accept-facts";
import { AcceptFactsList } from "../accept-facts-list";
import { ReferralCorrected } from "../referral-corrected";
import { referralInboxName } from "./referral-inbox";
import { ReferralIntakeSummary } from "./referral-intake-summary";
import { ReferralAlternativesFacts } from "./referral-alternatives-facts";
import { WardInformationNeedsPicker, useMarkReferralsOpened } from "./referral-information-needs-lazy";
import { WardCommitmentControls } from "./referral-commitments-lazy";
import { useReferralDecisionUndo } from "./use-referral-decision-undo";
import { readyBedsAllPromised, readyBedsPromisedSentence } from "../ward-ready-bed-promises";
import { readyPartition } from "../ward-shared-ready";
import { useWardFormSave } from "../use-ward-form-save";
import styles from "./ward-referral-drawer.module.css";

/** Who sent a referral, in plain words (WH9: a clear way referrals arrive). */
const REFERRAL_FROM: Record<string, string> = {
  community: "a community team",
  crisis_service: "a crisis service",
  ambulance: "an ambulance crew",
  inter_hospital: "another hospital",
  ed_medical: "ED medical staff",
  gp: "a general practitioner",
  psychiatric_ward: "another ward",
};

/**
 * B1 (site review, 12 Oct 2026): the inbox answers as the route's own role. A ward route answers
 * for its own ward only (`actingUnitId`), and the coordinator answers for any ward, including the
 * D-30 transfers from another hospital and a gender placement that needs a recorded reason.
 */
export function WardReferralInbox({ unitId, embedded = false }: { unitId: string; embedded?: boolean }) {
  const { wardReferralInbox, resolvePatientIdentity, dispatch, rejections, units, movements, admissions, bedReleases } =
    useWardFlowSelect(
      "wardReferralInbox",
      "resolvePatientIdentity",
      "dispatch",
      "rejections",
      "units",
      "movements",
      "admissions",
      "bedReleases",
    );
  const now = useWardFlowClock();
  const routeRole = useRouteRole();
  const pathname = usePathname() ?? "";
  const isCoordinator = routeRole === "coordinator";
  const actingUnitId = routeRole === "ward" ? wardRouteUnitId(pathname) : undefined;
  const thisUnit = units.find((unit) => unit.id === unitId);
  const unitName = thisUnit?.name ?? "This ward";
  // Mirrors the reducer's own `answerableBy` and acting-unit checks: only this ward or the
  // coordinator answers a ward referral.
  const roleRefusal =
    isCoordinator || (routeRole === "ward" && actingUnitId === unitId)
      ? undefined
      : routeRole === "ward"
        ? `${unitName} or coordinator only`
        : rolesOnlyReason(["ward", "coordinator"]);
  const [genderReasons, setGenderReasons] = useState<Record<string, GenderPlacementReason | "">>({});
  const [genderChecked, setGenderChecked] = useState<Record<string, boolean>>({});
  const [localNote, setLocalNote] = useState<{ id: string; text: string } | null>(null);
  const [attempt, setAttempt] = useState<{ id: string; count: number } | null>(null);
  const newestRejection = attempt && rejections.length > attempt.count ? rejections.at(-1) : undefined;
  const lastError = newestRejection?.movementId === attempt?.id ? newestRejection?.reason : null;
  const entries = wardReferralInbox?.(unitId) ?? [];
  // This ward's own yeses, from its own entries: a ward screen never reads the full referral list (FD-23).
  const acceptedReferralIds = entries
    .filter((entry) => entry.state === "accepted" && entry.withdrawnAt === undefined)
    .map((entry) => entry.id);
  const [reasons, setReasons] = useState<Record<string, ReferralDeclineReason | "">>({});
  // A ward undoes its own decision by naming itself (UNDO_REFERRAL_DECISION, v10 pass 2).
  const watchDecision = useReferralDecisionUndo(routeRole, isCoordinator ? undefined : unitId);
  // Audit row P053: one answer saves at a time. While it is in flight (or held for the status bar's
  // Retry, which re-sends the same command id) every answer is unavailable, so a second press never
  // sends the decision again under a new command id.
  const save = useWardFormSave(`ward-referral-inbox-${unitId}`);
  const answer = (referralId: string, title: string, event: Parameters<typeof dispatch>[0], who?: string) => {
    setAttempt({ id: referralId, count: rejections.length });
    save.submit(
      () => {
        const completion = dispatch(event);
        watchDecision(referralId, title, completion, who);
        return completion;
      },
      () => undefined,
    );
  };
  const decisionBase = {
    role: routeRole,
    now,
    destinationKind: "psychiatric_ward" as const,
    unitId,
    ...(isCoordinator || actingUnitId === undefined ? {} : { actingUnitId }),
  };
  // H-0893 (Josh, 27 Oct 2026): referrals still waiting for this ward's answer stay on top, and
  // the answered ones fold into one "Show N answered" line, so the ward itself is not pushed down.
  const [showAnswered, setShowAnswered] = useState(false);
  const answeredListId = useId();
  useMarkReferralsOpened(entries, unitId, actingUnitId);
  if (!entries.length) return null;
  const isWaiting = (entry: (typeof entries)[number]) => entry.state === "queued" && entry.withdrawnAt === undefined;
  const waiting = entries.filter(isWaiting);
  const answered = entries.filter((entry) => !isWaiting(entry));
  const renderEntry = (entry: (typeof entries)[number]) => {
    const patient = resolvePatientIdentity({ patientId: entry.patientId });
    const who = referralInboxName(entry, patient.displayName);
    const live = entry.state === "queued" && entry.withdrawnAt === undefined;
    const coordinatorAccepts = wardTransferNeedsCoordinator(entry, unitId, units);
    // The inbox entry is ward-scoped and carries no earlier coordinator placement record, so a
    // gender or sex other than female or male is treated as still needing one here.
    const needsGenderPlacement = genderReviewNeeded(entry.destination.gender, entry.destination.sex);
    // Why Accept is greyed for this route, if it is. The coordinator is never refused.
    const acceptRefusal = isCoordinator
      ? undefined
      : (roleRefusal ??
        (coordinatorAccepts
          ? "Coordinator accepts transfers from another hospital"
          : needsGenderPlacement
            ? GENDER_PLACEMENT_REFUSAL
            : undefined));
    // Audit 2 E-07: say when this ward's Ready beds are already promised. Refuses nothing.
    const promised =
      live && thisUnit
        ? readyBedsAllPromised(
            { movements, acceptedReferralIds },
            thisUnit,
            { referralId: entry.id },
            readyPartition(thisUnit, admissions, bedReleases, [...movements, ...entries], { referralId: entry.id }),
          )
        : undefined;
    const genderReason = genderReasons[entry.id] ?? "";
    const genderTicked = genderChecked[entry.id] === true;
    return (
      <article className={styles.refCard} key={entry.id}>
        <h3 className={styles.refCardTitle}>
          {referralInboxName(entry, patient.displayName)} · {patient.umrn} · {entry.id}
        </h3>
        <p className={styles.refCardSubtitle} data-state={entry.withdrawnAt === undefined ? entry.state : "withdrawn"}>
          {entry.withdrawnAt !== undefined
            ? "Withdrawn by referrer"
            : entry.waitlistedAt !== undefined && live
              ? "On waiting list"
              : entry.state === "cancelled"
                ? "Cancelled — accepted elsewhere"
                : entry.state === "queued"
                  ? "Awaiting review"
                  : entry.state === "accepted"
                    ? "Accepted"
                    : `Declined · ${entry.declineReason ? DECLINE_REASON_LABELS[entry.declineReason as ReferralDeclineReason] : "Reason not recorded"}`}
        </p>
        {/* WH9 (3 Nov 2026): where the referral came from and when, so the way in is plain. */}
        <p className={styles.refCardSubtitle} data-testid={`ward-referral-inbox-from-${entry.id}`}>
          {`Sent by ${
            entry.originUnitId !== undefined
              ? (units.find((unit) => unit.id === entry.originUnitId)?.name ?? REFERRAL_FROM.psychiatric_ward)
              : (REFERRAL_FROM[entry.source] ?? entry.source)
          } · ${formatInstantWithDay(entry.raisedAt, now)}`}
        </p>
        {/* #836: a blank Patient story is named as that field, and points to the reason when there is one. */}
        <p className={styles.patientStory} data-testid="ward-referral-inbox-story">
          {entry.history.trim() ||
            (entry.intake?.reasonForReferral?.trim()
              ? "Patient story not recorded. The reason for referral is below."
              : "Patient story not recorded")}
        </p>
        <ReferralCorrected corrections={entry.corrections} now={now} className={styles.patientStory} />
        {/* Clinical sitting 26 Dec 2026, Q4: who this is and the five accept facts, before one-press Accept. */}
        {live ? (
          <>
            <p className={styles.refCardSubtitle} data-testid={`ward-referral-inbox-needs-${entry.id}`}>
              {[
                entry.ageBand && ageBandWords(entry.ageBand),
                entry.destination.sex,
                urgencyTierLabel(entry.urgency),
                entry.destination.secureBedNeeded ? "Locked bed needed" : undefined,
                entry.destination.highAcuityNursingNeeded ? "High acuity" : undefined,
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
            <AcceptFactsList
              boxed
              testId={`ward-referral-inbox-facts-${entry.id}`}
              facts={acceptFacts({
                dateOfBirth: patient.patient?.dateOfBirth,
                legal: referralLegalWords(entry.intake?.legalStatus),
                risk: entry.intake
                  ? {
                      flags: withRecordedGuardian(entry.intake.riskFlags, patient.patient) ?? [],
                      noKnownRisks: entry.intake.noKnownRisks,
                    }
                  : undefined,
                clearance: clearanceWords(entry.medicalClearance, entry.intake?.medicalClearance),
              })}
            />
          </>
        ) : null}
        <ReferralIntakeSummary intake={entry.intake} />
        <ReferralAlternativesFacts list={entry.alternativesConsidered} />
        {/* Finding 80: a refused answer shows on the card that was answered, not atop the inbox. */}
        {lastError && attempt?.id === entry.id ? (
          <p className={styles.flowError} role="alert" data-testid={`ward-referral-inbox-refusal-${entry.id}`}>
            {lastError}
          </p>
        ) : null}
        {live && (
          <div className={styles.answerOptions}>
            {isCoordinator && needsGenderPlacement ? (
              <>
                <p className={styles.refCardSubtitle}>Check with the ward first. A single room is preferred.</p>
                {/* Kit choices, never a browser drop-down (WH10 sweep, 3 Nov 2026). */}
                <ChipGroup label="Placement reason" className={styles.flowField}>
                  {GENDER_PLACEMENT_REASONS.map((reason) => (
                    <FilterChip
                      key={reason}
                      pressed={genderReason === reason}
                      onPressedChange={(on) =>
                        setGenderReasons((current) => ({ ...current, [entry.id]: on ? reason : "" }))
                      }
                    >
                      {reason}
                    </FilterChip>
                  ))}
                </ChipGroup>
                <label className={styles.flowField}>
                  <input
                    type="checkbox"
                    checked={genderTicked}
                    onChange={(event) =>
                      setGenderChecked((current) => ({ ...current, [entry.id]: event.target.checked }))
                    }
                  />
                  I have checked this placement with the ward
                </label>
              </>
            ) : null}
            {/* Simplification 26 Nov 2026 (Referrals plan): the direct one-tap answers are the kit's
                secondary buttons, each saying why when it is unavailable. */}
            <Button
              variant="sec"
              size="sm"
              disabledReason={acceptRefusal}
              aria-disabled={save.pending ? "true" : undefined}
              data-testid={`ward-referral-inbox-accept-${entry.id}`}
              onClick={() => {
                if (save.pending) return;
                if (isCoordinator && needsGenderPlacement && (genderReason === "" || !genderTicked)) {
                  setLocalNote({ id: entry.id, text: "Choose a placement reason and tick the ward check first." });
                  return;
                }
                setLocalNote(null);
                answer(
                  entry.id,
                  "Referral accepted",
                  {
                    type: "ACCEPT_REFERRAL",
                    ...decisionBase,
                    referralId: entry.id,
                    ...(isCoordinator && needsGenderPlacement && genderReason !== ""
                      ? { genderPlacementReason: genderReason, genderPlacementChecked: true as const }
                      : {}),
                  },
                  who,
                );
              }}
            >
              Accept
            </Button>
            {promised ? (
              <p
                className={styles.flowError}
                role="status"
                data-testid={`ward-referral-inbox-ready-promised-${entry.id}`}
              >
                {readyBedsPromisedSentence(unitName, promised)}
              </p>
            ) : null}
            {localNote?.id === entry.id ? (
              <p className={styles.flowError} role="status">
                {localNote.text}
              </p>
            ) : null}
            <Button
              variant="sec"
              size="sm"
              disabledReason={roleRefusal}
              aria-disabled={save.pending ? "true" : undefined}
              onClick={() => {
                if (save.pending) return;
                answer(
                  entry.id,
                  "Referral put on the waiting list",
                  {
                    type: "DECLINE_REFERRAL",
                    ...decisionBase,
                    referralId: entry.id,
                    reason: "no_suitable_bed",
                    waitlist: true,
                  },
                  who,
                );
              }}
            >
              Waiting list
            </Button>
            {/* MOCK-UP FLOW-7: the decline reasons get their own labelled row under the answers. */}
            <div className={styles.inboxDecline}>
              <p id={`decline-label-${entry.id}`} className={styles.inboxDeclineLabel}>
                Decline reason
              </p>
              <ChipGroup label="Decline reason" labelledBy={`decline-label-${entry.id}`}>
                {REFERRAL_DECLINE_REASONS.map((reason) => (
                  <FilterChip
                    key={reason}
                    pressed={reasons[entry.id] === reason}
                    onPressedChange={(on) => setReasons((current) => ({ ...current, [entry.id]: on ? reason : "" }))}
                  >
                    {DECLINE_REASON_LABELS[reason]}
                  </FilterChip>
                ))}
              </ChipGroup>
              {(() => {
                const declineRefusal = roleRefusal ?? (!reasons[entry.id] ? "Choose a decline reason" : undefined);
                return (
                  <Button
                    variant="pri"
                    size="sm"
                    disabledReason={declineRefusal}
                    aria-disabled={save.pending ? "true" : undefined}
                    onClick={() => {
                      const reason = reasons[entry.id];
                      if (!reason || save.pending) return;
                      // F-109 (A14-18): this ward declined; the referral's other destinations may still be waiting.
                      answer(
                        entry.id,
                        `${unitName} declined`,
                        {
                          type: "DECLINE_REFERRAL",
                          ...decisionBase,
                          referralId: entry.id,
                          reason,
                        },
                        who,
                      );
                    }}
                  >
                    Decline referral
                  </Button>
                );
              })()}
            </div>
          </div>
        )}
        {live ? (
          <WardInformationNeedsPicker entry={entry} unitId={unitId} actingUnitId={actingUnitId} refusal={roleRefusal} />
        ) : null}
        {/* Closing-the-loop package A: the ward acknowledges and promises an answer by a time. */}
        {live ? (
          <WardCommitmentControls entry={entry} unitId={unitId} actingUnitId={actingUnitId} refusal={roleRefusal} />
        ) : null}
      </article>
    );
  };
  return (
    // `embedded`: the ward page's Referrals tab (WH7) already gives the card and its heading.
    <section
      className={embedded ? styles.inboxList : styles.refCard}
      aria-label="Ward referral inbox"
      data-leave-form=""
    >
      {embedded ? null : <h2 className={styles.refCardTitle}>Referral inbox · {waiting.length} waiting</h2>}
      {waiting.map(renderEntry)}
      {/* Simplification 26 Nov 2026 (perfection): the kit's one Show more row, not a hand-made chip. */}
      {answered.length > 0 && (
        <ShowMoreRow
          expanded={showAnswered}
          controls={answeredListId}
          onClick={() => setShowAnswered((shown) => !shown)}
        >
          {showAnswered ? `Hide ${answered.length} answered` : `Show ${answered.length} answered`}
        </ShowMoreRow>
      )}
      {answered.length > 0 && (
        <div id={answeredListId} className={styles.inboxList} hidden={!showAnswered}>
          {showAnswered ? answered.map(renderEntry) : null}
        </div>
      )}
    </section>
  );
}
