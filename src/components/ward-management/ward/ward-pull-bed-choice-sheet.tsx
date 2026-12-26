"use client";

// Wave 4 (D-191), ruling 11: the Ward page's pull step, which asks which of this ward's ready beds
// the person is going into. Loaded on first open from ward-pull-then-arrive.tsx.
// D-188 (tightened 13 Nov): when the record holds no observation level ("Not recorded", also from
// the ED board), the step asks for one first, in the Home pull form's words and choices, with
// nothing chosen. Review P4-3: a bed already held for this person is offered first and chosen.

import { useState, type FormEvent } from "react";
import { Lock } from "lucide-react";

import { Button, Radio, Sheet } from "@/components/wf";
import type { Movement } from "@/components/ward-management/ward-model";
import {
  INTERMITTENT_INTERVAL_MINUTES,
  OBSERVATION_LEVELS,
  observationAt,
  observationIsRecorded,
  observationLevelName,
  type Observation,
} from "@/components/ward-management/ward-observation";
import { CHOOSE_INTERVAL_LINE } from "@/components/ward-management/pull-bed-facts";
import { legalFormName, SELECTABLE_LEGAL_FORMS } from "@/components/ward-management/ward-legal-forms";
import {
  legalFormChoicesByFit,
  legalFormStatusWarning,
  NO_LEGAL_FORM_CHOICE,
} from "@/components/ward-management/ward-legal-form-fit";
import {
  chooseFactsLine,
  pullAsksLegalForm,
  pullFactSource,
  pullFactSourceText,
} from "@/components/ward-management/pull-bed-facts";
import { speciallingGate } from "@/components/ward-management/ward-eligibility";
import { boardBedFits, fitReason, whyBedDoesNotFit, type BoardBed, type BoardPick } from "./ward-bed-board-logic";
import styles from "./ward-pull-then-arrive.module.css";

/** The lock line under a "not yet" Pull the bed. */
export const CHOOSE_BED_LINE = "Choose a bed first";

/** Beside a bed already held for this person (review P4-3). */
const HELD_FOR_THEM = "Held for them";

const pad = (bed: number) => String(bed).padStart(2, "0");

/** The legal form answers, "No form" first, in the picker's own order. */
const FORM_CHOICES: readonly { value: string; label: string }[] = [
  { value: NO_LEGAL_FORM_CHOICE, label: "No form" },
  ...SELECTABLE_LEGAL_FORMS.map((form) => ({ value: form.code, label: legalFormName(form) })),
];

/** A level a person can choose ("not recorded" is not a level). */
type ChosenLevel = (typeof OBSERVATION_LEVELS)[number];

/** MR-21: this ward's beds a person at the door could go into now. */
export function arrivalReadyBeds(beds: readonly BoardBed[]): BoardBed[] {
  return beds.filter((bed) => bed.status === "ready" && bed.heldFor === undefined && bed.preparing !== true);
}

/** The step's answer: the bed (when asked) and the observation level (when the record had none). */
export type PullStepChoice = { bedNumber?: number; observation?: Observation };

/** Which of this ward's ready beds the person is going into, and their level when none is recorded. */
export function PullBedChoiceSheet({
  movement,
  name,
  unitName,
  beds,
  isMixed,
  askBed,
  arriving = false,
  heldBed,
  riskLine,
  speciallingPlaces,
  onChoose,
  onCancel,
}: {
  movement: Movement;
  name: string;
  unitName: string;
  beds: readonly BoardBed[];
  isMixed: boolean;
  /** False for a row's Pull the bed: only the observation level is asked. */
  askBed: boolean;
  /** MR-21: they are here with no bed pulled, so only the bed is asked, and check-in follows. */
  arriving?: boolean;
  /** The bed this ward already holds for this person, if any. */
  heldBed?: number;
  /** D-332 item 5: the referral's ticked risks in words, shown above the observation choice. */
  riskLine?: string;
  /** This ward's authored specialling staff total; with none, the specialling sentence shows (information only). */
  speciallingPlaces: number;
  onChoose: (choice: PullStepChoice) => void;
  onCancel: () => void;
}) {
  const askLevel = !arriving && !observationIsRecorded(movement.observation);
  const askForm = !arriving && pullAsksLegalForm(movement);
  const [form, setForm] = useState("");
  const formChoices = legalFormChoicesByFit(movement.legalStatus, FORM_CHOICES);
  const formGroups = [
    { label: `Fits ${movement.legalStatus}`, choices: formChoices.fitting },
    { label: formChoices.fitting.length > 0 ? "Other choices" : undefined, choices: formChoices.rest },
  ].filter((group) => group.choices.length > 0);
  // Finding 78: a form that does not fit the status warns and never blocks.
  const formWarning =
    form === "" ? null : legalFormStatusWarning(movement.legalStatus, form === NO_LEGAL_FORM_CHOICE ? null : form);
  const pick: BoardPick = {
    kind: "movement",
    movementId: movement.id,
    name,
    secureBedNeeded: movement.security === "Secure",
  };
  // Review P4-3: the bed already held for them is theirs, so it is offered first and chosen. Its tile
  // reads Incoming (held) or Ready; an occupied, away or closed bed is never offered.
  const held =
    heldBed === undefined
      ? undefined
      : beds.find(
          (candidate) =>
            Number(candidate.bedNumber) === heldBed &&
            (candidate.status === "ready" || candidate.status === "incoming"),
        );
  // The Bed board's own rule: ready, not held for anyone, not being made ready, the right kind.
  const fitting = beds.filter((candidate) => candidate !== held && boardBedFits(beds, candidate, pick, isMixed));
  const offered = [
    ...(held ? [held] : []),
    // Someone already at the door goes into a ready bed even when none is the kind asked for (MR-21).
    ...(arriving && !held && fitting.length === 0 ? arrivalReadyBeds(beds) : fitting),
  ];
  const [bed, setBed] = useState<number | undefined>(held ? Number(held.bedNumber) : undefined);
  const [level, setLevel] = useState<ChosenLevel | "">("");
  // D-187 "Intermittent blank": "Check every" opens with nothing chosen.
  const [intervalMinutes, setIntervalMinutes] = useState<number | "">("");
  const closed = beds
    .filter((candidate) => candidate.status === "closed")
    .map((candidate) => Number(candidate.bedNumber));
  const closedLine =
    closed.length === 0
      ? undefined
      : closed.length === 1
        ? `Bed ${pad(closed[0]!)} is closed and not listed.`
        : `${closed.length} closed beds are not listed.`;
  const bedReady = !askBed || (bed !== undefined && offered.some((candidate) => Number(candidate.bedNumber) === bed));
  const bedLine = offered.length === 0 ? `No ready bed fits at ${unitName}.` : CHOOSE_BED_LINE;
  const lockLine =
    chooseFactsLine([
      ...(askForm && form === "" ? (["legalForm"] as const) : []),
      ...(askLevel && level === "" ? (["observation"] as const) : []),
    ]) ??
    (askLevel && level === "intermittent" && intervalMinutes === "" ? CHOOSE_INTERVAL_LINE : undefined) ??
    (bedReady ? undefined : bedLine);
  const ready = lockLine === undefined;
  // D-332 item 5: the specialling check's own sentence, only when the ward has no specialling staff.
  // Information only: it never locks the step (D-209 item 9).
  const speciallingGateNow = speciallingGate(level === "" ? movement.observation : observationAt(level), {
    speciallingCapacity: speciallingPlaces,
  });
  const speciallingLine = speciallingPlaces <= 0 && speciallingGateNow.need ? speciallingGateNow.detail : undefined;
  const levelSource = pullFactSourceText(pullFactSource(false, level !== "", "", "ward"));
  const formSource = pullFactSourceText(pullFactSource(false, form !== "", "", "ward"));

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!ready) return;
    const observation: Observation | undefined =
      !askLevel || level === ""
        ? undefined
        : level === "intermittent" && intervalMinutes !== ""
          ? { ...observationAt(level), intervalMinutes }
          : observationAt(level);
    onChoose({ ...(askBed ? { bedNumber: bed } : {}), ...(observation ? { observation } : {}) });
  }

  const missingWords = [...(askForm ? ["legal form"] : []), ...(askLevel ? ["observation level"] : [])];
  const description = arriving
    ? `No bed is pulled for ${name} at ${unitName}. Choose the bed they are going into, then check them in.`
    : askBed
      ? `No bed is pulled for ${name} at ${unitName}. Choose ${missingWords.map((words) => `their ${words} and `).join("")}the bed they are going into, then confirm the arrival.`
      : `No ${missingWords.join(" or ")} is recorded for ${name}. Choose ${missingWords.length > 1 ? "them" : "one"} before the bed is pulled at ${unitName}.`;

  return (
    <Sheet
      open
      onClose={onCancel}
      title={arriving ? "Choose the bed" : "Pull the bed"}
      description={description}
      testId="ward-pull-then-arrive"
    >
      <form onSubmit={submit} className={styles.form}>
        {askForm ? (
          <fieldset className={styles.fieldset} data-testid="ward-pull-then-arrive-legal-form">
            <legend className={styles.legend}>
              Legal form <span className={styles.source}>{formSource}</span>
            </legend>
            {/* Item 19 (30 Nov 2026 rulings, P42): the forms that fit the status first, the rest below. */}
            {formGroups.map((group) => (
              <div key={group.label ?? "all"} {...(group.label ? { role: "group", "aria-label": group.label } : {})}>
                {group.label ? <p className={styles.note}>{group.label}</p> : null}
                <div className={styles.choices}>
                  {group.choices.map((choice) => (
                    <Radio
                      key={choice.value}
                      className={styles.choice}
                      name={`ward-pull-form-${movement.id}`}
                      value={choice.value}
                      checked={form === choice.value}
                      onChange={() => setForm(choice.value)}
                      label={choice.label}
                    />
                  ))}
                </div>
              </div>
            ))}
            {formWarning ? (
              <p className={styles.note} role="status">
                {formWarning} You can still pull the bed.
              </p>
            ) : null}
          </fieldset>
        ) : null}
        {riskLine || speciallingLine ? (
          <p className={styles.note} data-testid="ward-pull-then-arrive-risks">
            {riskLine}
            {riskLine && speciallingLine ? " " : ""}
            {speciallingLine}
          </p>
        ) : null}
        {askLevel ? (
          <fieldset className={styles.fieldset} data-testid="ward-pull-then-arrive-observation">
            <legend className={styles.legend}>
              Observation level <span className={styles.source}>{levelSource}</span>
            </legend>
            <div className={styles.choices}>
              {OBSERVATION_LEVELS.map((choice) => (
                <Radio
                  key={choice}
                  className={styles.choice}
                  name={`ward-pull-observation-${movement.id}`}
                  value={choice}
                  checked={level === choice}
                  onChange={() => setLevel(choice)}
                  label={observationLevelName(choice)}
                />
              ))}
            </div>
            {level === "intermittent" ? (
              // Q36: kit radio choices, like the level above, rather than a browser drop-down; nothing
              // is chosen until the person picks one (D-187 "Intermittent blank").
              <fieldset
                className={`${styles.fieldset} ${styles.interval}`}
                data-testid="ward-pull-then-arrive-interval"
              >
                <legend className={styles.legend}>Check every</legend>
                <div className={styles.choices}>
                  {INTERMITTENT_INTERVAL_MINUTES.map((minutes) => (
                    <Radio
                      key={minutes}
                      className={styles.choice}
                      name={`ward-pull-interval-${movement.id}`}
                      value={String(minutes)}
                      checked={intervalMinutes === minutes}
                      onChange={() => setIntervalMinutes(minutes)}
                      label={`${minutes} minutes`}
                    />
                  ))}
                </div>
              </fieldset>
            ) : null}
          </fieldset>
        ) : null}
        {askBed ? (
          <fieldset className={styles.fieldset}>
            <legend className={styles.legend}>Bed</legend>
            {offered.length === 0 ? (
              <p className={styles.none}>{bedLine}</p>
            ) : (
              <div className={styles.choices}>
                {offered.map((candidate) => {
                  const number = Number(candidate.bedNumber);
                  return (
                    <Radio
                      key={number}
                      className={styles.choice}
                      name={`ward-pull-bed-${movement.id}`}
                      value={String(number)}
                      checked={bed === number}
                      onChange={() => setBed(number)}
                      label={
                        <span>
                          Bed {pad(number)}{" "}
                          <span className={styles.why}>
                            ·{" "}
                            {candidate === held
                              ? HELD_FOR_THEM
                              : boardBedFits(beds, candidate, pick, isMixed)
                                ? fitReason(candidate, pick, isMixed)
                                : whyBedDoesNotFit(candidate, pick, isMixed, beds)}
                          </span>
                        </span>
                      }
                    />
                  );
                })}
              </div>
            )}
            {closedLine ? <p className={styles.note}>{closedLine}</p> : null}
          </fieldset>
        ) : null}
        <div className={styles.foot}>
          <span className={ready ? undefined : styles.notYet}>
            <Button
              variant="pri"
              size="md"
              type="submit"
              data-placement-action
              disabledReason={lockLine}
              // "page": the lock line below already draws the reason at every width, so the kit
              // draws no second touch copy (check B4: "Choose a bed first" showed twice on a phone).
              reasonDisplay="page"
              onClick={(event) => {
                if (!ready) event.preventDefault();
              }}
            >
              {arriving ? "Use this bed" : "Pull the bed"}
            </Button>
            {ready ? null : (
              <span className={styles.lock} aria-hidden="true">
                <Lock size={12} strokeWidth={1.75} aria-hidden="true" />
                {lockLine}
              </span>
            )}
          </span>
          <Button variant="ghost" size="md" type="button" onClick={onCancel}>
            Cancel
          </Button>
        </div>
      </form>
    </Sheet>
  );
}
