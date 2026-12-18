"use client";

import { useMemo, useState } from "react";
import { PhoneCall, X } from "lucide-react";

import { useWardFlowClock, useWardFlowSelect } from "@/components/ward-management/ward-flow-provider";
import { dayOf, formatInstantWithDay } from "@/components/ward-management/ward-clock";
import { readyBedsNow } from "@/components/ward-management/ward-bed-states";
import { shiftConfirmations } from "@/components/ward-management/capacity/shift-confirmations";
import { currentShiftStartInstant } from "@/components/ward-management/ward-board-time-features";
import {
  Button,
  ChipGroup,
  FilterChip,
  Radio,
  Segmented,
  ShowMoreRow,
  SrOnly,
  Switch,
  foldHidden,
  foldLimit,
} from "@/components/wf";
import { addCallLog, removeCallLog, useCallLog, type CallOutcome } from "./ward-tool-call-log-store";
import { usePatientNameDisplay } from "@/components/ward-management/settings/discreet-names";
import { resolveSubjectPatient } from "@/components/ward-management/ward-patient-resolver";
import { isAwaitingAnswer } from "@/components/ward-management/ward-referrals";
import { useWardRaise } from "@/components/ward-management/ward-flow-raise";
import { useRoleGate, useRouteRole } from "@/components/ward-management/ward-role-gate";
import { useWardFormSave } from "@/components/ward-management/use-ward-form-save";
import {
  REFERRAL_CONTACT_OUTCOMES,
  referralContactOutcomeLabel,
  type ReferralContactOutcome,
} from "@/components/ward-management/referrals/referral-owner-and-calls";
import {
  minutesAgoLabel,
  referralContactTargetLabel,
} from "@/components/ward-management/referrals/referral-owner-and-calls-model";
import { communityTeamById } from "@/components/ward-management/community/community-derivations";
import { addReminder, DEVICE_ONLY_LABEL, wardNames } from "./ward-tool-remind-store";
import remind from "./ward-tool-remind-me.module.css";
import styles from "./ward-tool-call-log.module.css";

const WARD_LIMIT = 6;
/** "A bed later today": about when, as the next whole hours a ward usually names. */
const LATER_STEPS = ["1", "3", "5"] as const;
type LaterStep = (typeof LATER_STEPS)[number];

const OUTCOME_WORDS: Record<CallOutcome, string> = {
  "as-shown": "Beds as shown",
  later: "A bed later today",
  none: "No bed today",
  "no-answer": "No answer",
};

function laterAt(step: LaterStep, now: number): number {
  return (Math.floor(now / 60) + Number(step)) * 60;
}

/**
 * Call and log (Josh, 8 Nov 2026): after ringing a ward, the coordinator records what it said in
 * three taps, and can set a ring-back. Wards not confirmed this shift come first. Kept in this
 * browser only; it never changes a ward's figures, which only the ward confirms.
 */
export function ToolCallLog() {
  const { units, admissions, bedReleases, movements, referrals, patients, dayZero } = useWardFlowSelect(
    "units",
    "admissions",
    "bedReleases",
    "movements",
    "referrals",
    "patients",
    "dayZero",
  );
  // Item 113 (Josh, 14 Dec 2026 review): a call about a person with a referral goes on that
  // referral's shared call log, which every desk with the referral reads.
  const role = useRouteRole();
  const raise = useWardRaise(role);
  const gate = useRoleGate();
  const sharedSave = useWardFormSave("call-log-shared");
  const nameFor = usePatientNameDisplay();
  const [personId, setPersonId] = useState<string | null>(null);
  const [said, setSaid] = useState<ReferralContactOutcome | null>(null);
  const now = useWardFlowClock();
  const log = useCallLog();

  const [wardId, setWardId] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<CallOutcome | null>(null);
  const [step, setStep] = useState<LaterStep>("3");
  const [ringBack, setRingBack] = useState(true);
  const [allWards, setAllWards] = useState(false);
  const [saved, setSaved] = useState<string | null>(null);

  const names = useMemo(() => wardNames(units), [units]);
  // Wards not confirmed this shift first (oldest first), then the rest by name.
  // Keyed on the shift's start, so a minute tick does not reshuffle it but a new shift does.
  const shiftStart = currentShiftStartInstant(now);
  const waiting = useMemo(() => shiftConfirmations(units, shiftStart).waiting, [units, shiftStart]);
  const unconfirmed = useMemo(() => new Set(waiting.map((unit) => unit.id)), [waiting]);
  const wards = useMemo(
    () => [
      ...waiting,
      ...[...units].filter((unit) => !unconfirmed.has(unit.id)).sort((a, b) => a.name.localeCompare(b.name)),
    ],
    [units, waiting, unconfirmed],
  );

  const ward = wards.find((unit) => unit.id === wardId);
  // Open referrals asking for a ward bed, longest waiting first. Never ranked or suggested (D-71).
  const resolver = useMemo(() => ({ patients, referrals, movements }), [patients, referrals, movements]);
  const people = useMemo(
    () =>
      referrals
        .filter((referral) =>
          referral.destinations.some((arm) => arm.destination.kind === "psychiatric_ward" && isAwaitingAnswer(arm)),
        )
        .sort((left, right) => left.raisedAt - right.raisedAt)
        .map((referral) => {
          const info = resolveSubjectPatient(referral, resolver);
          return { referral, name: nameFor(info.formalName, info.umrn) };
        }),
    [referrals, resolver, nameFor],
  );
  const person = people.find((entry) => entry.referral.id === personId);
  const sharedGate = gate("LOG_REFERRAL_CONTACT");
  const rung = person ? [...(person.referral.contactLog ?? [])].reverse() : [];
  const places = { units, teamName: (teamId: string) => communityTeamById(teamId)?.name };
  const folded = wards.slice(0, foldLimit(wards.length, WARD_LIMIT));
  const shownWards = allWards ? wards : ward && !folded.includes(ward) ? [...folded, ward] : folded;
  const hiddenWards = foldHidden(wards.length, WARD_LIMIT);
  const wardLabel = ward ? (names.get(ward.id) ?? ward.name) : "";

  // Only times still today: past midnight is not "later today" (review, 8 Nov 2026).
  const steps = LATER_STEPS.filter((id) => dayOf(laterAt(id, now)) === dayOf(now));
  const chosenStep = steps.includes(step) ? step : steps[0];
  const bedAt = outcome === "later" && chosenStep ? laterAt(chosenStep, now) : undefined;
  // A ring-back fits only when there is something to chase.
  const offersRingBack = outcome === "later" || outcome === "no-answer";
  const ringAt = outcome === "later" && bedAt !== undefined ? bedAt : now + 30;
  const missing = !ward
    ? "Pick a ward"
    : person
      ? (sharedGate.reason ??
        (!said ? "Pick what the ward said" : sharedSave.pending ? "Waiting for save confirmation" : undefined))
      : !outcome
        ? "Pick what the ward said"
        : undefined;

  function save() {
    if (person) {
      saveShared();
      return;
    }
    if (!ward || !outcome) return;
    const day = dayZero.getTime();
    addCallLog({ wardId: ward.id, wardLabel, outcome, bedAt, at: now, dayZero: day });
    if (offersRingBack && ringBack) {
      addReminder({
        kind: "ward",
        targetId: ward.id,
        targetLabel: wardLabel,
        reason: "Call back",
        dueAt: ringAt,
        dayZero: day,
      });
    }
    setSaved(
      `Saved: ${wardLabel}, ${OUTCOME_WORDS[outcome].toLowerCase()}${offersRingBack && ringBack ? `. Ring-back set for ${formatInstantWithDay(ringAt, now)}` : ""}.`,
    );
    setWardId(null);
    setOutcome(null);
  }

  /** Item 113: the call goes on the person's referral, the record every desk with it reads. */
  function saveShared() {
    if (!ward || !person || !said || sharedSave.pending) return;
    const sentWard = ward;
    const sentPerson = person;
    const sentSaid = said;
    sharedSave.submit(
      () =>
        raise("LOG_REFERRAL_CONTACT", {
          referralId: sentPerson.referral.id,
          contact: { kind: "psychiatric_ward", unitId: sentWard.id },
          outcome: sentSaid,
        }),
      () => {
        setSaved(
          `Saved to the shared call record: ${names.get(sentWard.id) ?? sentWard.name}, ${referralContactOutcomeLabel(sentSaid).toLowerCase()}.`,
        );
        setSaid(null);
      },
    );
  }

  // The same Ready count as the Capacity page, never the raw ward observation (review, 8 Nov 2026).
  const free = ward ? readyBedsNow(ward, admissions, bedReleases, [...movements, ...referrals]) : 0;
  const detail: Record<CallOutcome, string> = {
    "as-shown": ward ? `The board shows ${free} free` : "The board is right",
    later: "One should free up today",
    none: "Nothing free today",
    "no-answer": "Try again later",
  };

  return (
    <div className={remind.tool}>
      <div className={remind.step}>
        <span className={remind.label}>Which ward</span>
        <ChipGroup label="Which ward" className={remind.chips}>
          {shownWards.map((unit) => (
            <FilterChip
              key={unit.id}
              pressed={unit.id === wardId}
              onPressedChange={(on) => {
                setWardId(on ? unit.id : null);
                setSaved(null);
              }}
            >
              {unconfirmed.has(unit.id) ? <span className={styles.due} aria-hidden="true" /> : null}
              {names.get(unit.id) ?? unit.name}
              {unconfirmed.has(unit.id) ? <SrOnly>, not confirmed this shift</SrOnly> : null}
            </FilterChip>
          ))}
        </ChipGroup>
        {hiddenWards > 0 ? (
          <ShowMoreRow onClick={() => setAllWards(!allWards)} expanded={allWards}>
            {allWards ? "Show fewer" : `Show ${hiddenWards} more`}
          </ShowMoreRow>
        ) : null}
      </div>

      {/* Review fix: offered only on a desk that can save to the shared record. */}
      {people.length > 0 && !sharedGate.reason ? (
        <div className={remind.step}>
          <span className={remind.label}>About a person (optional)</span>
          <ChipGroup label="About a person" className={remind.chips}>
            {people.map((entry) => (
              <FilterChip
                key={entry.referral.id}
                pressed={entry.referral.id === personId}
                onPressedChange={(on) => {
                  setPersonId(on ? entry.referral.id : null);
                  setSaid(null);
                  setSaved(null);
                }}
              >
                {entry.name}
              </FilterChip>
            ))}
          </ChipGroup>
          <p className={remind.note}>
            {person
              ? "Goes on this person's referral. Every desk with the referral sees it; a ward sees only its own calls."
              : "Pick a person to put the call on their referral for every desk to see."}
          </p>
        </div>
      ) : null}

      {person ? (
        <>
          <fieldset className={styles.said}>
            <legend className={remind.label}>What did the ward say?</legend>
            <div className={styles.card}>
              {REFERRAL_CONTACT_OUTCOMES.map((entry) => (
                <Radio
                  key={entry.id}
                  name="call-log-shared-outcome"
                  className={styles.option}
                  checked={said === entry.id}
                  onChange={() => setSaid(entry.id)}
                  label={
                    <span className={styles.optionText}>
                      <strong>{entry.label}</strong>
                    </span>
                  }
                />
              ))}
            </div>
          </fieldset>
          <section className={remind.yours} aria-labelledby="call-log-rung" data-testid="call-log-already-rung">
            <h4 className={remind.label} id="call-log-rung">
              Already rung about {person.name}
            </h4>
            {rung.length === 0 ? (
              <p className={remind.quiet}>No calls on the shared record yet.</p>
            ) : (
              <ul className={remind.list}>
                {rung.map((call, index) => (
                  // Append-only, shown newest first: the position from the oldest is a stable key.
                  <li key={rung.length - index} className={remind.reminder}>
                    <span className={`${remind.time} ${remind.mono}`}>{formatInstantWithDay(call.at, now)}</span>
                    {/* Review fix (18 Dec 2026): what the ward said comes first and wraps, never cut off. */}
                    <span className={`${remind.what} ${remind.whatWrap}`}>
                      <strong>{referralContactOutcomeLabel(call.outcome)}</strong>
                      <span className={remind.meta}>
                        {referralContactTargetLabel(call.contact, places)} · {call.by},{" "}
                        {/* Review fix (18 Dec 2026): "26 min ago" stays on one line. */}
                        <span className={remind.nowrap}>{minutesAgoLabel(call.at, now)}</span>
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      ) : (
        <fieldset className={styles.said}>
          <legend className={remind.label}>What did the ward say?</legend>
          <div className={styles.card}>
            {(Object.keys(OUTCOME_WORDS) as CallOutcome[]).map((id) => (
              <Radio
                key={id}
                name="call-log-outcome"
                className={styles.option}
                checked={outcome === id}
                onChange={() => setOutcome(id)}
                disabledReason={id === "later" && steps.length === 0 ? "Too late in the day" : undefined}
                label={
                  <span className={styles.optionText}>
                    <strong>{OUTCOME_WORDS[id]}</strong>
                    <span>{detail[id]}</span>
                  </span>
                }
              />
            ))}
          </div>
        </fieldset>
      )}

      {!person && outcome === "later" ? (
        <div className={remind.step}>
          <span className={remind.label}>About when</span>
          <Segmented
            items={steps.map((id) => ({ id, label: formatInstantWithDay(laterAt(id, now), now) }))}
            value={chosenStep ?? step}
            onChange={setStep}
            label="About when"
            size="md"
          />
        </div>
      ) : null}

      {!person && offersRingBack ? (
        <Switch
          block
          checked={ringBack}
          onCheckedChange={setRingBack}
          label={
            <>
              Remind me to ring back at <span className={remind.mono}>{formatInstantWithDay(ringAt, now)}</span>
            </>
          }
        />
      ) : null}

      <div className={remind.actions}>
        <Button variant="pri" icon={PhoneCall} disabledReason={missing} onClick={save}>
          Save call
        </Button>
      </div>
      {sharedSave.error ? (
        <p className={styles.saved} role="alert">
          {sharedSave.error}
        </p>
      ) : null}
      {saved ? (
        <p className={styles.saved} role="status">
          {saved}
        </p>
      ) : null}

      {/* Review fix: the device-only list stays out of the way while a call goes on the shared record. */}
      {person ? null : (
        <section className={remind.yours} aria-labelledby="call-log-yours">
          <h4 className={remind.label} id="call-log-yours">
            Your calls
          </h4>
          <p className={remind.note} data-testid="call-log-device-only">
            {DEVICE_ONLY_LABEL}. Not part of the shared record.
          </p>
          {log.length === 0 ? (
            <p className={remind.quiet}>None logged.</p>
          ) : (
            <ul className={remind.list}>
              {log.map((entry) => (
                <li key={entry.id} className={remind.reminder}>
                  <span className={`${remind.time} ${remind.mono}`}>{formatInstantWithDay(entry.at, now)}</span>
                  <span className={remind.what}>
                    <span>{entry.wardLabel}</span>
                    <span className={remind.meta}>
                      {OUTCOME_WORDS[entry.outcome]}
                      {entry.bedAt !== undefined ? `, about ${formatInstantWithDay(entry.bedAt, now)}` : ""}
                    </span>
                  </span>
                  <Button
                    variant="ghost"
                    size="sm"
                    icon={X}
                    onClick={() => removeCallLog(entry.id)}
                    aria-label={`Remove call to ${entry.wardLabel} at ${formatInstantWithDay(entry.at, now)}`}
                  >
                    Remove
                  </Button>
                </li>
              ))}
            </ul>
          )}
          <p className={remind.note}>
            For your own follow-up. It does not change the ward&apos;s bed figures; only the ward confirms those.
          </p>
        </section>
      )}
    </div>
  );
}
