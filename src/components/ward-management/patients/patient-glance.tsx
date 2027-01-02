"use client";

// PT1 (Current Issues, Josh 3 Nov 2026, "yes to all recommendations"): the patient page leads with
// the facts a psychiatric team must check before acting. Round 2 (Josh's brief, 21:40Z: action led,
// no information overload): only the safety facts lead. Legal, observation and risk always show,
// and Alerts shows only when there is one. Community team, care coordinator and GP are people you
// call, so they live once, in Who to call, with their numbers. Diagnosis sits in Details. Every
// value is a recorded fact shown as recorded, never scored or inferred.
import { CircleAlert, Eye, Flag, Scale } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { StatusGlyph, type WfTone } from "@/components/wf";
import type { Admission } from "@/components/ward-management/ward-admissions";
import type { LeaveBed, Movement } from "@/components/ward-management/ward-model";
import type { Patient } from "@/components/ward-management/ward-patients";
import { isConstantObservation, observationSummary } from "@/components/ward-management/ward-observation";
import { examinationOutcomeShort } from "@/components/ward-management/ward-legal-forms";
import { NO_CURRENT_ORDER_RECORDED, recordedRiskWords } from "@/components/ward-management/ward-recorded-facts";
import type { FormTimeLeft } from "@/components/ward-management/legal-forms/legal-form-time-left";
import {
  FORM_RECORDED_ENDED,
  formProgressionPhrase,
  legalEndMissing,
  legalFormEnd,
  NEXT_FORM_TO_RECORD,
  NO_END_TIME_RECORDED,
} from "@/components/ward-management/ward-legal-form-progression";
import { absenceWords } from "@/components/ward-management/ward-absence-words";
import type { PatientMode } from "./patient-mode";
import { patientLegalNow, type PatientLegalNow } from "./patient-now-adapter";
import { interpreterRequired } from "./patient-flight-header";
import styles from "./patient-glance.module.css";

/**
 * The state tags Josh asked for (PT1). The mode words still say the finer state. A9-20(a): a person
 * whose only open record is a referral still waiting for triage reads "Referral waiting for triage".
 */
export type PatientStateTag =
  | "In ED"
  | "Inpatient"
  | "In placement"
  | "Planned admission"
  | "Community active"
  | "Referred"
  | "Referral waiting for triage"
  | "Not active";

export function patientStateTag({
  mode,
  movement,
  communityActive,
  openWork,
  waitingForTriage = false,
  voluntary = false,
}: {
  mode: PatientMode;
  movement?: Movement;
  communityActive: boolean;
  /**
   * A16-11 (Josh, 13 Nov 2026): open records the journey and ward stay do not show. "bed" is a
   * referral awaiting a ward's answer, an accepted ward referral with no movement yet, or a booked
   * planned admission; "community" is a referral awaiting only a community team's answer.
   */
  openWork?: "bed" | "planned" | "community";
  /** A9-20(a): a referral for this person is queued and not yet triaged (`referralWaitingForTriage`). */
  waitingForTriage?: boolean;
  /** D-493: recorded Voluntary, so an absence is amber, not red. */
  voluntary?: boolean;
}): { tag: PatientStateTag; tone: WfTone } {
  if (mode === "find" || mode === "held") {
    // Still waiting at the emergency department until the bed is pulled and they move.
    return movement?.originEdId !== undefined
      ? { tag: "In ED", tone: "warning" }
      : { tag: "In placement", tone: "info" };
  }
  if (mode === "transit") return { tag: "In placement", tone: "info" };
  if (mode === "ward" || mode === "leave" || mode === "awol" || mode === "ed") {
    return { tag: "Inpatient", tone: mode === "awol" ? absenceWords(voluntary).tone : "success" };
  }
  // A person with an open referral or booking is never "Not active" (A16-11). A bed being sought
  // leads; a community team caring for them comes before a community referral awaiting an answer.
  if (openWork === "bed") return { tag: "In placement", tone: "info" };
  // WORDS-25: a booked planned admission is not yet in placement, as the card below says.
  if (openWork === "planned") return { tag: "Planned admission", tone: "info" };
  if (communityActive) return { tag: "Community active", tone: "success" };
  if (openWork === "community") return { tag: "Referred", tone: "info" };
  // A9-20(a): the same words as the status card, in place of "Not active" only.
  if (waitingForTriage) return { tag: "Referral waiting for triage", tone: "info" };
  return { tag: "Not active", tone: "neutral" };
}

type GlanceTile = {
  key: string;
  icon: LucideIcon;
  label: string;
  value: ReactNode;
  sub?: ReactNode;
  /** Glyph tone only; the words stay neutral. */
  tone?: WfTone;
  /** Quiet ink for a value that says nothing is recorded. */
  quiet?: boolean;
  /** Opens where the fact is kept (Forms, Details). */
  onOpen?: () => void;
  /** A quiet text action under the fact, above the tile's open cover (Record CTO). */
  action?: { label: string; onClick: () => void; disabledReason?: string; testId: string };
  openLabel?: string;
  /** Q3 (26 Dec 2026): the same fact from another source, each with its own source and day. */
  more?: readonly GlanceFact[];
};

/** One recorded fact with where and when it was recorded ("From triage, 26 Dec"). */
export type GlanceFact = { words: string; source: string; flagged?: boolean };

export type PatientGlanceProps = {
  mode: PatientMode;
  patient?: Patient;
  movement?: Movement;
  /** D-186 Q7: the page's one legal reading, shared with the Legal now card. */
  legalNow?: PatientLegalNow;
  admission?: Admission;
  leaveBed?: LeaveBed;
  /** D-493: recorded Voluntary, so an absence reads "Not back from leave". */
  voluntary?: boolean;
  /** The stay is shown with ward and dates only to this desk (H-0096). */
  stayWithheld?: boolean;
  /** The form's typed expiry, when one is in force ("Ends 15:42 as typed"). */
  formTimeLeft?: FormTimeLeft;
  /** Risk flags as the referral recorded them. Undefined when no referral is on record. */
  riskFlags?: readonly string[];
  /** D-332 item 4: the sender's own "No known risks" answer. */
  noKnownRisks?: boolean;
  /** Q3: the legal status the referral recorded. `open` when no placement has started from it. */
  referralLegal?: GlanceFact & { open?: boolean };
  /** Q3: the last signed triage's risk and legal status, and what opens it to read. */
  triageRisk?: GlanceFact;
  triageLegal?: GlanceFact;
  onOpenTriage?: () => void;
  /** When the referral holding the flags was raised, in words ("1 Nov"). Always shown (H10). */
  riskFlagsWhen?: string;
  /** The movement names a referral this desk cannot see (H10): say so, show nothing from it. */
  riskNotShared?: boolean;
  /** Health alerts the record holds (allergies and the like), in their own words. */
  healthAlerts?: readonly string[];
  onOpenForms?: () => void;
  onOpenDetails?: () => void;
  /** Note 5 (Josh, 9 Nov 2026): Record CTO is a quiet line in Legal, not a button in the header. */
  recordCto?: { onClick: () => void; reason?: string };
};

/** MR-12 (D-170 item 3): an examination that made no order is said beside the form, which stays as recorded. */
function noOrderWords(movement: Movement | undefined): string | undefined {
  const outcome = movement?.examination?.outcome;
  return outcome === "revoked" ? `${examinationOutcomeShort(outcome)} at the examination` : undefined;
}

const PLACING: readonly PatientMode[] = ["find", "held", "transit"];
const ON_STAY: readonly PatientMode[] = ["ward", "leave", "awol", "ed"];

function legalTile({
  patient,
  movement,
  legalNow,
  formTimeLeft,
  mode,
  onOpenForms,
  recordCto,
  referralLegal,
  triageLegal,
  stayWithheld,
}: PatientGlanceProps): GlanceTile {
  // D-186 Q7 (audit A9-31): the status, form and community order come from the page's one legal
  // reading, the same value the Legal now card reads. A band drawn on its own (tests) reads its
  // movement through the same rule.
  const legal = legalNow ?? patientLegalNow({ liveMovement: movement, patient });
  const status = legal.status;
  const cto = legal.communityOrder;
  const open = (PLACING.includes(mode) || ON_STAY.includes(mode)) && mode !== "idle";
  const base = { key: "legal", icon: Scale, label: "Legal", onOpen: onOpenForms, openLabel: "Open legal forms" };
  const more = (...facts: (GlanceFact | undefined)[]) => {
    const shown = facts.filter((fact): fact is GlanceFact => fact !== undefined);
    return shown.length > 0 ? { more: shown } : {};
  };
  // A dates-only desk is not sent the legal status, so a missing one is withheld, not unrecorded.
  const withheld = stayWithheld && !status && !cto;
  if (withheld && open) return { ...base, value: "Withheld", quiet: true, sub: "ward and dates only" };
  // Stress test (round 2): with nothing open, a stale "Involuntary inpatient" in the band would read
  // as an order in force. A record with nothing open says what is recorded, and the last status
  // follows in quiet words (Q118: last recorded, never current). Clinical sitting 26 Dec 2026, Q2:
  // "No current order recorded", because the app cannot tell that none exists.
  if (!open) {
    if (cto)
      return {
        ...base,
        value: "Community treatment order",
        sub: `Form ${cto.form} in force`,
        ...more(referralLegal, triageLegal),
      };
    // PJ-03: an open referral's own legal status leads, so the page never denies what it records.
    const lead = referralLegal?.open ? referralLegal : undefined;
    return {
      ...base,
      value: lead?.words ?? (withheld ? "Withheld" : NO_CURRENT_ORDER_RECORDED),
      quiet: lead === undefined,
      sub: lead?.source ?? (withheld ? "ward and dates only" : status ? `last recorded ${status}` : undefined),
      ...more(lead ? undefined : referralLegal, triageLegal),
      // Note 5 (Josh, 9 Nov 2026): a CTO in force shows here by itself; recording one is a quiet
      // line under the fact, not a header button.
      action:
        mode === "idle" && recordCto
          ? {
              label: "Record CTO",
              onClick: recordCto.onClick,
              disabledReason: recordCto.reason,
              testId: "ward-person-record-cto",
            }
          : undefined,
    };
  }
  // Audit S-6, D-170 item 1 and A1: after the examination or arrival the band keeps the form as
  // recorded and prompts "Next form to record", with no form number and no inferred end.
  // A form recorded as ended is read before the neutral 5A/5B arrival wording (as the Legal forms page).
  // A referral that says the same as the record adds only its source; a different one shows in full.
  const sameAsReferral = referralLegal !== undefined && referralLegal.words === status;
  const others = more(sameAsReferral ? { words: "", source: referralLegal.source } : referralLegal, triageLegal);
  const noOrder = noOrderWords(legal.movement);
  const withOutcome = (sub: string | undefined) => [sub, noOrder].filter(Boolean).join(" · ") || undefined;
  const end = legalFormEnd(legal.movement);
  if (end?.kind === "progressed")
    return {
      ...base,
      value: status ?? "Not recorded",
      quiet: status === undefined,
      // V3-17 (D-436): "Next form to record" is said once, in the Legal now card's own row. A ward stay
      // with a form has no Legal now card (patient-now-panel.tsx), so the band keeps it there.
      // D-544: the typed end keeps showing until a person records how the form ended.
      sub: [
        formProgressionPhrase(end.progression),
        formTimeLeft?.text,
        mode === "ward" ? NEXT_FORM_TO_RECORD : undefined,
      ]
        .filter(Boolean)
        .join(" · "),
      tone: formTimeLeft?.actNow ? "danger" : "warning",
      ...others,
    };
  if (end?.kind === "recorded" && legal.form)
    return {
      ...base,
      value: status ?? "Not recorded",
      quiet: status === undefined,
      sub: withOutcome(`Form ${legal.form.code} ${FORM_RECORDED_ENDED.toLowerCase()}`),
      ...others,
    };
  const form = legal.form ? `Form ${legal.form.code}` : cto ? `Form ${cto.form}` : undefined;
  return {
    ...base,
    value: status ?? "Not recorded",
    quiet: status === undefined,
    // D-93: a form's end time only as typed, never a countdown. MR-15 (D-329): none typed is said.
    sub: withOutcome(
      formTimeLeft
        ? `${formTimeLeft.code} · ${formTimeLeft.text}`
        : form && legal.form && legalEndMissing(legal.movement)
          ? `${form} · ${NO_END_TIME_RECORDED}`
          : form
            ? `${form} in force`
            : undefined,
    ),
    tone: formTimeLeft && formTimeLeft.standing !== "later" ? formTimeLeft.tone : noOrder ? "warning" : undefined,
    ...others,
  };
}

function observationTile({ mode, movement, admission, stayWithheld }: PatientGlanceProps): GlanceTile | null {
  const placing = PLACING.includes(mode);
  if (!placing && !ON_STAY.includes(mode)) return null;
  const base = { key: "obs", icon: Eye, label: "Obs" };
  if (!placing && stayWithheld) return { ...base, value: "Withheld", quiet: true, sub: "ward and dates only" };
  const observation = placing ? movement?.observation : admission?.observation;
  // Item 102 (Josh, 18 Dec 2026, D-470): a live placement's constant observation already shows as
  // the chip beside the name, so the band says it once, there. Any other level stays here.
  if (placing && observation && isConstantObservation(observation)) return null;
  return {
    ...base,
    value: observation ? observationSummary(observation) : "Not recorded",
    quiet: !observation,
    sub: mode === "leave" ? "before leave" : admission?.highAcuity ? "high acuity" : undefined,
    tone: admission?.highAcuity ? "warning" : undefined,
  };
}

/**
 * Clinical sitting 26 Dec 2026, Q2 and Q3: the referral's risks and the signed triage's, each with its
 * source and day. The one that ticks a risk leads, so an empty answer never hides a recorded risk.
 */
function riskTile({
  riskFlags,
  noKnownRisks,
  riskFlagsWhen,
  riskNotShared,
  triageRisk,
  onOpenTriage,
}: PatientGlanceProps): GlanceTile {
  const base = {
    key: "risk",
    icon: Flag,
    label: "Risk",
    onOpen: triageRisk ? onOpenTriage : undefined,
    openLabel: "Open triage",
  };
  const referral: GlanceFact = riskNotShared
    ? { words: "Not shared with this desk", source: "From the referral" }
    : {
        words: recordedRiskWords(riskFlags, noKnownRisks),
        source: riskFlagsWhen ? `From the referral, ${riskFlagsWhen}` : "From the referral",
        flagged: (riskFlags?.length ?? 0) > 0,
      };
  const hasReferral = riskNotShared || riskFlags !== undefined;
  const facts = hasReferral || !triageRisk ? [referral] : [];
  if (triageRisk) facts.push(triageRisk);
  facts.sort((a, b) => Number(b.flagged ?? false) - Number(a.flagged ?? false));
  const [lead, ...rest] = facts as [GlanceFact, ...GlanceFact[]];
  return {
    ...base,
    value: lead.words,
    quiet: !lead.flagged,
    sub: lead === referral && (!hasReferral || riskNotShared) ? undefined : lead.source,
    tone: lead.flagged ? "warning" : undefined,
    ...(rest.length > 0 ? { more: rest } : {}),
  };
}

function alertsTile({
  mode,
  patient,
  leaveBed,
  voluntary = false,
  healthAlerts,
  onOpenDetails,
}: PatientGlanceProps): GlanceTile | null {
  const alerts: { text: string; tone: WfTone }[] = [];
  if (mode === "awol" && leaveBed?.absentWithoutLeave) {
    const { words, tone } = absenceWords(voluntary);
    alerts.push({ text: words, tone });
  }
  for (const alert of healthAlerts ?? []) alerts.push({ text: alert, tone: "warning" });
  const interpreter = interpreterRequired(patient);
  if (interpreter) alerts.push({ text: `${interpreter} interpreter`, tone: "info" });
  // D-339 item 2: no "Restricted record" alert; nothing sets it and the privacy officer has not defined it (D-311).
  // Round 2: an empty Alerts tile was noise. It shows only when there is something to know.
  if (alerts.length === 0) return null;
  return {
    key: "alerts",
    icon: CircleAlert,
    label: "Alert",
    value: alerts.map((alert) => alert.text).join(", "),
    tone: alerts[0].tone,
    onOpen: healthAlerts && healthAlerts.length > 0 ? onOpenDetails : undefined,
    openLabel: "Open health alerts in Details",
  };
}

/** The band's safety facts. Presentation only; the screen supplies every fact. */
export function PatientGlance(props: PatientGlanceProps) {
  const tiles = [legalTile(props), observationTile(props), riskTile(props), alertsTile(props)].filter(
    (tile): tile is GlanceTile => tile !== null,
  );
  return (
    <dl className={styles.glance} data-testid="ward-patient-glance" aria-label="Safety at a glance">
      {tiles.map((tile) => {
        const Icon = tile.icon;
        return (
          <div
            key={tile.key}
            className={styles.tile}
            data-testid={`ward-patient-glance-${tile.key}`}
            data-quiet={tile.quiet || undefined}
            data-action={tile.onOpen ? true : undefined}
            data-flag={tile.tone === "warning" || tile.tone === "danger" || undefined}
          >
            <dt className={styles.label}>
              <Icon size={14} strokeWidth={1.75} aria-hidden="true" />
              {tile.label}
            </dt>
            <dd className={styles.value}>
              {tile.tone && tile.tone !== "neutral" ? <StatusGlyph tone={tile.tone} size={9} /> : null}
              <span>{tile.value}</span>
              {/* The whole tile opens where the fact is kept. The button sits in the dd (a dl's
                  div may hold only dt and dd) and covers the tile: one tab stop, a full tap area. */}
              {tile.onOpen ? (
                <button type="button" className={styles.cover} onClick={tile.onOpen} aria-label={tile.openLabel} />
              ) : null}
            </dd>
            {tile.sub ? (
              <dd className={styles.sub} data-keep={tile.key === "legal" || tile.key === "risk" || undefined}>
                {tile.sub}
              </dd>
            ) : null}
            {tile.more?.map((fact) => (
              <dd key={fact.source} className={styles.more} data-testid={`ward-patient-glance-${tile.key}-more`}>
                {fact.words ? (
                  <span className={styles.moreWords}>
                    {fact.flagged ? <StatusGlyph tone="warning" size={9} /> : null}
                    <span>{fact.words}</span>
                  </span>
                ) : null}
                <span className={styles.moreSource}>{fact.source}</span>
              </dd>
            ))}
            {tile.action ? (
              <dd className={styles.act}>
                <button
                  type="button"
                  className={styles.actButton}
                  onClick={tile.action.disabledReason ? undefined : tile.action.onClick}
                  aria-disabled={tile.action.disabledReason ? true : undefined}
                  title={tile.action.disabledReason}
                  data-testid={tile.action.testId}
                >
                  {tile.action.label}
                </button>
              </dd>
            ) : null}
          </div>
        );
      })}
    </dl>
  );
}
