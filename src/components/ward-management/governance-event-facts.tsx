"use client";

// The facts a captured audit event carries, as the governance detail panel lists them. Split out
// of `governance-registers.tsx` (18 October 2026) to keep that file under the line cap.

import { isCorrectionLine } from "./ward-record-corrections";
import { enteredLateNote, readHappenedAt, readLateReason } from "./ward-entered-late";
import { correctedFactText, correctionReasonLabel } from "./ward-correction-lines";
import { WARD_RANG_LABEL } from "@/components/ward-management/ward-rang";
import { observationSummary, type Observation } from "./ward-observation";
import type { ReactNode } from "react";
import { formatInstantWithDay, type Instant } from "@/components/ward-management/ward-clock";
import { typedClock } from "@/components/ward-management/ward-legal-time-as-typed";
import { useOptionalWardFlowSelect } from "@/components/ward-management/ward-flow-provider";
import type { Unit } from "@/components/ward-management/ward-model";
import type { WardConfiguration } from "./ward-configuration";
import {
  isHistoryLine,
  type AuditEvent,
  type BedReleaseAuditFacts,
  type BedReleaseAuditRequest,
  type HistoryLineAuditEvent,
} from "./ward-audit";
import { historyLineWording } from "./ward-history-lines";
import { historyFactsText, lineFactsOf } from "./ward-history-facts";
import { transportExceptionText } from "./ward-transport-checks";
import { changeReasonLabels, legalFormReceiptCorrectionReasonLabels } from "./ward-change-reasons";
import { snoozeReasonLabel } from "./ward-inbox-snooze";
import { PATIENT_ARCHIVE_REASON_LABELS } from "./ward-patient-archive";
import { deskRoleLabel } from "./settings/workstation-desks";
import { Badge } from "@/components/wf";
import thirdEdition from "./governance-third-edition.module.css";
import { ACCESS_ROLE_LABELS } from "./ward-role-access";
import { PATTERN_HOURS, PATTERN_LIMIT, coverReasonLabel, reasonLabel } from "./governance-access-review";
import { onBehalfReasonLabel } from "./ward-on-behalf-reason";
import { COMMUNITY_DECLINE_REASON_LABELS, DECLINE_REASON_LABELS } from "./ward-referrals";
import {
  UNDONE_STEP_LABELS,
  actionLabels,
  destination,
  display,
  outcomeLabels,
  reasonLabels,
  reviewLabels,
  when,
} from "./governance-shared";

function observationFact(observation: Observation | null, now: Instant): ReactNode {
  if (!observation) return "Not recorded";
  const summary = observationSummary(observation);
  if (observation.reviewAt === null) return `${summary}; review not recorded`;
  const review = formatInstantWithDay(observation.reviewAt, now);
  // Time audit T7: a review time that has passed says so, in warning tone.
  if (observation.reviewAt < now)
    return (
      <>
        {summary}; <Badge tone="warning">review was due {review}</Badge>
      </>
    );
  return `${summary}; review ${review}`;
}

export function FactList({ facts }: { facts: readonly (readonly [string, ReactNode])[] }) {
  return (
    <dl className={thirdEdition.factList}>
      {facts.map(([label, value]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}
/**
 * D-80 item 14: a break glass opening's desk, reason, read only window and how many openings its
 * desk made in 12 hours. More than 3 reads as a pattern.
 */
function BreakGlassFacts({ event, now }: { event: AuditEvent & { action: "BREAK_GLASS" }; now: Instant }) {
  const details = event.details;
  const count = details.deskCount;
  const pattern = `${count} by this desk in ${PATTERN_HOURS} hours`;
  return (
    <FactList
      facts={[
        ["Desk", details.desk ? `${ACCESS_ROLE_LABELS[details.desk]}, ${details.place}` : "Not recorded"],
        ["Reason", `${reasonLabel(details.reason)}${details.otherText ? `: ${details.otherText}` : ""}`],
        [
          "Open",
          event.at === null || details.until === null
            ? "Not recorded"
            : `${formatInstantWithDay(event.at, now)} to ${formatInstantWithDay(details.until, now)}, read only`,
        ],
        ["Pattern", count > PATTERN_LIMIT ? <Badge tone="warning">{pattern}</Badge> : pattern],
      ]}
    />
  );
}
/** Master audit M58 (D-129): a cover given, with the desk that gave it, why and until when. */
function CoverFacts({ event, now }: { event: AuditEvent & { action: "ACCESS_COVER" }; now: Instant }) {
  const details = event.details;
  return (
    <FactList
      facts={[
        ["Given by", details.desk ? `${ACCESS_ROLE_LABELS[details.desk]}, ${details.place}` : "Not recorded"],
        ["Cover of", details.cover || "Not recorded"],
        ["Reason", coverReasonLabel(details.reason)],
        [
          "Held",
          event.at === null || details.until === null
            ? "Not recorded"
            : `${formatInstantWithDay(event.at, now)} to ${formatInstantWithDay(details.until, now)}`,
        ],
      ]}
    />
  );
}
function BedFacts({ facts, now }: { facts: BedReleaseAuditFacts | null; now: Instant }) {
  return facts ? (
    <FactList
      facts={[
        ["State", facts.state ?? "Not recorded"],
        ["Expected", when(facts.expectedAt, now)],
        ["Waiting on", display(facts.waitingOn)],
        ["Held up by", display(facts.blocker)],
        ["Preparing", display(facts.preparing)],
        ["Preparation note", display(facts.preparationNote)],
      ]}
    />
  ) : (
    <p className={thirdEdition.quiet}>No record at this point.</p>
  );
}
function RequestedBedFacts({ request, now }: { request: BedReleaseAuditRequest; now: Instant }) {
  const facts: [string, ReactNode][] = [["Action", actionLabels[request.action]]];
  switch (request.action) {
    case "FLAG_BED_RELEASE":
      facts.push(
        ["Expected", when(request.expectedAt, now)],
        ["Waiting on", display(request.waitingOn)],
        ["Held up by", display(request.blocker)],
      );
      break;
    case "REVERT_BED_RELEASE":
      facts.push(["Waiting on", display(request.waitingOn)]);
      break;
    case "BLOCK_BED_RELEASE":
      facts.push(["Held up by", display(request.blocker)]);
      break;
    case "SET_BED_PREPARATION":
      facts.push(["Preparing", display(request.preparing)], ["Preparation note", display(request.note)]);
      break;
    case "SEND_RELEASE_SUPPORT_NOTICE":
      facts.push(["Service", display(request.service)]);
      break;
    case "CONFIRM_BED_RELEASE":
    case "CLEAR_BED_RELEASE_BLOCK":
      break;
  }
  return <FactList facts={facts} />;
}
/** A ward named once in `units`, or "Not recorded". */
function wardName(units: readonly Unit[], unitId: string | null): string {
  const matches = units.filter((unit) => unit.id === unitId);
  return matches.length === 1 ? matches[0]!.name : "Not recorded";
}
/** D-222: a History line keeps no payload, so its facts are its wording and outcome. */
/** Q11 (sitting, 26 Dec 2026): the old and new values of a correction, with its reason. */
function correctionRows(line: unknown, now: Instant): [string, ReactNode][] {
  if (!isCorrectionLine(line)) return [];
  return [
    ...line.corrected.map((fact): [string, ReactNode] => {
      const { label, from, to } = correctedFactText(fact, now);
      return [label, `Was ${from}, now ${to}`];
    }),
    ...(line.correctionReason ? [["Reason", correctionReasonLabel(line.correctionReason)] as [string, ReactNode]] : []),
  ];
}
/** Q12: when a step entered late really happened, and why it was late. */
function lateRows(details: unknown, now: Instant): [string, ReactNode][] {
  const at = readHappenedAt(details);
  return at === null ? [] : [["Entered late", enteredLateNote(at, now, readLateReason(details))]];
}
function HistoryLineFacts({
  event,
  units,
  now,
}: {
  event: HistoryLineAuditEvent;
  units: readonly Unit[];
  now: Instant;
}) {
  const unit = (id: string) => units.find((candidate) => candidate.id === id)?.name;
  const refusal = lineFactsOf(event).find((fact) => fact.t === "refused");
  return (
    <FactList
      facts={[
        [
          "Change",
          historyLineWording(event.action, refusal ? null : event.details.line, {
            unit,
            when: (at) => formatInstantWithDay(at, now),
          }),
        ],
        ["Outcome", outcomeLabels[event.outcome]],
        ...(refusal ? ([["Reason", historyFactsText([refusal])]] as const) : []),
        ...correctionRows(event.details.line, now),
        ...lateRows(event.details.line, now),
      ]}
    />
  );
}
export function EventFacts({ event, units, now }: { event: AuditEvent; units: Unit[]; now: Instant }) {
  const dayZero = useOptionalWardFlowSelect("dayZero")?.dayZero;
  if (isHistoryLine(event)) return <HistoryLineFacts event={event} units={units} now={now} />;
  switch (event.category) {
    case "referral":
    case "override":
      return (
        <>
          <FactList
            facts={[
              ["Reason supplied", display(event.details.reason)],
              ["Override fact recorded", display(event.details.overrideFactRecorded)],
              ...(event.details.wardRang ? ([["How it came", WARD_RANG_LABEL]] as [string, string][]) : []),
              ...(event.details.secondSignOff
                ? ([
                    [
                      "Second sign-off",
                      `${event.details.secondSignOff.name}${
                        event.details.secondSignOff.role ? `, ${deskRoleLabel(event.details.secondSignOff.role)}` : ""
                      }`,
                    ],
                  ] as const)
                : []),
              ...(event.details.wardRang ? ([["How the answer came", WARD_RANG_LABEL]] as const) : []),
              ["Prior gate verdict", "Not captured"],
            ]}
          />
          <h3 className={thirdEdition.subheading}>Requested wards</h3>
          <ul className={thirdEdition.targetList}>
            {event.details.targets.map((target, index) => {
              const matches = units.filter((unit) => unit.id === target.unitId);
              return (
                <li key={index}>
                  <span>{matches.length === 1 ? matches[0].name : "Unresolved ward"}</span>
                  <span className={thirdEdition.badge} data-tone={target.outcome}>
                    {outcomeLabels[target.outcome]}
                  </span>
                  {target.reasonCode !== "none" && <small>{reasonLabels[target.reasonCode]}</small>}
                </li>
              );
            })}
          </ul>
        </>
      );
    case "legal-status":
      return (
        <FactList
          facts={[
            ["Before", display(event.details.before)],
            ["Requested", display(event.details.requested)],
            ["After", display(event.details.after)],
            ...(event.details.reason ? [["Reason", changeReasonLabels[event.details.reason]] as const] : []),
            ...lateRows(event.details, now),
          ]}
        />
      );
    case "legal-form":
      // T2 (2026-09-17 build plan). `RAISE_REFERRAL`'s own capture keeps its original shape
      // (`formCode`); `RECORD_LEGAL_FORM_EXPIRY` carries the typed value instead
      // (`dueAt`); T4's `CORRECT_LEGAL_FORM_RECEIPT` carries a fixed reason and the corrected
      // instant instead again (`reason`/`correctedReceivedAt`) — the three are discriminated by
      // `event.action`, never assumed from `details` shape alone.
      if (event.action === "RAISE_REFERRAL") {
        return (
          <FactList
            facts={[
              ["Operation", "Initial capture"],
              ["Form", display(event.details.formCode)],
            ]}
          />
        );
      }
      if (event.action === "CORRECT_LEGAL_FORM_RECEIPT") {
        return (
          <FactList
            facts={[
              [
                "Reason",
                event.details.reason ? legalFormReceiptCorrectionReasonLabels[event.details.reason] : "Not recorded",
              ],
              [
                // R2-14-1: the correction clears the receipt, so both the old and new entry show.
                "Receipt time",
                `Was ${
                  event.details.correctedReceivedAt === null
                    ? "not recorded"
                    : formatInstantWithDay(event.details.correctedReceivedAt, now)
                }, now not recorded`,
              ],
            ]}
          />
        );
      }
      return (
        <FactList
          facts={[
            [
              "Operation",
              event.details.operation === "extension-recorded"
                ? "Extension recorded"
                : event.details.operation === "continuation-recorded"
                  ? "Continuation recorded"
                  : event.details.operation === "expiry-corrected"
                    ? "End time corrected"
                    : "End time recorded",
            ],
            // MR-09 (sitting, 26 Dec 2026): the old end time and why it was corrected.
            ...(event.details.operation === "expiry-corrected"
              ? ([
                  [
                    "End time before",
                    event.details.previousDueAt == null
                      ? "Not recorded"
                      : typedClock(event.details.previousDueAt, now, dayZero),
                  ],
                  ["Reason", correctionReasonLabel(event.details.reason)],
                ] as [string, ReactNode][])
              : []),
            [
              "End time typed",
              event.details.dueAt === null ? "Not recorded" : typedClock(event.details.dueAt, now, dayZero),
            ],
            // Owner ruling 2026-10-13 22:13 AWST (PR #279): a continuation names the form it continued.
            ...(event.details.operation === "continuation-recorded"
              ? ([["Form continued", display(event.details.formCode)]] as [string, string][])
              : []),
          ]}
        />
      );
    case "record-access":
      if (event.action === "BREAK_GLASS") return <BreakGlassFacts event={event} now={now} />;
      if (event.action === "ACCESS_COVER") return <CoverFacts event={event} now={now} />;
      return (
        <>
          <FactList
            facts={[
              ["Open request", display(event.details.requestId)],
              // D-80 item 17: the coordinator's reason for opening the ward's record on its behalf.
              ...(event.details.onBehalfReason
                ? ([["On behalf of the ward", onBehalfReasonLabel(event.details.onBehalfReason)]] as [string, string][])
                : []),
            ]}
          />
          <p className={thirdEdition.quiet}>Discharge opens captured this session.</p>
        </>
      );
    case "review":
      return (
        <FactList
          facts={[["Decision", event.details.decision ? reviewLabels[event.details.decision] : "Not recorded"]]}
        />
      );
    case "discharge":
      return event.details.kind === "care" ? (
        <>
          <FactList facts={[["Care operation", display(event.details.operation)], ...lateRows(event.details, now)]} />
          {event.details.recorded && (
            <dl>
              {Object.entries(event.details.recorded)
                .filter(([key]) => key !== "kind")
                .map(([key, value]) => (
                  <div key={key}>
                    <dt>{key}</dt>
                    <dd>{String(value)}</dd>
                  </div>
                ))}
            </dl>
          )}
        </>
      ) : event.details.kind === "follow-up" ? (
        <FactList
          facts={[
            ["Before", display(event.details.before)],
            ["Requested follow-up", display(event.details.requested)],
            ["After", display(event.details.after)],
          ]}
        />
      ) : event.details.kind === "departure" ? (
        <FactList
          facts={[
            ["Before", display(event.details.before)],
            ["After", display(event.details.after)],
            ["Requested destination", destination(event.details.requestedDestination)],
            ["Recorded destination", destination(event.details.recordedDestination)],
            ...lateRows(event.details, now),
          ]}
        />
      ) : (
        <div className={thirdEdition.snapshotStack}>
          <section>
            <h3>Requested change</h3>
            <RequestedBedFacts request={event.details.requested} now={now} />
          </section>
          <section>
            <h3>Before</h3>
            <BedFacts facts={event.details.before} now={now} />
          </section>
          <section>
            <h3>After</h3>
            <BedFacts facts={event.details.after} now={now} />
          </section>
        </div>
      );
    case "undo":
      return (
        <FactList
          facts={[
            [
              "Decision undone",
              event.details.undoneAction === null
                ? "Not recorded"
                : event.details.undoneAction === "ACCEPT_REFERRAL"
                  ? "Accept referral"
                  : event.details.undoneAction === "DECLINE_REFERRAL"
                    ? "Decline referral"
                    : (UNDONE_STEP_LABELS[event.details.undoneAction] ?? event.details.undoneAction),
            ],
            [
              "Decided at",
              event.details.decidedAt === null ? "Not recorded" : formatInstantWithDay(event.details.decidedAt, now),
            ],
          ]}
        />
      );
    case "referral-answer": {
      const reason = event.details.reason;
      const labels: Record<string, string> = { ...DECLINE_REASON_LABELS, ...COMMUNITY_DECLINE_REASON_LABELS };
      return (
        <FactList
          facts={[
            [
              "Answer",
              event.details.answer === null
                ? "Not recorded"
                : event.details.answer === "waitlisted"
                  ? "Waitlisted"
                  : event.details.answer === "no_bed"
                    ? "No bed yet"
                    : "Declined",
            ],
            ["Ward", wardName(units, event.details.unitId)],
            ["Reason", reason === null ? "Not recorded" : (labels[reason] ?? reason)],
            ...(event.details.wardRang ? ([["How the answer came", WARD_RANG_LABEL]] as const) : []),
          ]}
        />
      );
    }
    case "arrival":
      return (
        <FactList
          facts={[
            ["Step", event.details.step === "delivered" ? "Delivered by transport" : "Arrived on the ward"],
            ["Ward", wardName(units, event.details.unitId)],
            ...lateRows(event.details, now),
            ...(event.details.timeCheck
              ? ([
                  [
                    "Crew recorded arrival",
                    formatInstantWithDay(event.details.timeCheck.crewArrivedAt, event.details.timeCheck.at),
                  ],
                  ["Checked in", formatInstantWithDay(event.details.timeCheck.at, event.details.timeCheck.at)],
                  ["Arrival time used", event.details.timeCheck.used === "crew" ? "Crew's time" : "Check-in time"],
                ] as [string, string][])
              : []),
            ...(event.details.exception
              ? ([
                  [
                    "Checked in with",
                    transportExceptionText({ ...event.details.exception, at: 0, by: "ward", step: "arrived" }),
                  ],
                ] as const)
              : []),
          ]}
        />
      );
    case "bed-placement":
      return (
        <FactList
          facts={[
            ["From bed", display(event.details.fromBed)],
            ["To bed", display(event.details.toBed)],
          ]}
        />
      );
    case "inbox":
      return (
        <FactList
          facts={[
            [
              "Action",
              event.action === "ACKNOWLEDGE_INBOX_ITEM"
                ? "Acknowledged"
                : event.action === "TAKE_INBOX_ITEM_OWNERSHIP"
                  ? "Ownership taken"
                  : event.action === "RELEASE_INBOX_ITEM_OWNERSHIP"
                    ? "Ownership released"
                    : event.action === "SNOOZE_INBOX_ITEM"
                      ? "Snoozed"
                      : "Returned from snooze",
            ],
            ["Reason", event.details.reason === null ? "Not recorded" : snoozeReasonLabel(event.details.reason)],
            ["Back at", event.details.until === null ? "Not recorded" : formatInstantWithDay(event.details.until, now)],
          ]}
        />
      );
    case "patient-record":
      if (event.action === "RECORD_OBSERVATION_LEVEL")
        return (
          <FactList
            facts={[
              ["Before", observationFact(event.details.before, now)],
              ["Requested", observationFact(event.details.requested, now)],
              ["After", observationFact(event.details.after, now)],
            ]}
          />
        );
      return (
        <FactList
          facts={[
            ["Record", event.details.umrn === null ? "Not recorded" : `UMRN ${event.details.umrn}`],
            [
              "Reason",
              event.details.reason === null ? "Not recorded" : PATIENT_ARCHIVE_REASON_LABELS[event.details.reason],
            ],
          ]}
        />
      );
    case "configuration": {
      const fields = (value: WardConfiguration | null): (readonly [string, ReactNode])[] =>
        value === null
          ? [["Configuration", "Not recorded"]]
          : [
              ["ED access target", `${value.edAccessTargetMinutes} min`],
              ["Parallel referral cap", `${value.parallelReferralCap}`],
              ["Pull time limit", `${value.pullHoldMinutes} min`],
            ];
      return (
        <div className={thirdEdition.snapshotStack}>
          <section>
            <h3>Requested change</h3>
            <FactList facts={fields(event.details.requested)} />
          </section>
          <section>
            <h3>Before</h3>
            <FactList facts={fields(event.details.before)} />
          </section>
          <section>
            <h3>After</h3>
            <FactList facts={fields(event.details.after)} />
          </section>
        </div>
      );
    }
  }
}
