"use client";

/**
 * The referral board's on-demand sheets (bed meeting list, ISBAR summary, keyboard shortcuts). They
 * open only from a button or a key, so the board loads them after first render.
 */
import { ORIGIN_NOT_RECORDED } from "@/components/ward-management/ward-model";

import { formatInstantWithDay, type Instant } from "@/components/ward-management/ward-clock";
import { riskFlagsWords } from "@/components/ward-management/referral-risk-flags";
import type { Referral } from "@/components/ward-management/ward-model";
import { siteByCode } from "@/components/ward-management/ward-sites";
import { shortcutSectionsForDesk } from "@/components/ward-management/help/ward-help-content";
import { useEffectiveWardAccess } from "@/components/ward-management/shell/ward-access-store";
import { Sheet } from "@/components/wf";

import type { ReplyRules } from "@/components/ward-management/ward-referral-due";
import { REFERRAL_SOURCE_WORDS, askingForShort, needWords, waitWords } from "./referral-board-parts";
import styles from "./referral-board.module.css";
import { UNIDENTIFIED_REFERRAL_PREFIX } from "./referral-inbox";

/* ─── Selected referral: alerts, decision clock and ISBAR summary ───────────────────────────── */

/** The referrer's Patient story on one line, less the "Not yet identified, …" line the drawer puts first. */
function patientStory(referral: Referral): string {
  const lines = referral.history.split("\n");
  const body = lines[0]?.trim().startsWith(UNIDENTIFIED_REFERRAL_PREFIX) ? lines.slice(1) : lines;
  return body.join(" ").replace(/\s+/g, " ").trim();
}

/** What the current record holds, apart from what the referral letter said when it was sent. */
export type IsbarRecorded = {
  legalStatus?: string;
  clearance?: { cleared: boolean; at: Instant };
};

/** The recorded clearance, or else what the referral letter said. */
export function medicalClearanceWords(
  clearance: IsbarRecorded["clearance"],
  intake: Referral["intake"],
  now: Instant,
): string {
  if (clearance)
    return `${clearance.cleared ? "cleared" : "not cleared"}, recorded ${formatInstantWithDay(clearance.at, now)}`;
  // MR-25: the referral's own answer, never "not recorded" when the sender gave one.
  return intake ? `${intake.medicalClearance.cleared ? "cleared" : "pending"} on the referral letter` : "not recorded";
}

/**
 * Audit CS3-02: the letter's legal status and clearance were shown as if they were the record. The
 * summary now gives the recorded legal status and clearance, or "not recorded", and names what came
 * from the letter as the letter's.
 *
 * #836: Background reads both fields the referral form's Clinical presentation card writes (Reason
 * for referral and Patient story), and a blank one is named, so "not recorded" says which field.
 */
function isbarSections(
  referral: Referral,
  name: string,
  umrn: string,
  demographics: string,
  now: Instant,
  rules: ReplyRules,
  recorded: IsbarRecorded = {},
): { heading: string; paragraphs: string[] }[] {
  const intake = referral.intake;
  const { waited, due } = waitWords(referral, now, rules);
  const site = siteByCode(referral.originSiteCode)?.name ?? referral.originSiteCode ?? ORIGIN_NOT_RECORDED;
  const reason = intake?.reasonForReferral?.replace(/\s+/g, " ").trim();
  const story = patientStory(referral);
  const letterLegal = intake?.legalStatus?.trim();
  const legal = recorded.legalStatus?.trim();
  const clearanceWords = medicalClearanceWords(recorded.clearance, intake, now);
  const background = [
    reason ? `On the referral letter, ${reason.replace(/\.$/, "")}.` : "Reason for referral not recorded.",
    story ? `Patient story: ${story.replace(/\.$/, "")}.` : "Patient story not recorded.",
    `Legal status ${legal || "not recorded"}${letterLegal ? ` (on the referral letter: ${letterLegal})` : ""}.`,
  ];
  const flags = intake
    ? riskFlagsWords(intake.riskFlags, intake.noKnownRisks)
    : "not recorded (raised before the referral form)";
  return [
    { heading: "Identify", paragraphs: [`${name}, ${umrn}, ${demographics}.`] },
    {
      heading: "Situation",
      paragraphs: [
        `Tier ${referral.urgency} referral from ${site} (${REFERRAL_SOURCE_WORDS[referral.source]}), ${due ? `waiting ${waited}, ${due}` : "progress unavailable"}.`,
        `Asking for ${askingForShort(referral)}.`,
      ],
    },
    { heading: "Background", paragraphs: background },
    {
      heading: "Assessment",
      paragraphs: [
        `Risk flags on the referral letter ${flags}.`,
        `Medical clearance ${clearanceWords}.`,
        `Bed and transport requirements: ${needWords(referral).join(", ") || "not recorded"}.`,
      ],
    },
    { heading: "Recommendation", paragraphs: ["No separate recommendation recorded."] },
  ];
}

/** Plain-text and displayed summaries use the same recorded fields and source labels. */
export function isbarText(
  referral: Referral,
  name: string,
  umrn: string,
  demographics: string,
  now: Instant,
  rules: ReplyRules,
  recorded: IsbarRecorded = {},
): string {
  return isbarSections(referral, name, umrn, demographics, now, rules, recorded)
    .map(({ heading, paragraphs }) => `${heading}: ${paragraphs.join(" ")}`)
    .join("\n");
}

export function ShortcutsSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  // Audit two (#82, K33): the one shared list, the page's own keys first. Josh, 31 Oct 2026
  // (answer 35): M is off on the ED desk, so the Referrals group leaves it out there.
  const role = useEffectiveWardAccess().role;
  const sections = shortcutSectionsForDesk(role, "Referrals");
  return (
    <Sheet open={open} onClose={onClose} title="Keyboard shortcuts">
      {sections.map((section) => (
        <section key={section.group} aria-label={section.group}>
          <h3 className={styles.keysGroup}>{section.group}</h3>
          <dl className={styles.keys}>
            {section.rows.map(({ keys, short }) => (
              <div key={keys}>
                <dt>
                  {keys.split(" ").map((part) => (
                    <kbd key={part}>{part}</kbd>
                  ))}
                </dt>
                <dd>{short}</dd>
              </div>
            ))}
          </dl>
        </section>
      ))}
    </Sheet>
  );
}

/* ─── Selected referral: Patient tab ────────────────────────────────────────────────────────── */
