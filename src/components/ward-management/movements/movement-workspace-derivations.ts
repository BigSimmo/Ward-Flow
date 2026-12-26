import {
  type DueSoonThresholds,
  formatInstantWithDay,
  type Instant,
  isTimePassed,
} from "@/components/ward-management/ward-clock";
import { escortText } from "@/components/ward-management/ward-model-movement-parts";
import {
  currentLegalDueAt,
  currentLegalPosition,
  currentLegalStanding,
  FORM_RECORDED_ENDED,
} from "@/components/ward-management/ward-legal-form-progression";
import {
  destinationNoLongerLawful,
  orphanedTransport,
  restrictionNotice,
  transportNeedState,
} from "@/components/ward-management/ward-derivations";
import {
  changeReasonLabels,
  ESCALATION_CONTACTS,
  ESCALATION_RECORDED_ONLY,
  escalationContactLabel,
} from "@/components/ward-management/ward-change-reasons";
import { legalFormNameLabelFirst } from "@/components/ward-management/ward-legal-forms";
import { typedTimePhrase } from "@/components/ward-management/legal-forms/legal-time-as-typed";
import { DECLINE_REASON_LABELS } from "@/components/ward-management/ward-referrals";
import {
  MOVEMENT_STAGES,
  stepBackReasonLabels,
  type DeclineReason,
  type LegalForm,
  type Movement,
  type MovementStage,
  type Unit,
} from "@/components/ward-management/ward-model";
import { type WardChipLevel } from "@/components/ward-management/ward-chip";
import { movementOriginLabel } from "@/components/ward-management/ward-movement-origin";
import { movementProgressText, type MovementPresentation } from "../ward-partial-view-presenters";
import { refusalDeclines } from "@/components/ward-management/ward-waitlist";

/**
 * Task 10 (spec item 8). `changeReasonLabels` covers the four reason lists in
 * `ward-change-reasons.ts` but not `DeclineReason` — declines are a fifth, older fixed list
 * (`DECLINE_REASONS` in `ward-model.ts`) that predates that file. Same discipline: chosen, never
 * typed, operational and content-free, never a raw snake_case code on screen.
 */
/**
 * WHAT A STAGE TRANSITION'S REASON IS CALLED IN WORDS — across all five events that write one.
 *
 * 🔴 **THIS LINE PRINTED `the_bed_was_lost` ON A COORDINATOR'S SCREEN.** `StageChange.reason` is a
 * plain `string` because five events write it from FOUR different closed reason lists, and the
 * timeline rendered it raw — three lines above `statusChanges`, which looks its own reason up in
 * `changeReasonLabels` correctly, and directly below the file's own docblock complaining that
 * `declineReasonLabels` "sat unused twelve lines away in this very file". The same defect, the
 * same file, the same day it was written down.
 *
 * It was invisible until 2026-09-06 only because the one fixture path that reaches it needs a
 * control that did not exist. `DECLINE` and `RELEASE_PULL` reach it too.
 *
 * ⚠️ **NO TEXT IS AUTHORED HERE.** Every label comes from the map that already owns that list —
 * this resolves, it does not name. Authoring a fifth vocabulary would be the "two places for one
 * fact" this project forbids, and `tests/ward-console-timeline-reasons.test.ts` pins that every
 * reason the reducer can write is covered by one of these four.
 *
 * ⚠️ **A MISS RETURNS `undefined`, AND THE CALLER THEN PRINTS THE FACT WITHOUT THE REASON. Never
 * `?? reason`.** A fallback to the raw value is the defect this function exists to remove, and it
 * would reappear the moment a fifth list was added — silently, on the one screen that gets printed
 * into a review of a patient who came to harm.
 */
export function stageChangeReasonLabel(reason: string): string | undefined {
  /*
   * The three maps that between them own every reason list a stage transition can be written
   * with. `withdrawalReasonLabels` is deliberately NOT among them: no event writes a
   * `WithdrawalReason` into a `stageChange`, and its line renders that map directly under a
   * total `Record` the compiler checks. A map in this chain that nothing needs is one more way
   * for a shared key to resolve to the wrong list's wording — which
   * `tests/ward-console-timeline-reasons.test.ts` also checks cannot happen among these three.
   */
  const maps: Record<string, string>[] = [changeReasonLabels, declineReasonLabels, stepBackReasonLabels];
  for (const map of maps) {
    const label = map[reason];
    if (label !== undefined) return label;
  }
  return undefined;
}

/** D-78: the one decline label table, shared with the referral screens. */
export const declineReasonLabels: Record<DeclineReason, string> = DECLINE_REASON_LABELS;

/**
 * The "label (code) · …" line for a legal form, shared by the readiness card and the legal
 * panel below. Neither a Form 1A nor a Form 3B carries a `dueAt` in this model (see `LegalForm`'s
 * own doc comment in ward-model.ts) — this states that absence explicitly rather than ever
 * formatting an undefined instant, which is how "due NaN:NaN" would ship.
 *
 * The wording is deliberately "no deadline recorded", not "no statutory deadline". It reports
 * what THIS RECORD holds, which is all we can verify. "No statutory deadline" asserts what the
 * Mental Health Act requires, and that is a legal claim this prototype is not entitled to make in
 * either direction — asserting an absence is the same overreach as asserting the seven-day figure
 * that was deleted on 2026-08-23.
 *
 * `formatInstantWithDay`, never `formatInstant`: a bare clock face discards the day, so a deadline
 * that has rolled past midnight prints unchanged and now reads as hours in the future rather than
 * hours overdue — observed on WF-004 (movement-workspace-review-2026-09-04.md, finding 3). A
 * breached deadline also says so in words, from `clockState`, because the wrong-day clock face is
 * exactly the kind of silent wrongness this line must not repeat with a silent breach.
 */
/** `dayZero` dates a typed time on another day (D1, D-93); left out, it never shows an age. */
export function legalFormReadinessLine(legalForm: LegalForm, now: Instant, dayZero?: Date): string {
  // A code this model holds no label for — Form 3D — is named by its code alone, never by a
  // guessed expansion and never by the word "undefined".
  const named = legalFormNameLabelFirst(legalForm);
  // Audit H4 (14 Nov 2026): the one current legal position. A form a person recorded as ended keeps
  // its typed end as history only, so this line never reads it as live.
  const position = currentLegalPosition({ legalForm });
  if (position.ended) return `${named} · ${FORM_RECORDED_ENDED.toLowerCase()}`;
  if (position.dueAt === undefined) return `${named} · no end time recorded`;
  // Legal times only as typed (31 Oct 2026): "ends 15:42 as typed", or "ended … as typed" once
  // passed, which still says the breach in words; never "1h 15m overdue".
  return `${named} · ${typedTimePhrase(position.dueAt, now, dayZero)}`;
}

/**
 * WHEN THIS MOVEMENT REACHED A GIVEN STAGE, or `undefined` when nothing recorded it.
 *
 * ⚠️ `stageChanges` FIRST, ALWAYS. It is the only field that records a stage transition as such;
 * the per-stage fields below are the model's older, partial coverage of the same events and exist
 * for the stages `stageChanges` may not carry on a hand-authored fixture.
 *
 * ⚠️ FOUR OF THE SEVEN STAGES HAVE NO TIMESTAMP FIELD AT ALL — `pulled`, `handover_ready`, and
 * `destination_review`/`arrived` in some shapes. That is why this returns `undefined` rather than
 * substituting `openedAt` or `now`: a completed step whose time nobody recorded says so in words
 * on screen. A guessed instant would be indistinguishable from a recorded one.
 */
/**
 * Exported ONLY so `tests/ward-stage-reached-at.test.ts` can drive the real function.
 *
 * ⚠️ IT WAS PRIVATE, AND THE TEST MIRRORED IT — WHICH GUARDED NOTHING. A re-implementation
 * agrees with itself forever: reverting either decision below left every behavioural assertion
 * green, because they were exercising the copy. Measured, not assumed — the mutation caught only
 * the source-text pin. Exporting deletes the mirror and the whole class of drift with it.
 */
/**
 * WHAT TO SAY WHEN A MOVEMENT'S RECORDED ORIGIN DEPARTMENT CANNOT BE RESOLVED.
 *
 * ⚠️ IT NAMES THE ID, AND IT NEVER SAYS "NOT RECORDED". `Movement.originEdId` is a REQUIRED
 * `string`, so an origin id is always recorded; `allEmergencyDepartments().find(...)` returns
 * `undefined` only when that recorded id matches no department. Saying "no origin department is
 * recorded" therefore reports the wrong absence entirely — a lookup miss dressed as a missing
 * record — and sends whoever reads it to look for the wrong thing.
 *
 * The wording is not new. Five other surfaces already render exactly this sentence for exactly this
 * case (`escalation-board`, `handover-page`, `officer-screen`, `patient-search`, `live-tracker`).
 * This file was the sixth and said something else, in TWO places.
 *
 * ⚠️ AND THE SECOND PLACE IS THE POINT. One site was reported to me; the other was fifteen lines
 * from a row I had repaired earlier the same night in the same panel. **When you repair a row, read
 * the panel. When you repair a panel, read the page.** A function, rather than a sixth and seventh
 * copy of the string, is what makes the next site inherit this instead of re-earning it.
 */
/**
 * Which figures carry amber, and which urgent fact the ceiling withheld.
 *
 * 🔴 **EXTRACTED SO THE PROPERTY CAN BE TESTED OVER EVERY COMBINATION, not over whichever one the
 * fixture happens to produce.** While this lived inline it was reachable only through a patient who
 * met all three conditions at once, so the case it exists for — the sickest movement on the board —
 * was the single hardest case to construct and therefore the one nobody checked.
 *
 * ⚠️ **`WardFigureStrip` THROWS above two flagged tiles**, and that ceiling is deliberate: amber
 * means "look here" and directs the eye nowhere when everything carries it. So a third urgent fact
 * cannot be given amber. Before 2026-09-06 it was simply dropped and nothing said so, which made
 * the screen assert "these two are the urgent things" on the one patient for whom three were.
 *
 * ⚠️ **A REORDER IS NOT A FIX.** Whichever key sorts third still vanishes; only the identity of the
 * vanished fact changes. What this returns instead is the withheld fact BY NAME, for the caller to
 * state in words — the ceiling keeps deciding the colour and stops deciding what the reader is told.
 *
 * Order is the owner's ruling, 2026-09-06: a breached deadline, then the declines, and the expired
 * hold yields. A refusal is a fact a coordinator must act on; an expired hold is usually already
 * known to whoever let it expire.
 */
export const URGENT_FIGURE_FLAG_CEILING = 2;

export function urgentFigureFlags(conditions: { deadlineBreached: boolean; declined: boolean; pullExpired: boolean }): {
  flagged: Set<string>;
  withheldFlags: string[];
} {
  const labels: Record<string, string> = {
    deadline: "the passed end time on the legal form",
    declines: "the wards that have declined",
    pull: "the pull on the bed, which has run out",
  };
  const urgent = [
    conditions.deadlineBreached ? "deadline" : undefined,
    conditions.declined ? "declines" : undefined,
    conditions.pullExpired ? "pull" : undefined,
  ].filter((key): key is string => key !== undefined);

  return {
    flagged: new Set(urgent.slice(0, URGENT_FIGURE_FLAG_CEILING)),
    withheldFlags: urgent.slice(URGENT_FIGURE_FLAG_CEILING).map((key) => labels[key] ?? key),
  };
}

/**
 * ⚠️ **The sentence comes from `ward-absence-labels.ts` — Ward Lead's 2026-09-11 ruling.** This
 * function used to spell it out, and `tests/ward-origin-department-absence.test.ts` pinned that
 * spelling as correct while describing it as the wording "five sibling surfaces render
 * independently". 🔴 **Five surfaces rendering one sentence independently is what made the ruling
 * un-appliable: no one of them could move without disagreeing with the other four.**
 *
 * **It takes no `name` argument because it never had one** — this helper is called where the lookup
 * has already failed, so the unresolved branch is the only branch.
 */
export function unresolvedOriginDepartment(movement: Movement): string {
  return movementOriginLabel(movement, undefined);
}

export function stageReachedAt(movement: Movement, stage: MovementStage): Instant | undefined {
  /*
   * 🔴 `findLast`, NOT `find` — THE CURRENT VISIT, NOT THE FIRST ONE EVER.
   *
   * A movement can return to an earlier stage and reach it again: accept, withdraw the acceptance,
   * re-refer, re-accept. `find` returns the FIRST `accepted_awaiting_bed` transition, so the
   * current-step sentence dated the movement from the decision that was WITHDRAWN, while
   * `acceptedAt` beside it held the newer one. Two fields on one screen disagreeing, with the
   * older one presented as the current state.
   */
  const recorded = movement.stageChanges.findLast((change) => change.to === stage);
  if (recorded) return recorded.at;
  if (stage === "placement_requested") return movement.openedAt;
  if (stage === "destination_review") return movement.referredAt;
  if (stage === "accepted_awaiting_bed") return movement.acceptedAt;
  /*
   * 🔴 `collectedAt`, NOT `enRouteAt`. The reducer enters `moving` on `PATIENT_COLLECTED`
   * (ward-flow-reducer.ts case at 1584, `stage: "moving"` at 1595) — never on
   * `TRANSPORT_EN_ROUTE`, which leaves the movement at `handover_ready`. So `enRouteAt` is the
   * time the CREW set off, not the time the PATIENT began moving, and it is always the earlier of
   * the two.
   *
   * Measured on the seeded fixture: three movements carry both and all three differ —
   * WF-006 en route -15 / collected -7, WF-007 -25 / -10, WF-014 -10 / -4. The workspace was
   * claiming WF-006 had been moving for eight minutes longer than it had.
   *
   * No fallback to `enRouteAt`: a movement with transport en route but not collected has not
   * reached `moving` at all, so there is no time to report. `undefined` makes the screen say the
   * step's time was not recorded, which is true — and the doc comment above is explicit that a
   * guessed instant would be indistinguishable from a recorded one.
   */
  if (stage === "moving") return movement.transport?.collectedAt;
  if (stage === "arrived") {
    if (movement.transport?.arrivedAt !== undefined) return movement.transport.arrivedAt;
    return movement.closure?.outcome === "arrived" ? movement.closure.at : undefined;
  }
  return undefined;
}

export type StepState = "done" | "current" | "stopped" | "ahead";

/**
 * ONE PLAIN SENTENCE PER STEP, and every absence is one of them.
 *
 * Leads with what is still true and only then names what is missing — "reached, but no time was
 * recorded" describes the patient; "no time recorded" alone describes the database.
 */
export function trackStepSentence(movement: Movement, state: StepState, at: Instant | undefined, now: Instant): string {
  if (state === "ahead") return "Not reached.";
  if (state === "stopped") {
    const stopped = movement.closure
      ? `Stopped here: ${movement.closure.reason}.`
      : "Stopped here. No reason recorded.";
    return at === undefined ? `${stopped} No time recorded.` : `${stopped} Reached ${formatInstantWithDay(at, now)}.`;
  }
  if (state === "current") {
    return at === undefined ? "Current. No time recorded." : `Current since ${formatInstantWithDay(at, now)}.`;
  }
  return at === undefined ? "Passed. No time recorded." : `Passed ${formatInstantWithDay(at, now)}.`;
}

export type Attention = { key: string; who: string; chip: string; level: WardChipLevel; say: string };

/**
 * WHAT IS WRONG WITH THIS ONE MOVEMENT, as sentences — the panel that did not exist before
 * 2026-09-04 and the largest single gain on this page.
 *
 * ⚠️ EVERY ITEM IS A LOCATOR PLUS ONE PLAIN SENTENCE SAYING WHAT IS WRONG AND WHAT IT MEANS. Not a
 * count, not a badge, not a coloured bar. Six of the eleven review findings were things this page
 * held in a field and never said out loud — an expired bed pull, an escort requirement, a stalled
 * referral, an unlawful destination, an unanswered transport question, a breached deadline.
 *
 * ⚠️ NOTHING HERE IS RAISED ON A CLOSED MOVEMENT. An expired bed pull on a movement that closed
 * two hours ago is not something anybody can act on, and listing it as attention would send a
 * coordinator to chase a patient who is not there. The closed case gets one item saying so.
 */
/**
 * ⚠️ **THE ONE ITEM IN THIS RAIL ABOUT A REAL VEHICLE.** Everything else here is a fact about a
 * record; this is an ambulance and a crew, dispatched against a bed that has gone back to the ward.
 * Ward Lead, 2026-09-06: *"That is not a stale record — it is a real vehicle and a real crew."*
 *
 * It is `urgent` for that reason and not because orphaned records are important in general.
 */
function orphanedTransportAttention(movement: Movement): Attention | undefined {
  const orphan = orphanedTransport(movement);
  if (orphan === undefined) return undefined;
  return {
    key: "orphaned-transport",
    who: `Transport booked with ${orphan.provider}`,
    chip: orphan.kind === "pull_released" ? "No bed pulled" : "Record behind",
    // `stalled`, not `urgent`: a stage correction never released a bed, so this one needs a
    // person to check rather than to act. `WardChipLevel` has no "attention" member — the ladder is
    // urgent / stalled / routine / accepted / enroute / cancelled.
    level: orphan.kind === "pull_released" ? "urgent" : "stalled",
    say:
      orphan.kind === "pull_released"
        ? `The bed was given back to the ward but the job was not cancelled. ${orphan.provider} is ` +
          `still recorded as collecting this patient. Cancel it below.`
        : `The recorded stage has been moved back behind the booking, so this page can no longer say ` +
          `a bed is pulled. Correcting a stage does not release a bed, so the ward may still have a ` +
          `bed pulled — check with them before cancelling ${orphan.provider}.`,
  };
}

export function attentionItems({
  movement,
  units,
  now,
  thresholds,
  destination,
  open,
  blockerIsActive,
  presentation,
  dayZero,
}: {
  movement: Movement;
  units: Unit[];
  now: Instant;
  thresholds: DueSoonThresholds;
  destination: Unit | undefined;
  open: boolean;
  blockerIsActive: boolean;
  presentation?: MovementPresentation;
  /** The board's day 0, so a typed legal time on another day prints its date (D1, D-93). */
  dayZero?: Date;
}): Attention[] {
  if (!open) {
    /*
     * ⚠️ THE REASON IS DELIBERATELY NOT REPEATED HERE. The closure panel directly above states it
     * as the page's dominant line, and the step track states it again at the step it stopped on.
     * A third copy in the rail was on screen for ten minutes on 2026-09-04 and read as three
     * different systems each noticing the same thing — this says what the rail is FOR on a closed
     * movement instead: nothing to chase, and which checks were therefore not run.
     */
    return [
      {
        key: "closed",
        who: "Nothing to chase",
        chip: movement.closure?.outcome === "arrived" ? "Arrived" : "Closed",
        level: movement.closure?.outcome === "arrived" ? "accepted" : "cancelled",
        say: "Closed, so no checks are raised.",
      },
    ];
  }

  const items: Attention[] = [];
  /*
   * ⚠️ FIRST IN THE RAIL, DELIBERATELY. This is the only item here about a real vehicle rather than
   * about a record, and Ward Lead ruled it the most serious thing found on 2026-09-06. Pushed
   * before every other check so it cannot be read after four record-keeping notes.
   */
  const orphaned = orphanedTransportAttention(movement);
  if (orphaned) items.push(orphaned);

  if (
    presentation?.kind === "unavailable" ||
    (presentation?.kind === "sender" && ["none_found", "escalated"].includes(presentation.progress))
  ) {
    const progress = movementProgressText(presentation)!;
    items.push({ key: "sender-progress", who: "Overall progress", chip: progress, level: "routine", say: progress });
  }

  // Audit H4 (14 Nov 2026): the typed expiry still in force, in the Settings bands every legal screen
  // uses (D-210 (Josh, 14 Nov 2026), ruling 3). Never "Overdue": a legal time reads as typed, with
  // the Forms page's own words. A form a person recorded as ended raises nothing here.
  const deadline = currentLegalDueAt(movement);
  const standing = currentLegalStanding(movement, now, thresholds);
  if (movement.legalForm && deadline !== undefined && standing !== "later" && standing !== "none") {
    items.push({
      key: "deadline",
      who: legalFormNameLabelFirst(movement.legalForm),
      chip: standing === "passed" ? "Form end time passed" : standing === "urgent" ? "Act now" : "Ending soon",
      level: standing === "soon" ? "stalled" : "urgent",
      say:
        standing === "passed"
          ? `The form ${typedTimePhrase(deadline, now, dayZero)}. Not recorded as dealt with.`
          : `The form ${typedTimePhrase(deadline, now, dayZero)}.`,
    });
  }

  if (movement.pullExpiresAt !== undefined && isTimePassed(movement.pullExpiresAt, now)) {
    items.push({
      key: "pull",
      who: destination ? `Bed pulled at ${destination.name}` : "Bed pulled for this patient",
      chip: "Pull expired",
      level: "urgent",
      // D-187: a pull is never released automatically; a person releases it. The time limit passing
      // changes nothing in the engine, so this never says the bed may have gone.
      say: `The pull time limit passed at ${formatInstantWithDay(movement.pullExpiresAt, now)}. The bed stays pulled until someone releases it.`,
    });
  }

  // D-189 item 9(a): never raised while every ward's authorisation is "not stated" (Q42 unsigned).
  const unlawful = destinationNoLongerLawful(movement, units);
  if (unlawful) {
    items.push({
      key: "unlawful",
      who: unlawful.name,
      chip: "Not set up for involuntary admissions (demo)",
      level: "urgent",
      say: `This patient's legal status now needs a ward set up for involuntary admissions (demo), and the ward that accepted them is not one. The placement needs revisiting before they travel.`,
    });
  }

  const restriction = destination ? restrictionNotice(movement, destination) : undefined;
  if (restriction) {
    items.push({
      key: "restriction",
      who: destination ? destination.name : movement.id,
      chip: restriction.level === "voluntary_on_locked" ? "Legal risk" : "More restrictive",
      level: restriction.level === "voluntary_on_locked" ? "urgent" : "stalled",
      say: `${restriction.text}.`,
    });
  }

  if (movement.transport?.escortRequired === true) {
    items.push({
      key: "escort",
      who: `Transport — ${movement.transport.provider}`,
      chip: escortText(movement.transport),
      level: "stalled",
      say: "Must not travel unescorted. An escort is not recorded as arranged.",
    });
  }

  if (
    (!presentation || presentation.kind === "record") &&
    refusalDeclines(movement).length > 0 &&
    movement.acceptedUnitId === undefined
  ) {
    items.push({
      key: "stalled",
      who: `${refusalDeclines(movement).length} ward${refusalDeclines(movement).length === 1 ? "" : "s"} declined`,
      chip: "Stalled",
      level: "stalled",
      say: `${refusalDeclines(movement).length} ward${refusalDeclines(movement).length === 1 ? "" : "s"} declined, none accepted.`,
    });
  }

  if ((!presentation || presentation.kind === "record") && movement.escalation) {
    items.push({
      key: "escalation",
      who: escalationContactLabel(movement.escalation.contact),
      chip: "Escalated",
      level: "stalled",
      say: `Escalated to ${escalationContactLabel(movement.escalation.contact)} at ${formatInstantWithDay(movement.escalation.at, now)}. ${
        movement.escalation.contact === ESCALATION_CONTACTS[0] ? ESCALATION_RECORDED_ONLY : "No answer recorded."
      }`,
    });
  }

  /*
   * ═══ THE TWO TRANSPORT PROMPTS, AND THEY COVER DISJOINT STAGES ON PURPOSE ═══
   *
   * Before a bed is pulled, the open question is whether this patient needs transport at all.
   * Once a bed IS pulled, the open question is why nobody has booked it — a different sentence to
   * a different person, and `TR-D4`'s whole subject.
   *
   * ⚠️ **THEY MUST NOT BOTH FIRE.** Two attention items about transport, on one movement, at one
   * moment, is the failure this rail was corrected for in September: a coordinator reads them as
   * two systems each noticing something and trusts neither. The stage boundary below is what makes
   * them exclusive, and it is `pulled` for both so no stage falls between them.
   */
  const pulledIndex = MOVEMENT_STAGES.indexOf("pulled");
  const stageIndex = MOVEMENT_STAGES.indexOf(movement.stage);

  // Only once a destination has accepted: before that, "nobody has said whether transport is
  // needed" is the ordinary state of a movement nobody has placed yet, and raising it as attention
  // on every fresh referral is how an attention panel stops being read.
  if (
    transportNeedState(movement) === "not_recorded" &&
    movement.transport === undefined &&
    stageIndex >= MOVEMENT_STAGES.indexOf("accepted_awaiting_bed") &&
    stageIndex < pulledIndex
  ) {
    items.push({
      key: "transport-need",
      who: "Transport",
      chip: "Unanswered",
      level: "routine",
      say: "Not recorded whether this patient needs transport.",
    });
  }

  /*
   * 🔴 **`TR-D4`'s PROMPT, AND IT IS THE MITIGATION FOR A COST THE OWNER ACCEPTED.** `TR-D1` puts
   * booking on the SENDING team, and its recorded cost is that they have the weakest reason to
   * chase it — the patient is leaving them either way. `TR-D4` is the answer: *"the receiving
   * ward, which knows when it is ready, triggers them"*, so they are not relying on their own
   * memory. **`TR-D1` shipped. Its mitigation did not**, and the ledger's own status audit named
   * this as the one row to act on.
   *
   * ⚠️ **NO NEW EVENT AND NO NEW FIELD, WHICH IS THE WHOLE POINT OF THE PROPOSAL THIS CAME FROM.**
   * The readiness signal already exists and it is `PULL_PATIENT` — refused when the ward has no
   * allocatable bed, refused when every free bed is still being made ready, refused when
   * specialling capacity would be exhausted. A `SIGNAL_READY` event would be a second act meaning
   * the same thing at strictly lower safety. **The pull is already recorded, with a time. What was
   * missing was somebody being told.**
   *
   * ⚠️ **NOT RAISED WHEN SOMEBODY HAS ANSWERED THAT NO TRANSPORT IS NEEDED.** That is an answer,
   * not a gap, and prompting a booking against it would be the software overriding a person.
   *
   * ⚠️ **AND IT SENDS THE READER TO THE WARD BEFORE THE PROVIDER — OWNER RULING 17, 2026-09-06,
   * read at source before this was written.** *"It stays a convenience, and a 'confirm with the
   * ward' step goes on any placement action."* His reasoning is the hazard it settles: **a good
   * board becomes the source of truth without anybody deciding it has.** He has decided it has not.
   *
   * **This prompt is exactly the shape that ruling is about.** It reads a bed off the board and
   * tells somebody to commit a vehicle to it — and the board can be behind: `RELEASE_PULL` hands
   * the bed back and this page has to be looked at to know. A booking made on a stale figure is a
   * real crew dispatched to a bed that is gone, which is the defect the orphaned-job surface below
   * exists to catch AFTER the fact. **Confirming first is what stops it happening.**
   *
   * ⚠️ **IT BOUNDS THE CLAIM, NOT THE CARE.** The ruling does not license treating this figure as
   * unimportant, and the sentence must not read as "this number is probably wrong" — it reads as
   * "ring them, then book".
   */
  if (movement.transport === undefined && stageIndex >= pulledIndex && transportNeedState(movement) !== "not_needed") {
    const answered = transportNeedState(movement) === "needed";
    items.push({
      key: "book-transport",
      who: "Transport",
      chip: "Not booked",
      level: "urgent",
      say: answered
        ? `${destination ? `${destination.name} has` : "The ward has"} a bed pulled for this patient and transport is recorded as needed, but no job has been raised. The sending team books it. ${CONFIRM_WITH_THE_WARD}`
        : `${destination ? `${destination.name} has` : "The ward has"} a bed pulled for this patient and no transport job exists. Whether transport is needed is not recorded; that answer is owed first. ${CONFIRM_WITH_THE_WARD}`,
    });
  }

  if (blockerIsActive) {
    items.push({
      key: "blocker",
      who: "Recorded by hand",
      chip: "Blocked",
      level: "stalled",
      say: `“${movement.blocker}”`,
    });
  }

  return items;
}

/**
 * ⚠️ **OWNER RULING 17, 2026-09-06 — THE ONE THAT BOUNDS EVERY OTHER ONE.** *"It stays a
 * convenience, and a 'confirm with the ward' step goes on any placement action."* The hazard he
 * settled is drift: **a good board becomes the source of truth without anybody deciding it has.**
 *
 * One constant rather than a sentence retyped per prompt — his ruling, and two wordings of it would
 * be two rulings. Named so any future placement prompt can carry the same words without rediscovering
 * that this is a ruling rather than a nicety.
 */
const CONFIRM_WITH_THE_WARD =
  "Ring the ward and confirm the bed before booking — this board is a convenience, not the record.";
