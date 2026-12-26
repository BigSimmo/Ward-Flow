"use client";

import { useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Printer } from "lucide-react";

import { Button, Checkbox, DisabledReason, Field, Select } from "@/components/wf";
import { MissingValue } from "@/components/wf/missing-value";

import { referralBoardHref } from "../ed/ed-bed-search-step";
import { CommitmentStatusLine, CommitmentTimeSelect } from "../referrals/referral-commitments-panel";
import { callSheetGroups, type CallSheetGroup } from "../referrals/referral-commitments-model";
import {
  REFERRAL_CONTACT_OUTCOMES,
  minutesAgoLabel,
  referralContactOutcomeLabel,
  type ReferralContactOutcome,
} from "../ward-referral-contact";
import type { Instant } from "../ward-clock";
import { usePrintClock } from "../use-print-clock";
import { useWardFlowClock, useWardFlowSelect } from "../ward-flow-provider";
import { useWardRaise } from "../ward-flow-raise";
import type { Unit } from "../ward-model";
import { usePatientOf } from "../ward-patient-name";
import { sheetPatientLabel } from "../ward-patient-resolver";
import { useRoleGate } from "../ward-role-gate";

import { useHoldOpenForm } from "../use-hold-open-form";
import { useWardShellPublic } from "../shell/ward-shell-public-context";
import { WardPrintFooter } from "../shell/ward-access";
import type { WardCommandOutcome } from "../ward-shared-client";
import { SAVE_NOT_CONFIRMED } from "../ward-save-failure";
import styles from "./call-sheet.module.css";

type CallStep = {
  referralId: string;
  kind: "contact" | "commitment";
  record: () => ReturnType<ReturnType<typeof useWardRaise>>;
  status: "ready" | "accepted" | "failed" | "uncertain" | "stale";
  message?: string;
};
type CallBatch = { scope: object; referralIds: string[]; steps: CallStep[] };

/**
 * One referral sent to several wards is counted and listed in full once. Keyed by referral, never by
 * the patient link: archived D-14 keeps where else a patient has been out of ward screens.
 */
function referralKey(item: CallSheetGroup["items"][number]): string {
  return item.referral.id;
}

/**
 * Josh's notes 4 (9 Nov 2026), "Ward calls": wards are listed in call order by time alone (a
 * callback already due first, those by their oldest referral, then the soonest callback, then the longest-waiting referral), each
 * numbered, with one status tag saying why it sits where it does. Patients are counted once across
 * wards. Order is by recorded times only: no score, no clinical judgement.
 */
export function callOrder(groups: readonly CallSheetGroup[], now: Instant): CallSheetGroup[] {
  const oldest = (group: CallSheetGroup) => Math.min(...group.items.map((item) => item.referral.raisedAt));
  const rank = (group: CallSheetGroup) =>
    group.nextCallbackAt === undefined ? 2 : group.nextCallbackAt <= now ? 0 : 1;
  return [...groups].sort(
    (a, b) => rank(a) - rank(b) || (rank(a) === 1 ? a.nextCallbackAt! - b.nextCallbackAt! : 0) || oldest(a) - oldest(b),
  );
}

/**
 * COORDINATED CALL SHEET (closing-the-loop package A, 24 Oct 2026). Every referral still waiting
 * on a ward, grouped by ward: the last call logged, what is still unanswered, promised times and
 * the next callback. "Record call outcome" saves the ward's answer on the referrals the coordinator
 * ticks, and nothing is ticked in advance (R2-28-02, Josh, 26 Dec 2026). Screen and print only: nothing is emailed or shared from here, and no link
 * carries patient details. Referrals keep their recorded order inside each ward. Nothing is proposed.
 *
 * Josh's notes 4 (9 Nov 2026), "Ward calls": the sheet lists wards in call order (see callOrder).
 */
export function CallSheet() {
  const { referrals, units } = useWardFlowSelect("referrals", "units");
  const { clockWithDay } = usePrintClock();
  const now = useWardFlowClock();
  const groups = callOrder(callSheetGroups(referrals, units), now);
  const waiting = new Set(groups.flatMap((group) => group.items.map(referralKey))).size;
  // Each referral is listed in full once, under the first ward in call order; later wards fold them.
  const firstAt = new Map<string, number>();
  groups.forEach((group, index) => {
    for (const item of group.items) if (!firstAt.has(referralKey(item))) firstAt.set(referralKey(item), index + 1);
  });
  const late = groups.filter((group) => group.nextCallbackAt !== undefined && group.nextCallbackAt <= now).length;
  return (
    // C23: `data-wf-print-doc` (ward-flow-print.css) unclips the Sheet around it, so it prints in full.
    <div className={styles.sheet} data-print-output data-wf-print-doc="call-sheet" data-testid="ward-call-sheet">
      <div className={styles.head}>
        <div className={styles.headText}>
          {groups.length > 0 ? (
            <p className={styles.summary} data-testid="ward-call-sheet-summary">
              <b>{waiting}</b> {waiting === 1 ? "referral" : "referrals"} waiting on <b>{groups.length}</b>{" "}
              {groups.length === 1 ? "ward" : "wards"}
              {late > 0 ? (
                <>
                  {" · "}
                  <b>{late}</b> {late === 1 ? "ward" : "wards"} late on a callback
                </>
              ) : null}
            </p>
          ) : null}
          <p className={styles.note}>
            In call order: late callbacks by oldest referral, then the next callback, then the longest wait. Prepared{" "}
            {clockWithDay(now, now)}. Synthetic data.
          </p>
        </div>
        <Button size="sm" variant="sec" icon={Printer} onClick={() => window.print()} data-print-hide>
          Print
        </Button>
      </div>
      {groups.length === 0 ? (
        <p className={styles.note}>No referral is waiting on a ward.</p>
      ) : (
        <ol className={styles.wards}>
          {groups.map((group, index) => (
            <WardGroup
              key={group.unitId}
              group={group}
              units={units}
              now={now}
              position={index + 1}
              firstAt={firstAt}
            />
          ))}
        </ol>
      )}
      {/* The print isolation hides the shell's footer, so the sheet carries Printed by itself. */}
      <WardPrintFooter />
    </div>
  );
}

function WardGroup({
  group,
  units,
  now,
  position,
  firstAt,
}: {
  group: CallSheetGroup;
  units: readonly Unit[];
  now: Instant;
  position: number;
  firstAt: ReadonlyMap<string, number>;
}) {
  const baseId = useId();
  const { clockWithDay } = usePrintClock();
  const patientOf = usePatientOf();
  const raise = useWardRaise("coordinator");
  const gate = useRoleGate();
  const [outcome, setOutcome] = useState<ReferralContactOutcome | "">("");
  const [promise, setPromise] = useState("");
  const [callback, setCallback] = useState("");
  const [ticked, setTicked] = useState<ReadonlySet<string>>(() => new Set());
  // A ticked referral that has since left this ward's list is not part of the call.
  const about = group.items.filter((item) => ticked.has(item.referral.id));
  const lifetime = useWardShellPublic()?.accessLifetime;
  const scope = useMemo(() => ({ unitId: group.unitId, lifetime }), [group.unitId, lifetime]);
  const currentScope = useRef<object | null>(scope);
  useLayoutEffect(() => {
    currentScope.current = scope;
    return () => {
      currentScope.current = null;
    };
  }, [scope]);
  const batch = useRef<CallBatch | null>(null);
  const [batchView, setBatchView] = useState<CallBatch | null>(null);
  const inFlight = useRef<object | null>(null);
  const [working, setWorking] = useState<object | null>(null);
  const [recorded, setRecorded] = useState<{ scope: object; message: string }>();
  const pending = working === scope;
  useHoldOpenForm(pending);
  const currentBatch = batchView?.scope === scope ? batchView : null;
  const retaining = currentBatch !== null;
  const stale = currentBatch?.steps.some((step) => step.status === "stale") === true;
  const awaiting = currentBatch?.steps.some((step) => step.status === "uncertain") === true;
  function describe(attempt: CallBatch) {
    if (currentScope.current !== attempt.scope) return;
    setBatchView({ ...attempt, steps: attempt.steps.map((step) => ({ ...step })) });
    const completed = attempt.referralIds.filter((id) =>
      attempt.steps.filter((step) => step.referralId === id).every((step) => step.status === "accepted"),
    ).length;
    const partly = attempt.referralIds.filter((id) => {
      const steps = attempt.steps.filter((step) => step.referralId === id);
      return steps.some((step) => step.status === "accepted") && !steps.every((step) => step.status === "accepted");
    }).length;
    const message =
      completed === attempt.referralIds.length
        ? `Recorded against ${completed} referral${completed === 1 ? "" : "s"}.`
        : `${completed} of ${attempt.referralIds.length} referrals fully recorded. ${partly} partly recorded. ${attempt.steps.some((step) => step.status === "uncertain") ? "Waiting for confirmation; do not record it again." : (attempt.steps.find((step) => step.message)?.message ?? "Review and retry the unrecorded steps.")}`;
    setRecorded({ scope: attempt.scope, message });
  }
  async function settle(step: CallStep, attempt: CallBatch) {
    let answer: WardCommandOutcome | void;
    try {
      answer = await step.record();
      while (answer?.status === "failed" && answer.confirmation) {
        step.status = "uncertain";
        step.message = answer.message ?? SAVE_NOT_CONFIRMED;
        describe(attempt);
        const commandId = answer.commandId;
        const confirmed: WardCommandOutcome = await answer.confirmation;
        if (confirmed.commandId !== commandId) return;
        answer = confirmed;
      }
    } catch {
      step.status = "failed";
      step.message = SAVE_NOT_CONFIRMED;
      return;
    }
    if (currentScope.current !== attempt.scope || answer?.isCurrent?.() === false) {
      step.status = "stale";
      step.message = "The workspace changed. Review the current call sheet.";
    } else if (answer?.status === "accepted") {
      step.status = "accepted";
      step.message = undefined;
    } else {
      step.status = "failed";
      step.message = answer?.message ?? SAVE_NOT_CONFIRMED;
    }
  }
  async function recordOutcome() {
    if (inFlight.current === scope || refusal || outcome === "" || stale) return;
    const attempt = (batch.current?.scope === scope ? batch.current : null) ?? {
      scope,
      referralIds: about.map((item) => item.referral.id),
      steps: about.flatMap((item): CallStep[] => [
        {
          referralId: item.referral.id,
          kind: "contact",
          status: "ready",
          record: () =>
            raise("LOG_REFERRAL_CONTACT", {
              referralId: item.referral.id,
              contact: { kind: "psychiatric_ward", unitId: group.unitId },
              outcome,
            }),
        },
        ...(promise !== "" || callback !== ""
          ? [
              {
                referralId: item.referral.id,
                kind: "commitment" as const,
                status: "ready" as const,
                record: () =>
                  raise("RECORD_REFERRAL_COMMITMENT", {
                    referralId: item.referral.id,
                    unitId: group.unitId,
                    ...(promise !== "" ? { step: "promised" as const, promisedFor: now + Number(promise) } : {}),
                    ...(callback !== "" ? { nextCallbackAt: now + Number(callback) } : {}),
                  }),
              },
            ]
          : []),
      ]),
    };
    batch.current = attempt;
    inFlight.current = scope;
    setWorking(scope);
    setRecorded({ scope, message: "Recording call outcome. Waiting for confirmation." });
    try {
      for (const step of attempt.steps) {
        if (currentScope.current !== scope || attempt.steps.some((candidate) => candidate.status === "stale")) break;
        if (step.status === "accepted" || step.status === "uncertain") continue;
        if (
          step.kind === "commitment" &&
          !attempt.steps.some(
            (candidate) =>
              candidate.referralId === step.referralId &&
              candidate.kind === "contact" &&
              candidate.status === "accepted",
          )
        )
          continue;
        await settle(step, attempt);
        describe(attempt);
      }
      if (currentScope.current === scope && attempt.steps.every((step) => step.status === "accepted")) {
        batch.current = null;
        setBatchView(null);
        setOutcome("");
        setPromise("");
        setCallback("");
        setTicked(new Set());
      }
    } finally {
      if (inFlight.current === scope) inFlight.current = null;
      if (currentScope.current === scope) setWorking(null);
    }
  }
  const ward = units.find((unit) => unit.id === group.unitId)?.name ?? "Ward not recorded";
  const callGate = gate("LOG_REFERRAL_CONTACT");
  const commitGate = gate("RECORD_REFERRAL_COMMITMENT");
  const refusal =
    callGate.reason ??
    (promise !== "" || callback !== "" ? commitGate.reason : undefined) ??
    (retaining ? undefined : about.length === 0 ? "Tick who the call was about" : undefined) ??
    (outcome === "" ? "Choose what the ward said" : undefined);
  const headingId = `${baseId}-ward`;
  const fresh = group.items.filter((item) => (firstAt.get(referralKey(item)) ?? position) === position);
  const repeats = group.items.filter((item) => (firstAt.get(referralKey(item)) ?? position) !== position);
  const renderItem = (item: CallSheetGroup["items"][number]) => {
    const who = patientOf(item.referral);
    return (
      <li key={item.referral.id}>
        <Link href={referralBoardHref(item.referral.id)} className={styles.link}>
          {/* M103 (Josh, 10 Nov 2026): the call sheet shows initials and UMRN only. */}
          {sheetPatientLabel(who)}
        </Link>{" "}
        <span className={styles.note}>
          Tier {item.referral.urgency}, raised {clockWithDay(item.referral.raisedAt, now)}
        </span>
        <CommitmentStatusLine
          status={item.status}
          now={now}
          chases={item.chases}
          testId={`ward-call-sheet-item-${group.unitId}-${item.referral.id}`}
        />
      </li>
    );
  };

  return (
    <li className={styles.group} aria-labelledby={headingId} data-testid={`ward-call-sheet-${group.unitId}`}>
      <div className={styles.wardHead}>
        <span className={styles.position} aria-hidden="true">
          {position}
        </span>
        <h3 id={headingId} className={styles.ward}>
          {ward}
        </h3>
        <WardState group={group} now={now} />
      </div>
      <dl className={styles.facts}>
        <div>
          <dt>Last contact</dt>
          <dd>
            {group.lastCall
              ? `${clockWithDay(group.lastCall.at, now)}, ${referralContactOutcomeLabel(group.lastCall.outcome)} (${minutesAgoLabel(group.lastCall.at, now)})`
              : "No call logged"}
          </dd>
        </div>
        <div>
          <dt>Unanswered</dt>
          <dd>
            {group.items.length} referral{group.items.length === 1 ? "" : "s"}
            {group.openNeeds > 0
              ? `, ${group.openNeeds} item${group.openNeeds === 1 ? "" : "s"} asked of the referrer`
              : ""}
          </dd>
        </div>
        <div>
          <dt>Next callback</dt>
          <dd>
            {group.nextCallbackAt !== undefined ? (
              clockWithDay(group.nextCallbackAt, now)
            ) : (
              <MissingValue reason="not_recorded" />
            )}
          </dd>
        </div>
      </dl>
      {fresh.length > 0 ? <ol className={styles.items}>{fresh.map(renderItem)}</ol> : null}
      {repeats.length > 0 ? (
        <details className={`${styles.repeat} source-print`}>
          <summary>
            {repeats.length} {repeats.length === 1 ? "referral" : "referrals"} also listed under{" "}
            {wardList(
              [...new Set(repeats.map((item) => firstAt.get(referralKey(item)) ?? position))].sort((x, y) => x - y),
            )}
          </summary>
          <ol className={styles.items}>{repeats.map(renderItem)}</ol>
        </details>
      ) : null}
      <fieldset className={styles.form} data-print-hide>
        <legend className={styles.legend}>Record call outcome</legend>
        <div role="group" aria-labelledby={`${baseId}-about`} className={styles.about}>
          <span id={`${baseId}-about`} className={styles.note}>
            Who the call was about
          </span>
          {group.items.map((item) => (
            <Checkbox
              key={item.referral.id}
              label={sheetPatientLabel(patientOf(item.referral))}
              checked={
                currentBatch ? currentBatch.referralIds.includes(item.referral.id) : ticked.has(item.referral.id)
              }
              disabled={pending || retaining}
              onChange={(event) => {
                const next = new Set(ticked);
                if (event.target.checked) next.add(item.referral.id);
                else next.delete(item.referral.id);
                setTicked(next);
              }}
              data-testid={`ward-call-sheet-about-${group.unitId}-${item.referral.id}`}
            />
          ))}
        </div>
        <div className={styles.row}>
          <Field label="What the ward said" className={styles.field}>
            <Select
              value={outcome}
              disabled={pending || retaining}
              onChange={(event) => setOutcome(event.target.value as ReferralContactOutcome | "")}
              data-testid={`ward-call-sheet-outcome-${group.unitId}`}
            >
              <option value="">Choose</option>
              {REFERRAL_CONTACT_OUTCOMES.map((choice) => (
                <option key={choice.id} value={choice.id}>
                  {choice.label}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <details className={styles.times} open={promise !== "" || callback !== "" ? true : undefined}>
          <summary>
            {promise !== "" || callback !== ""
              ? `Promised time or callback set${promise !== "" ? `: answer by ${clockWithDay(now + Number(promise), now)}` : ""}${callback !== "" ? `${promise !== "" ? "," : ":"} callback ${clockWithDay(now + Number(callback), now)}` : ""}`
              : "Add a promised time or callback"}
          </summary>
          <div className={styles.row}>
            <CommitmentTimeSelect
              label="Answer promised by"
              value={promise}
              onChange={setPromise}
              disabled={pending || retaining}
              now={now}
              testId={`ward-call-sheet-promise-${group.unitId}`}
            />
            <CommitmentTimeSelect
              label="Next callback"
              value={callback}
              onChange={setCallback}
              disabled={pending || retaining}
              now={now}
              testId={`ward-call-sheet-callback-${group.unitId}`}
            />
          </div>
        </details>
        <div className={styles.row}>
          <Button
            size="sm"
            variant="sec"
            aria-disabled={refusal !== undefined ? "true" : undefined}
            aria-describedby={refusal ? `${baseId}-why` : undefined}
            disabledReason={
              pending
                ? "Saving"
                : awaiting
                  ? "Waiting for the original confirmation"
                  : stale
                    ? "Review the current call sheet"
                    : undefined
            }
            onClick={() => {
              void recordOutcome();
            }}
            data-testid={`ward-call-sheet-record-${group.unitId}`}
          >
            {retaining ? "Retry unrecorded steps" : "Record call outcome"}
          </Button>
          {retaining && !pending && !awaiting && !stale ? (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                batch.current = null;
                setBatchView(null);
                setRecorded({ scope, message: "Previously recorded steps are kept. Choose answers for another call." });
              }}
            >
              {currentBatch.steps.some((step) => step.status === "accepted") ? "Start another call" : "Change answers"}
            </Button>
          ) : null}
          {refusal ? <DisabledReason id={`${baseId}-why`}>{refusal}</DisabledReason> : null}
          <span role="status" className={styles.note}>
            {recorded?.scope === scope ? recorded.message : undefined}
          </span>
        </div>
      </fieldset>
    </li>
  );
}

/** Why this ward sits where it does in the call order, as one small tag. */
function WardState({ group, now }: { group: CallSheetGroup; now: Instant }) {
  const { clockWithDay } = usePrintClock();
  const callback = group.nextCallbackAt;
  const [tone, text] =
    callback !== undefined && callback <= now
      ? (["warning", `Callback late, due ${clockWithDay(callback, now)}`] as const)
      : callback !== undefined
        ? (["info", `Callback ${clockWithDay(callback, now)}`] as const)
        : group.lastCall
          ? (["neutral", "No callback set"] as const)
          : (["neutral", "Not called yet"] as const);
  return (
    <span className={styles.state} data-tone={tone}>
      {text}
    </span>
  );
}

/** "ward 2", "wards 1 and 3", "wards 1, 2 and 4". */
function wardList(positions: number[]): string {
  if (positions.length === 1) return `ward ${positions[0]}`;
  return `wards ${positions.slice(0, -1).join(", ")} and ${positions[positions.length - 1]}`;
}
