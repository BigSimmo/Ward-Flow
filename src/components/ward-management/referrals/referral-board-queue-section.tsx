"use client";

import { holdLiveRowPress } from "../ward-live-row-press";
import { usePatientNameDisplay } from "@/components/ward-management/settings/discreet-names";
import { useSharedReadyLookup } from "@/components/ward-management/use-shared-ready";
import { type Instant } from "@/components/ward-management/ward-clock";
import { ORIGIN_NOT_RECORDED, type Movement, type Referral, type Unit } from "@/components/ward-management/ward-model";
import { resolveSubjectPatient } from "@/components/ward-management/ward-patient-resolver";
import type { Patient } from "@/components/ward-management/ward-patients";
import { patientAgeText } from "@/components/ward-management/ward-patients";
import { urgencyTierLabel } from "@/components/ward-management/ward-priority";
import { createReadmissionIndex, referralReadmissionFlag } from "@/components/ward-management/ward-readmission";
import { ReadmissionFlag } from "@/components/ward-management/ward-readmission-flag";
import {
  COORDINATOR_TO_PLACE,
  SEX_NOT_HELD,
  acceptedAddressing,
  awaitsCoordinatorPlacement,
  referralPersonFactsStatingSex,
} from "@/components/ward-management/ward-referrals";
import { useSenderPresentation } from "@/components/ward-management/ward-sender-presentation";
import { siteByCode } from "@/components/ward-management/ward-sites";
import { Button, Count, RowChevron, StatusGlyph, TierTile, Timer, cx, listRowClasses } from "@/components/wf";
import { useMemo } from "react";
import {
  ALL_ASKED_DECLINED_TAG,
  GENDER_REVIEW_FLAG,
  QUEUED_REFUSED_LEAD,
  referralAllWardsDeclined,
  referralDueAt,
  referralNeedsGenderReview,
} from "./referral-board-model";
import {
  REFERRAL_SOURCE_WORDS,
  WaitCell,
  askingForShort,
  declineReasonWords,
  isOverdue,
  readyUnitCount,
  staleOnlyUnitCount,
  wardArm,
} from "./referral-board-parts";
import a from "./referral-board.module.css";
import { communityRowLine, useCommunityTeamDesk } from "./referral-community-desk";
import { openInformationNeeds } from "./referral-information-needs";
import {
  ReferralNoReplyFlag,
  ReferralNotOpenedTag,
  ReferralOpenedLine,
  useOpenedLineShown,
} from "./referral-no-reply-flag";
import { referralFollowUpLine } from "./referral-owner-and-calls-model";
import redesign from "./referral-page.module.css";
import { personLine } from "./referral-panel-parts";
import { getReferralPriority, referralPriorityLabel } from "./referral-priority";
import { ReferralQueueCards, ReferralQueueTable } from "./referral-queue-layouts";
import { referralWaitLine } from "./referral-wait";
import { destinationWords, refusalLines } from "./referral-ward-names";
import styles from "./referrals.module.css";

const MS_PER_MINUTE = 60_000;

/** The referral's due time as a countdown, or how far past it is, from the shared Timer. */
function DueTimer({ dueAt, now }: { dueAt: Instant; now: Instant }) {
  const timer = <Timer at={dueAt * MS_PER_MINUTE} now={now * MS_PER_MINUTE} wholeMinutes direction="in" hideFlagWord />;
  return dueAt > now ? (
    <span className={styles.v6Due}>due {timer}</span>
  ) : (
    <span className={styles.v6Due}>{timer}</span>
  );
}

export function QueuedSection({
  progressUnavailable = false,
  queued,
  allReferrals = queued,
  now,
  selectedId,
  onSelect,
  units = [],
  movements = [],
  patients = [],
  readmissionIndex,
  isHighlighted = () => false,
  isDimmed = () => false,
  searchMiss = false,
  filterMiss = false,
  dayZero,
}: {
  /** WF-03: the board's calendar day zero, so each row can show the person's age beside the UMRN. */
  dayZero?: Date;
  progressUnavailable?: boolean;
  queued: Referral[];
  /** The phone's chip filter, not the search, narrowed the queue to nothing. */
  filterMiss?: boolean;
  /** The search narrowed an open queue to nothing: say so rather than "no referral is queued". */
  searchMiss?: boolean;
  /** Every referral, not just the queue: a prior stay links to its person through its own referral. */
  allReferrals?: Referral[];
  now: Instant;
  selectedId: string | undefined;
  onSelect: (referralId: string) => void;
  units?: Unit[];
  movements?: Movement[];
  patients?: Patient[];
  readmissionIndex: ReturnType<typeof createReadmissionIndex>;
  isHighlighted?: (referral: Referral) => boolean;
  /** v10: a highlight dims the rows it does not match (`data-dim`); every row stays in place. */
  isDimmed?: (referral: Referral) => boolean;
}) {
  // H7 (D-210 (Josh, 14 Nov 2026)): the Fit column reads the shared Ready, as the Place tab does.
  const readyLookup = useSharedReadyLookup();
  // Item 111 review fix: when the grey "Opened by the ward" line shows, the chip drops ", opened".
  const openedLineShown = useOpenedLineShown();
  const queuedResolverState = useMemo(
    () => ({ patients, referrals: allReferrals, movements }),
    [patients, allReferrals, movements],
  );
  // V3-2: the first overdue referral, found once rather than rescanned for every row.
  const firstOverdueId = queued.find((other) => isOverdue(other, now))?.id;
  // Audit PS-07: each card's open bed request, looked up once rather than scanned per card.
  const openMovementByReferral = useMemo(() => {
    const byReferral = new Map<string, Movement>();
    for (const movement of movements)
      if (movement.referralId && !movement.closure && !byReferral.has(movement.referralId))
        byReferral.set(movement.referralId, movement);
    return byReferral;
  }, [movements]);
  // A2-20: initials plus UMRN on a phone when Discreet names is on.
  const nameFor = usePatientNameDisplay();
  const sender = useSenderPresentation();
  const community = useCommunityTeamDesk();
  return (
    <section className={styles.v6Section} data-testid="ward-referral-board-queued">
      <h2 className="sr-only">
        {community ? "Waiting" : "To decide"} <Count n={queued.length} />
      </h2>
      {queued.length === 0 ? (
        <p className={styles.v6Empty} data-testid="ward-referral-board-queued-empty">
          {progressUnavailable
            ? "Referral progress unavailable."
            : searchMiss
              ? filterMiss
                ? "No queued referral matches this chip."
                : "No queued referral matches the search."
              : community
                ? "No referrals waiting. Answered ones are under History."
                : "No referrals queued."}
        </p>
      ) : (
        <>
          <ReferralQueueTable>
            <colgroup>
              <col className={a.colTier} />
              <col className={a.colPatient} />
              <col className={a.colWait} />
              <col className={a.colFrom} />
              {/* Audit three #58: Needs sits inside Asking for as quiet tags, so one column fewer. */}
              <col className={cx(a.colAsk, redesign.colAskNeeds)} />
              <col className={a.colFit} />
              {/* V3-2 (13 Dec 2026 audit): the row's one action, as Home's Needs you list has it. */}
              <col className={listRowClasses.colAction} />
            </colgroup>
            <thead>
              <tr>
                <th scope="col">Tier</th>
                <th scope="col">Patient</th>
                <th scope="col" className={a.numHead}>
                  Since referral
                </th>
                <th scope="col">From</th>
                <th scope="col">Asking for</th>
                <th scope="col" className={a.numHead}>
                  Wards that fit
                </th>
                <th scope="col">
                  <span className="sr-only">Action</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {queued.map((referral) => {
                const patientInfo = resolveSubjectPatient(referral, queuedResolverState);
                const summary = sender.referralFor(referral);
                const refusals = summary === undefined ? refusalLines(referral, units) : [];
                const sendingHospital =
                  siteByCode(referral.originSiteCode)?.name ?? referral.originSiteCode ?? ORIGIN_NOT_RECORDED;
                const selected = referral.id === selectedId;
                const priority = getReferralPriority(referral, now);
                const ready = summary === undefined ? readyUnitCount(referral, units, now, readyLookup) : undefined;
                const staleOnly = ready === 0 ? staleOnlyUnitCount(referral, units, now, readyLookup) : 0;
                const ward = wardArm(referral)?.destination;
                // Redesign (Josh, 30 Oct 2026): short words, not icons alone; "Locked" is the app's word (F-24).
                const needs = [
                  ward?.secureBedNeeded ? { word: "Locked", label: "Locked bed requested" } : undefined,
                  ward?.involuntaryBedNeeded ? { word: "Involuntary", label: "Involuntary bed requested" } : undefined,
                  ward?.highAcuityNursingNeeded
                    ? { word: "High acuity", label: "High acuity nursing requested" }
                    : undefined,
                  referral.transportNeeded ? { word: "Transport", label: "Transport requested" } : undefined,
                ].filter((need): need is { word: string; label: string } => need !== undefined);
                // V3-2: only the first overdue row's Decide is filled; every other row is outline.
                const firstOverdue = referral.id === firstOverdueId;
                const shownName = nameFor(patientInfo.formalName, patientInfo.umrn);

                return (
                  <tr
                    key={referral.id}
                    className={cx(a.row, selected && a.rowOn)}
                    data-testid={`ward-referral-board-row-${referral.id}`}
                    data-referral-id={referral.id}
                    data-highlighted={isHighlighted(referral) ? "true" : undefined}
                    data-dim={isDimmed(referral) ? "true" : undefined}
                    data-overdue={isOverdue(referral, now) ? "true" : undefined}
                    onClick={() => onSelect(referral.id)}
                  >
                    <td>
                      <span
                        className={a.tier}
                        data-priority={priority}
                        data-testid={`ward-referral-board-priority-${referral.id}`}
                        title={`${urgencyTierLabel(referral.urgency)} · ${referralPriorityLabel(priority)}`}
                      >
                        <span aria-hidden="true">
                          <TierTile tier={referral.urgency} />
                        </span>
                        <span className="sr-only">
                          {urgencyTierLabel(referral.urgency)}, {referralPriorityLabel(priority)}
                        </span>
                      </span>
                    </td>
                    <td>
                      <span className={a.who}>
                        <button
                          type="button"
                          className={a.rowSelect}
                          data-testid={`ward-referral-board-select-${referral.id}`}
                          aria-pressed={selected}
                          // K8: the name is cut to one line, so the title keeps the whole of it.
                          title={nameFor(patientInfo.formalName, patientInfo.umrn)}
                          onPointerDown={holdLiveRowPress}
                          onClick={(event) => {
                            event.stopPropagation();
                            onSelect(referral.id);
                          }}
                        >
                          {nameFor(patientInfo.formalName, patientInfo.umrn)}
                        </button>
                        <span className={a.sub}>
                          <span className={a.mono}>{patientInfo.umrn}</span>
                          {patientAgeText(patientInfo.patient, dayZero, now)} · {personLine(referral)}
                        </span>
                      </span>
                      <ReadmissionFlag
                        flag={referralReadmissionFlag(referral, readmissionIndex)}
                        testId={`ward-referral-board-readmission-${referral.id}`}
                      />
                      {referralNeedsGenderReview(referral) ? (
                        <span className={a.rowNote} data-testid={`ward-referral-board-review-${referral.id}`}>
                          <StatusGlyph tone="warning" size={8} /> {GENDER_REVIEW_FLAG}
                        </span>
                      ) : null}
                      {/* FE-37 (D-686): sent by the team or asked of it, and who it waits on. */}
                      {community ? (
                        <span className={a.rowNote} data-testid={`ward-referral-board-waits-on-${referral.id}`}>
                          {communityRowLine(referral, community, units)}
                        </span>
                      ) : null}
                      {/* Fix plan item 4: who is chasing it and when it was last rung about. */}
                      {referralFollowUpLine(referral, now) ? (
                        <span className={a.rowNote} data-testid={`ward-referral-board-follow-up-${referral.id}`}>
                          {referralFollowUpLine(referral, now)}
                        </span>
                      ) : null}
                      <ReferralNoReplyFlag
                        referral={referral}
                        now={now}
                        className={a.rowNote}
                        testId={`ward-referral-board-no-reply-${referral.id}`}
                      />
                      <ReferralNotOpenedTag
                        referral={referral}
                        now={now}
                        className={a.rowNote}
                        testId={`ward-referral-board-not-opened-${referral.id}`}
                      />
                      {/* Item 111: the quiet receipt that a ward has opened it. */}
                      <ReferralOpenedLine
                        referral={referral}
                        now={now}
                        className={a.rowNote}
                        testId={`ward-referral-board-opened-${referral.id}`}
                      />
                    </td>
                    <td className={a.numCell} data-testid={`ward-referral-board-wait-${referral.id}`}>
                      <span className="sr-only">{referralWaitLine(referral, now)}</span>
                      <span aria-hidden="true">
                        <WaitCell referral={referral} now={now} />
                      </span>
                    </td>
                    <td data-testid={`ward-referral-board-hospital-${referral.id}`}>
                      <span className={a.who}>
                        {/* Audit 11 Oct 2026: the site code, as phone shows, so names and figures are not cut. */}
                        <span
                          className={cx(a.truncate, a.mono)}
                          title={`${sendingHospital}, ${REFERRAL_SOURCE_WORDS[referral.source]}`}
                        >
                          <span aria-hidden="true">{referral.originSiteCode ?? ORIGIN_NOT_RECORDED}</span>
                          <span className="sr-only">{sendingHospital}</span>
                        </span>
                        <span className={cx(a.sub, a.fromSource)}>{REFERRAL_SOURCE_WORDS[referral.source]}</span>
                      </span>
                    </td>
                    <td>
                      <span className={a.arms}>
                        {(summary === undefined
                          ? referralAllWardsDeclined(referral)
                            ? [{ words: ALL_ASKED_DECLINED_TAG, refused: true, titles: refusals }]
                            : armChips(referral, units, openedLineShown)
                          : [{ words: "Awaiting answer", refused: false, titles: [] }]
                        ).map(({ words, refused, titles }) => (
                          <span
                            key={words}
                            className={cx(a.arm, refused && a.armNo)}
                            title={titles.join("\n")}
                            data-all-declined={words === ALL_ASKED_DECLINED_TAG ? "true" : undefined}
                          >
                            {/* Polish: an open destination is a worded tag; only a refused one keeps its glyph. */}
                            {refused ? <StatusGlyph tone="closed" size={9} /> : null}
                            {words}
                          </span>
                        ))}
                        {/* V3-1 (13 Dec 2026 audit): the needs follow the asks on the same wrapping line, so
                            the row never stacks to 100 px. Each keeps its outlined tag (Note 11, Josh 9 Nov
                            2026; second visual review, 13 Dec 2026). */}
                        {needs.map((need) => (
                          <span key={need.label} className={a.needTag} title={need.label}>
                            <span aria-hidden="true">{need.word}</span>
                            <span className="sr-only">{need.label}</span>
                          </span>
                        ))}
                      </span>

                      {refusals.length > 0 ? (
                        <span className="sr-only" data-testid={`ward-referral-board-refusals-${referral.id}`}>
                          {`${QUEUED_REFUSED_LEAD} — ${refusals.join(" · ")}`}
                        </span>
                      ) : null}
                    </td>
                    <td className={a.numCell}>
                      {ready === undefined ? (
                        <span
                          className={a.none}
                          title={
                            summary !== undefined
                              ? "Destination details are restricted"
                              : referralAllWardsDeclined(referral)
                                ? "Every ward asked has declined"
                                : "No ward bed asked for"
                          }
                        >
                          {summary !== undefined
                            ? "Restricted"
                            : referralAllWardsDeclined(referral)
                              ? "None left"
                              : "No bed needed"}
                        </span>
                      ) : (
                        <span className={a.fit} data-zero={ready === 0 ? "true" : undefined}>
                          {/* Redesign (Josh, 30 Oct 2026): the figure counts wards, so it says so. */}
                          <b>{ready}</b> {ready === 1 ? "ward" : "wards"}
                          {ready === 0 && staleOnly > 0 ? (
                            <span
                              className={a.sub}
                              data-testid={`ward-referral-board-fit-stale-${referral.id}`}
                              title={`${staleOnly} ${staleOnly === 1 ? "ward fits" : "wards fit"} on every check but their bed count was last confirmed too long ago. Ask the ward to confirm beds.`}
                            >
                              {` · ${staleOnly} need bed check`}
                            </span>
                          ) : null}
                        </span>
                      )}
                    </td>
                    <td>
                      <span className={listRowClasses.actionCell}>
                        <Button
                          size="sm"
                          variant={firstOverdue && !community ? "pri" : "sec"}
                          data-testid={`ward-referral-board-decide-${referral.id}`}
                          aria-label={community ? `Open ${shownName}` : `Decide for ${shownName}`}
                          onPointerDown={holdLiveRowPress}
                          onClick={(event) => {
                            event.stopPropagation();
                            onSelect(referral.id);
                          }}
                        >
                          {community ? "Open" : "Decide"}
                        </Button>
                        <RowChevron />
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </ReferralQueueTable>

          <ReferralQueueCards>
            {queued.map((referral) => {
              const patientInfo = resolveSubjectPatient(referral, queuedResolverState);
              const summary = sender.referralFor(referral);
              const refusals = summary === undefined ? refusalLines(referral, units) : [];
              const accepted =
                summary === undefined || summary?.state === "accepted" ? acceptedAddressing(referral) : undefined;
              const linkedMovement = summary === undefined ? openMovementByReferral.get(referral.id) : undefined;
              const unitId = accepted?.acceptedUnitId ?? linkedMovement?.acceptedUnitId;
              const assignedUnit = unitId ? units.find((u) => u.id === unitId) : undefined;
              const selected = referral.id === selectedId;
              const dueAt = referralDueAt(referral, now);
              const cardWait = referralWaitLine(referral, now);
              const cardWard = wardArm(referral)?.destination;
              const cardNeeds = [
                cardWard?.secureBedNeeded,
                cardWard?.involuntaryBedNeeded,
                cardWard?.highAcuityNursingNeeded,
                referral.transportNeeded,
              ].filter(Boolean).length;

              return (
                <li
                  key={referral.id}
                  className={cx(a.card, selected && a.cardOn)}
                  data-highlighted={isHighlighted(referral) ? "true" : undefined}
                  data-dim={isDimmed(referral) ? "true" : undefined}
                  data-overdue={isOverdue(referral, now) ? "true" : undefined}
                >
                  <button
                    type="button"
                    className={a.cardButton}
                    data-testid={`ward-referral-board-card-select-${referral.id}`}
                    aria-pressed={selected}
                    onPointerDown={holdLiveRowPress}
                    onClick={() => onSelect(referral.id)}
                  >
                    <span
                      className={a.cardTier}
                      data-tier={referral.urgency}
                      data-testid={`ward-referral-board-card-tier-${referral.id}`}
                      title={urgencyTierLabel(referral.urgency)}
                    >
                      <TierTile tier={referral.urgency} />
                    </span>
                    <span className={a.cardMain}>
                      <span className={a.cardName}>
                        <strong className={a.cardNameText} title={nameFor(patientInfo.formalName, patientInfo.umrn)}>
                          {nameFor(patientInfo.formalName, patientInfo.umrn)}
                        </strong>
                        <ReadmissionFlag
                          flag={referralReadmissionFlag(referral, readmissionIndex)}
                          expandable={false}
                          testId={`ward-referral-board-card-readmission-${referral.id}`}
                        />
                      </span>
                      <span className={a.cardRoute}>
                        <b>{referral.originSiteCode ?? ORIGIN_NOT_RECORDED}</b>
                        {summary === undefined && referralAllWardsDeclined(referral) ? (
                          // V3-8: the same words as the desk row, never "to Nothing open".
                          <>
                            {" · "}
                            <span
                              className={a.cardRouteDeclined}
                              data-testid={`ward-referral-board-card-all-declined-${referral.id}`}
                            >
                              {ALL_ASKED_DECLINED_TAG}
                            </span>
                          </>
                        ) : (
                          <> to {summary === undefined ? askingForShort(referral) : "Awaiting answer"}</>
                        )}
                      </span>
                      {/* v10 phone row: age band and sex, then how many bed needs, never the region. */}
                      <span className={a.cardFacts} data-testid={`ward-referral-board-card-service-${referral.id}`}>
                        {[
                          ...referralPersonFactsStatingSex(referral)
                            .slice(0, 2)
                            .filter((fact) => fact !== SEX_NOT_HELD),
                          ...(cardNeeds > 0 ? [`${cardNeeds} ${cardNeeds === 1 ? "need" : "needs"}`] : []),
                        ].join(" · ")}
                        {assignedUnit ? ` · Bed at ${assignedUnit.name}` : ""}
                      </span>
                    </span>
                    <span className={a.cardClock}>
                      <span className={a.cardWait} data-testid={`ward-referral-board-card-wait-${referral.id}`}>
                        {cardWait.endsWith(" waiting") ? (
                          <>
                            {cardWait.slice(0, -" waiting".length)}
                            <span className="sr-only"> waiting</span>
                          </>
                        ) : (
                          cardWait
                        )}
                      </span>
                      {dueAt !== undefined ? <DueTimer dueAt={dueAt} now={now} /> : null}
                    </span>
                  </button>
                  {referralAllWardsDeclined(referral) && summary !== undefined ? (
                    <span className={a.cardNote}>{ALL_ASKED_DECLINED_TAG}</span>
                  ) : null}
                  {/* Audit four 48: said once on the phone row ("Declined by 3 wards"); the reasons open in the drawer.
                      When every asked ward declined, the tag above already says so. */}
                  {refusals.length > 0 && !referralAllWardsDeclined(referral) ? (
                    <span className={a.cardNote} data-testid={`ward-referral-board-card-refusals-${referral.id}`}>
                      {`Declined by ${refusals.length} ${refusals.length === 1 ? "ward" : "wards"}`}
                    </span>
                  ) : null}
                  {referralNeedsGenderReview(referral) ? (
                    <span className={a.cardNote} data-testid={`ward-referral-board-card-review-${referral.id}`}>
                      {GENDER_REVIEW_FLAG}
                    </span>
                  ) : null}
                  {community ? (
                    <span className={a.cardNote} data-testid={`ward-referral-board-card-waits-on-${referral.id}`}>
                      {communityRowLine(referral, community, units)}
                    </span>
                  ) : null}
                  {referralFollowUpLine(referral, now) ? (
                    <span className={a.cardNote} data-testid={`ward-referral-board-card-follow-up-${referral.id}`}>
                      {referralFollowUpLine(referral, now)}
                    </span>
                  ) : null}
                  <ReferralNoReplyFlag
                    referral={referral}
                    now={now}
                    className={a.cardNote}
                    testId={`ward-referral-board-card-no-reply-${referral.id}`}
                  />
                  <ReferralNotOpenedTag
                    referral={referral}
                    now={now}
                    className={a.cardNote}
                    testId={`ward-referral-board-card-not-opened-${referral.id}`}
                  />
                  <ReferralOpenedLine
                    referral={referral}
                    now={now}
                    className={a.cardNote}
                    testId={`ward-referral-board-card-opened-${referral.id}`}
                  />
                </li>
              );
            })}
          </ReferralQueueCards>
        </>
      )}
    </section>
  );
}

const SHORT_KIND: Record<Referral["destinations"][number]["destination"]["kind"], string> = {
  psychiatric_ward: "Ward bed",
  emergency_department: "ED review",
  community_team: "Community",
};

/** One chip per distinct need, so three wards asked read "Ward bed" once, with each ward in the title. */
function armChips(referral: Referral, units: readonly Unit[], openedLineShown = false) {
  const chips = new Map<string, { words: string; refused: boolean; titles: string[] }>();
  for (const arm of referral.destinations) {
    const open = arm.state === "queued" && arm.withdrawnAt === undefined;
    const refused = arm.state === "declined";
    if (!open && !refused) continue;
    const asked = open ? openInformationNeeds(arm.informationNeeds).length : 0;
    // Item 111 review fix: a named ward's "opened" lives on the grey receipt line, with its time.
    const namedWard = arm.destination.kind === "psychiatric_ward" && arm.destination.unitId !== undefined;
    // Item 28 (D-305): the coordinator's own list names the arm the referrer sent to them.
    const kind = awaitsCoordinatorPlacement(arm) ? COORDINATOR_TO_PLACE : shortKind(arm.destination.kind);
    const words = `${kind}${
      open && arm.waitlistedAt !== undefined ? ", on the waiting list" : refused ? " refused" : ""
    }${asked > 0 ? `, needs ${asked} item${asked === 1 ? "" : "s"}` : open && arm.openedAt !== undefined && !(openedLineShown && namedWard) ? ", opened" : ""}`;
    const title = refused
      ? `${destinationWords(arm.destination, units)} refused: ${declineReasonWords(arm.declineReason)}`
      : destinationWords(arm.destination, units);
    const chip = chips.get(words) ?? { words, refused, titles: [] };
    chip.titles.push(title);
    chips.set(words, chip);
  }
  return [...chips.values()];
}

function shortKind(kind: Referral["destinations"][number]["destination"]["kind"]): string {
  return SHORT_KIND[kind];
}
