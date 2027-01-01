"use client";
// Referrals redesign, round 5 (Josh, 31 October 2026): the referral summary, redesigned. Fork of
// IsbarSheet in src/components/ward-management/referrals/referral-board-sheets.tsx. The copied text
// is unchanged (isbarText). On screen: who and how long first, the key facts as a grid, ISBAR as
// five short lettered rows, the documents as chips you can open, and Full referral, which opens
// everything the referrer submitted in the same sheet.
// RQ9 (Josh, 3 Nov 2026): one Referral sheet with tabs. Summary and Full referral for everyone who
// can open it; Sent to only for the coordinator and the desk that sent it (referral-sheet-access.ts).
// Openable from anywhere through `openReferralRecord` (referral-sheet-bus.ts).

import { riskFlagLabel } from "@/components/ward-management/referral-risk-flags";
import { useState } from "react";
import { ORIGIN_NOT_RECORDED } from "@/components/ward-management/ward-model";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ClipboardCopy, TriangleAlert, UserRound } from "lucide-react";

import { formatInstantWithDay, type Instant } from "@/components/ward-management/ward-clock";
import { recordedRiskWords } from "@/components/ward-management/ward-recorded-facts";
import type { Referral } from "@/components/ward-management/ward-model";
import { siteByCode } from "@/components/ward-management/ward-sites";
import { useWardFlowSelect } from "@/components/ward-management/ward-flow-provider";
import { useEffectiveWardAccess } from "@/components/ward-management/shell/ward-access-store";
import { useCanOpenHref } from "@/components/ward-management/shell/ward-access";
import { patientHref } from "@/components/ward-management/shell/ward-facade";
import { referralBoardHref } from "@/components/ward-management/ed/ed-bed-search-step";
import { referralIntakeExpected } from "@/components/ward-management/ward-referral-seed-time";
import { copyTextToClipboard } from "@/components/ward-management/ward-clipboard";
import { announceToWardShell } from "@/components/ward-management/shell/ward-live-region";
import { ReferralAlsoOpen } from "./referral-also-open";
import { REFERRAL_SOURCE_WORDS, askingForShort, waitWords } from "./referral-board-parts";
import { useReplyRules } from "@/components/ward-management/use-ward-reply-rules";
import { isbarText, medicalClearanceWords, type IsbarRecorded } from "./referral-board-sheets";
import { UNIDENTIFIED_REFERRAL_PREFIX } from "./referral-inbox";
import { Button, DrawerFootRow, PanelDrawer, StatusGlyph, TierTile, buttonClass, cx } from "@/components/wf";

import { ReferralDocuments } from "./referral-documents";
import { needTags } from "./referral-panel-tabs";
import { referralSentToVisible } from "./referral-sheet-access";
import type { ReferralSheetTab } from "./referral-sheet-bus";
import { ReferralSentTo } from "./referral-sheet-sent-to";
import s from "./referral-tabs.module.css";
import { useClockZoneLabel } from "@/components/ward-management/use-clock-zone-label";
import { triageAndRampWords } from "./referral-submission";

const TAB_PREFIX = "ward-referral-sheet";

function patientStory(referral: Referral): string {
  const lines = referral.history.split("\n");
  const body = lines[0]?.trim().startsWith(UNIDENTIFIED_REFERRAL_PREFIX) ? lines.slice(1) : lines;
  return body.join(" ").replace(/\s+/g, " ").trim();
}

function CopyButton({ text }: { text: string }) {
  // The result belongs to the text it copied, so a changed summary offers the copy again.
  const [copied, setCopied] = useState<{ text: string; result: "copied" | "failed" } | null>(null);
  const result = copied?.text === text ? copied.result : null;
  return (
    <Button
      variant="pri"
      className={s.sheetMain}
      icon={ClipboardCopy}
      onClick={() => {
        // The result is said aloud as well as shown (design audit, Josh 1 Nov 2026); a refused copy
        // shows on the button rather than looking as if nothing happened.
        void copyTextToClipboard(text).then(
          () => {
            setCopied({ text, result: "copied" });
            announceToWardShell("Copied to the clipboard.");
          },
          () => {
            setCopied({ text, result: "failed" });
            announceToWardShell("Could not copy. Check clipboard access and try again.");
          },
        );
      }}
    >
      {result === "copied" ? "Copied" : result === "failed" ? "Could not copy" : "Copy for handover"}
    </Button>
  );
}

export function ReferralSummarySheet({
  open,
  onClose,
  referral,
  name,
  umrn,
  demographics,
  now,
  recorded = {},
  initialTab = "summary",
  patientId,
}: {
  open: boolean;
  onClose: () => void;
  referral: Referral;
  name: string;
  umrn: string;
  demographics: string;
  now: Instant;
  recorded?: IsbarRecorded;
  /** RQ9: the tab the sheet opens on. "sent" falls back to Summary for a desk that may not see it. */
  initialTab?: ReferralSheetTab;
  /** Audit four #98: the person's own record, when the referral links to one, for the foot's Patient page. */
  patientId?: string;
}) {
  const { dayZero, units } = useWardFlowSelect("dayZero", "units");
  const zone = useClockZoneLabel();
  const rules = useReplyRules();
  const access = useEffectiveWardAccess();
  const canOpen = useCanOpenHref();
  const pathname = usePathname();
  const sentVisible = referralSentToVisible(access, referral, units);
  const [chosen, setChosen] = useState<ReferralSheetTab>(initialTab);
  // A tab the desk may not see is never shown, even if asked for.
  const tab: ReferralSheetTab = chosen === "sent" && !sentVisible ? "summary" : chosen;
  const tabItems: { id: ReferralSheetTab; label: string; count?: number }[] = [
    { id: "summary", label: "Summary" },
    { id: "full", label: "Full referral" },
    ...(sentVisible ? [{ id: "sent" as const, label: "Sent to", count: referral.destinations.length }] : []),
  ];
  const intake = referral.intake;
  const text = isbarText(referral, name, umrn, demographics, now, rules, recorded);
  const { waited, due, overdue } = waitWords(referral, now, rules);
  const site = siteByCode(referral.originSiteCode)?.name ?? referral.originSiteCode ?? ORIGIN_NOT_RECORDED;
  const legal = recorded.legalStatus?.trim();
  const letterLegal = intake?.legalStatus?.trim();
  const legalMissing = !legal || /^not recorded$/i.test(legal);
  const clearance = recorded.clearance;
  const risks = intake?.riskFlags ?? [];
  const tags = needTags(referral);
  const reason = intake?.reasonForReferral?.replace(/\s+/g, " ").trim();
  const story = patientStory(referral);
  const asking = askingForShort(referral);

  const isbar: [string, string, string][] = [
    ["I", "Identify", `${name} · ${umrn} · ${demographics}`],
    [
      "S",
      "Situation",
      `Tier ${referral.urgency} from ${site} (${REFERRAL_SOURCE_WORDS[referral.source]}). Waiting ${waited}${due ? `, ${due}` : ""}.${asking && asking !== "Nothing open" ? ` Asking for ${asking.toLowerCase()}.` : ""}`,
    ],
    ["B", "Background", reason ? reason : "Reason for referral not recorded."],
    [
      "A",
      "Assessment",
      `Risk flags: ${recordedRiskWords(intake?.riskFlags, intake?.noKnownRisks)}. Medical clearance ${medicalClearanceWords(clearance, intake, now)}.`,
    ],
    ["R", "Recommendation", tags.length > 0 ? tags.join(", ") : "No bed needs recorded."],
  ];

  // Audit four #98: the one drawer pattern. Head: "Referral" over the name, then the tier tag, the
  // UMRN and who. Foot: Copy for handover filled, then the quiet Patient page and Open in Referrals
  // where this desk may open them. No pager: the sheet opens from anywhere, with no list.
  const personHref = patientId ? patientHref(patientId) : undefined;
  const showPatient = personHref !== undefined && canOpen(personHref);
  const boardHref = referralBoardHref(referral.id);
  // On the Referrals board itself the sheet opens over that referral, so the link would go nowhere new.
  const showBoard = canOpen(boardHref) && !pathname?.startsWith("/bedchart/referrals");
  return (
    <PanelDrawer
      open={open}
      onClose={() => {
        setChosen(initialTab);
        onClose();
      }}
      eyebrow="Referral"
      title={name}
      tag={<TierTile tier={referral.urgency} />}
      tagBelow
      subtitle={[
        <span key="umrn" className={s.mono}>
          {umrn}
        </span>,
        demographics,
      ]}
      tabs={tabItems}
      tab={tab}
      onTabChange={setChosen}
      tabsLabel="Referral sections"
      tabsIdPrefix={TAB_PREFIX}
      bodyClassName={s.sumBody}
      testId="ward-referral-summary-sheet"
      foot={
        <>
          <CopyButton text={text} />
          {showPatient || showBoard ? (
            <DrawerFootRow className={s.sheetRow}>
              {showPatient ? (
                <Link className={buttonClass({ variant: "sec" })} href={personHref}>
                  <UserRound size={14} aria-hidden="true" />
                  Patient page
                </Link>
              ) : null}
              {showBoard ? (
                <Link className={buttonClass({ variant: "sec" })} href={boardHref}>
                  Open in Referrals
                </Link>
              ) : null}
            </DrawerFootRow>
          ) : null}
        </>
      }
    >
      <ReferralAlsoOpen id={referral.id} />
      <div className={s.sum}>
        {/* The wait strip: one hero band, the tier tile then how long they have waited and when it
            is due. The name and UMRN are in the head. */}
        <section className={s.sumHead} aria-label="Wait" data-testid="ward-referral-sheet-wait">
          <TierTile tier={referral.urgency} />
          <span className={cx(s.sumWait, overdue && s.sumWaitOver)}>
            <span className={s.sumWaitLabel}>Waiting</span>
            <b className={s.mono}>
              {overdue ? <TriangleAlert size={13} aria-hidden="true" /> : null}
              {waited}
            </b>
            {due ? <span>{due}</span> : null}
          </span>
        </section>

        {tab === "full" ? (
          <div className={s.full} data-testid="ward-referral-full-referral">
            <section>
              <h4>Reason for referral</h4>
              <p>{reason || "Not recorded."}</p>
            </section>
            <section>
              <h4>Patient story</h4>
              <p>{story || "Not recorded."}</p>
            </section>
            <dl className={s.factGrid}>
              <div>
                <dt>Referred from</dt>
                <dd>
                  {site}
                  <span>{REFERRAL_SOURCE_WORDS[referral.source]}</span>
                </dd>
              </div>
              <div>
                <dt>Sent</dt>
                <dd>{formatInstantWithDay(referral.raisedAt, now)}</dd>
              </div>
              <div>
                <dt>Referrer</dt>
                <dd>
                  {intake?.referrer.name ?? "Not recorded"}
                  {intake ? (
                    <span>
                      {intake.referrer.role} · {intake.referrer.phone}
                    </span>
                  ) : null}
                </dd>
              </div>
              <div>
                <dt>Medical clearance</dt>
                <dd>
                  {intake
                    ? intake.medicalClearance.cleared
                      ? "Cleared"
                      : `Pending, expected ${referralIntakeExpected(intake.medicalClearance.expectedAt, intake.medicalClearance, dayZero, now, zone)}`
                    : "Not recorded"}
                </dd>
              </div>
              <div>
                <dt>Triage and RAMP</dt>
                <dd>{intake ? triageAndRampWords(intake) : "Not recorded"}</dd>
              </div>
              <div>
                <dt>Legal status on the letter</dt>
                <dd>{letterLegal || "Not recorded"}</dd>
              </div>
            </dl>
            {/* Simplification 26 Nov 2026 (Referrals sheet trim): ISBAR and the documents each have one
                  home, here on Full referral. Summary keeps the key facts and risk flags; Copy for handover
                  still copies this ISBAR text. */}
            <section>
              <h4>ISBAR</h4>
              <ol className={s.isbar} aria-label="ISBAR">
                {isbar.map(([letter, label, words]) => (
                  <li key={letter}>
                    <span className={s.isbarLetter} aria-hidden="true">
                      {letter}
                    </span>
                    <div>
                      <b>{label}</b>
                      <p>{words}</p>
                    </div>
                  </li>
                ))}
              </ol>
            </section>
            <section>
              <h4>Documents</h4>
              <ReferralDocuments charts={intake?.charts ?? []} toFollow={intake?.chartsToFollow} personName={name} />
            </section>
          </div>
        ) : null}
        {tab === "summary" ? (
          <div className={s.sum}>
            <dl className={s.factGrid}>
              <div>
                <dt>From</dt>
                <dd>
                  {site}
                  <span>{REFERRAL_SOURCE_WORDS[referral.source]}</span>
                </dd>
              </div>
              <div>
                <dt>Asking for</dt>
                <dd>
                  {asking}
                  <span>{tags.length > 0 ? tags.join(", ") : "No extra needs"}</span>
                </dd>
              </div>
              <div className={legalMissing ? s.factWarn : undefined}>
                <dt>Legal status</dt>
                <dd>
                  {legalMissing ? <StatusGlyph tone="warning" size={9} /> : null}
                  {legalMissing ? "Not recorded" : legal}
                  {letterLegal && !/^not recorded$/i.test(letterLegal) ? <span>Letter: {letterLegal}</span> : null}
                </dd>
              </div>
              <div className={!clearance?.cleared ? s.factWarn : undefined}>
                <dt>Medical clearance</dt>
                <dd>
                  {clearance
                    ? clearance.cleared
                      ? "Cleared"
                      : "Not cleared"
                    : intake
                      ? intake.medicalClearance.cleared
                        ? "Cleared on the referral letter"
                        : "Pending on the referral letter"
                      : "Not recorded"}
                  {clearance ? (
                    <span>{formatInstantWithDay(clearance.at, now)}</span>
                  ) : intake && !intake.medicalClearance.cleared ? (
                    <span>
                      Expected{" "}
                      {referralIntakeExpected(
                        intake.medicalClearance.expectedAt,
                        intake.medicalClearance,
                        dayZero,
                        now,
                        zone,
                      )}
                    </span>
                  ) : null}
                </dd>
              </div>
            </dl>

            {risks.length > 0 ? (
              <ul className={s.riskTags} aria-label="Risk flags on the referral letter">
                {risks.map((risk) => (
                  <li key={risk}>
                    <StatusGlyph tone="warning" size={9} />
                    {riskFlagLabel(risk)}
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        ) : null}
        {tab === "sent" ? <ReferralSentTo referral={referral} units={units} now={now} /> : null}
      </div>
    </PanelDrawer>
  );
}
