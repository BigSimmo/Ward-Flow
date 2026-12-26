import type { ReferralIntakeDetails } from "@/components/ward-management/referrals/referral-submission";

/**
 * H-0821: the one list of risk flag words. The referral drawer, the ward's referral detail and the
 * officer's job panel all read it, so a flag reads the same on every screen. Kept in its own small
 * module so the officer's phone bundle does not pull in the referral drawer.
 */
export const RISK_FLAG_LABELS: Record<ReferralIntakeDetails["riskFlags"][number], string> = {
  aggression: "Aggression",
  absconding: "Absent without leave",
  medical: "Acute medical",
  vulnerable: "Vulnerable adult",
  suicide: "Suicide or self-harm",
  // Josh, 9 Nov 2026, care plans and safety flags thread: defaults approved.
  securityEscort: "Needs security escort",
  // Q28f (clinical sitting 26 Dec 2026): older adult markers, Josh's labels.
  fallsRisk: "Falls risk",
  cognitiveImpairment: "Cognitive impairment",
  needsHelpToMove: "Needs help to move",
  guardianAppointed: "Guardian appointed",
};

type RiskFlag = ReferralIntakeDetails["riskFlags"][number];

/** Q28f: asked for an older adult only, so no other referral gains a question. */
export const OLDER_ADULT_MARKERS = [
  "fallsRisk",
  "cognitiveImpairment",
  "needsHelpToMove",
  "guardianAppointed",
] as const satisfies readonly RiskFlag[];

/** The chips a referral form offers: the older adult markers only for an older adult, or once ticked. */
export function riskFlagsOffered(ageBand: string, ticked: Readonly<Record<string, boolean>>): RiskFlag[] {
  return (Object.keys(RISK_FLAG_LABELS) as RiskFlag[]).filter(
    (flag) =>
      ageBand === "Older adult" || ticked[flag] === true || !(OLDER_ADULT_MARKERS as readonly string[]).includes(flag),
  );
}

/** Q28f: a guardian already on the patient record shows as a marker beside the referral's flags. */
export function withRecordedGuardian(
  flags: readonly RiskFlag[] | undefined,
  patient: { enduringGuardian?: string } | undefined,
): RiskFlag[] | undefined {
  if (flags === undefined) return undefined;
  const held = patient?.enduringGuardian?.trim() ?? "";
  const recorded = held !== "" && !/^(no|none|nil|not |n\/a|unknown)/i.test(held);
  return recorded && !flags.includes("guardianAppointed") ? [...flags, "guardianAppointed"] : [...flags];
}

/** A recorded flag in words; a flag not on the list reads as recorded. */
export function riskFlagLabel(flag: string): string {
  return Object.hasOwn(RISK_FLAG_LABELS, flag) ? RISK_FLAG_LABELS[flag as keyof typeof RISK_FLAG_LABELS] : flag;
}

/** D-332 item 4: the draft's key for the explicit "No known risks" chip, beside the ticked flags. */
export const NO_KNOWN_RISKS_KEY = "noKnownRisks";
export const NO_KNOWN_RISKS_LABEL = "No known risks";

/** What every screen says for a referral whose risk section was left untouched. */
const RISKS_UNTOUCHED_LABEL = "None ticked on the referral";

/** Shown while the risk section is unanswered, and the reason Send waits. */
export const RISK_ANSWER_NEEDED = 'Tick the risks that apply, or choose "No known risks".';

/**
 * 5 Dec 2026 (Josh): a referral sent with no risk answer (queued offline, or from a tab opened
 * before the rule) is refused with this prompt: tick the risks, or "No known risks", and send
 * again. It is never a silent bounce, and the draft stays so the person can resend it.
 */
export const RISK_ANSWER_REFUSED =
  'This referral was not sent. Tick the risks that apply, or choose "No known risks", then send it again.';

/** True when a draft's risk record holds an explicit answer: one tick, or "No known risks". */
export function riskAnswered(draft: Readonly<Record<string, boolean>>): boolean {
  return draft[NO_KNOWN_RISKS_KEY] === true || Object.keys(RISK_FLAG_LABELS).some((flag) => draft[flag] === true);
}

/** The draft after pressing a chip: "No known risks" and the ticks are mutually exclusive. */
export function toggleRiskDraft(draft: Readonly<Record<string, boolean>>, key: string): Record<string, boolean> {
  if (key === NO_KNOWN_RISKS_KEY) {
    const next: Record<string, boolean> = {};
    for (const flag of Object.keys(draft)) next[flag] = false;
    next[NO_KNOWN_RISKS_KEY] = !draft[NO_KNOWN_RISKS_KEY];
    return next;
  }
  return { ...draft, [key]: !draft[key], [NO_KNOWN_RISKS_KEY]: false };
}

/**
 * A referral's risks in words: the ticked flags; "No known risks" when the sender said so; otherwise
 * "None ticked on the referral". `undefined` flags (no record at all) are the caller's "Not recorded".
 */
export function riskFlagsWords(
  flags: readonly string[],
  noKnownRisks: boolean | undefined,
  label: (flag: string) => string = riskFlagLabel,
): string {
  if (flags.length > 0) return flags.map(label).join(", ");
  return noKnownRisks ? NO_KNOWN_RISKS_LABEL : RISKS_UNTOUCHED_LABEL;
}
