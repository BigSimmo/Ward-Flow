/*
 * The community team screen's side panels and prompt lists: notices, since you looked, how
 * to reach, on duty, coverage, and the two Worth attention lists. Each is built from the screen's
 * view on every render, the same element the screen used to build inline, so a panel that renders
 * nothing is still `null`.
 *
 * Split out of `community-screen.tsx` (fix list 2.5 and 9.6, 15 Oct 2026) as a pure refactor:
 * the markup, text, class names and behaviour are unchanged. Comments moved with the code, so
 * "this file" or "this screen" in them still means the community team screen as a whole.
 */

import { Users } from "lucide-react";
import type { ReactNode } from "react";
import Link from "next/link";
import { currentShiftStartInstant } from "@/components/ward-management/ward-board-time-features";
import { SinceYouLooked, StatusGlyph, type WfTone } from "@/components/wf";
import { ratifiedSameServiceNames } from "@/components/ward-management/community/community-ratified-aliases";
import { referralWaitLine } from "@/components/ward-management/referrals/referral-wait";
import {
  daysBetween,
  formatInstant,
  formatInstantWithDay,
  perthDayLabel,
} from "@/components/ward-management/ward-clock";
import {
  noticeTextForDesk,
  resolveSubjectPatient,
  withoutRecordNumbers,
} from "@/components/ward-management/ward-patient-resolver";
import { WARD_REFERRAL_INTAKE_HREF } from "@/components/ward-management/ward-nav";
import {
  contactDecisionFor,
  contactForTeam,
} from "@/components/ward-management/community/community-team-contact-mapping";
import { NO_TEAM_CONTACT, REFERENCE_TEAM_CAVEAT } from "@/components/ward-management/reference/ward-reference-teams";
import styles from "./community.module.css";
import phoneCss from "./community-team-phone.module.css";
import v6 from "./community-team-v6.module.css";
import { DEMO_COMMUNITY_STAFF } from "./community-demo-cohort";
import { sentAgo, sentMatches } from "./community-sent-referrals";
import { registerDateLabel } from "@/components/ward-management/reference/register-date-label";
import { ALL_TEAMS_HREF, teamSinceItems, elapsedSinceOrUnderADay } from "./community-screen-helpers";
import type { CommunityScreenView } from "./community-screen";
import { copyTextToClipboard } from "@/components/ward-management/ward-clipboard";
import { DemoPhoneNumber } from "@/components/ward-management/demo-phone-number";

/**
 * The side column's sample roster (v6 "On duty today"). Illustrative only, the same eight example
 * roles the page carried before, by role rather than by name. No caseload counts: those were
 * invented figures with nothing behind them.
 */
const SAMPLE_ROSTER: readonly {
  initials: string;
  role: string;
  detail: string;
  status: "On duty" | "In field" | "At base";
  lead?: boolean;
}[] = [
  {
    initials: "SC",
    role: "Consultant psychiatrist",
    detail: "Catchment lead · clinic room 2",
    status: "On duty",
    lead: true,
  },
  { initials: "KR", role: "Senior registrar", detail: "Vehicle 1 · co-response", status: "In field" },
  { initials: "JL", role: "Medical officer", detail: "Clinic room 1 · physical health reviews", status: "On duty" },
  { initials: "KV", role: "Nurse unit manager", detail: "Coordination · triage allocation", status: "On duty" },
  { initials: "TB", role: "Registered nurse", detail: "Depot and crisis · vehicle 1", status: "In field" },
  { initials: "CD", role: "RN case manager", detail: "Home visits", status: "On duty" },
  { initials: "MD", role: "Senior social worker", detail: "Housing and NDIS liaison", status: "At base" },
  { initials: "EW", role: "Occupational therapist", detail: "Recovery assessments", status: "At base" },
];

const ROSTER_TONE: Record<(typeof SAMPLE_ROSTER)[number]["status"], WfTone> = {
  "On duty": "success",
  "In field": "info",
  "At base": "neutral",
};

/** A sample clock time on the screen's am/pm face ("9:40 am"), from 24-hour hours and minutes. */
const clock = (hours: number, minutes = 0) => formatInstant(hours * 60 + minutes);

/** The sample roster's head count, for the hero's "N of M working today" link. Every sample member is working. */
export function communityRosterCounts(): { working: number; total: number } {
  return { working: SAMPLE_ROSTER.length, total: SAMPLE_ROSTER.length };
}

/** Desktop "Worth attention" lines, each derived from the lists the page already shows. */
export function communityAttentionItems(view: CommunityScreenView) {
  const {
    now,
    identityOf,
    lists,
    waitingReferrals,
    pastPlannedDateCount,
    admittedWhileAlreadyWithTeam,
    shortestAcceptanceToAdmissionGap,
  } = view;
  /*
   * "Worth your attention" — every entry derived from the arrays already computed above, never a
   * new figure invented for the rail. Each condition is independent, so a quiet team with nothing
   * to flag renders none of them rather than a padded list, and the panel says so in words.
   */
  const attentionItems: ReactNode[] = [];
  if (waitingReferrals.length > 0) {
    const oldest = waitingReferrals[0];
    attentionItems.push(
      <>
        <strong>{identityOf(oldest)}</strong> has waited {referralWaitLine(oldest, now)} for an answer from this team —
        the longest of the {waitingReferrals.length} referral{waitingReferrals.length === 1 ? "" : "s"} waiting.
      </>,
    );
  }
  if (shortestAcceptanceToAdmissionGap) {
    const { admission, acceptedAt, arrivedAt } = shortestAcceptanceToAdmissionGap;
    attentionItems.push(
      <>
        <strong>{identityOf(admission)}</strong> was admitted{" "}
        {elapsedSinceOrUnderADay(daysBetween(acceptedAt, arrivedAt))} after this team accepted them — the shortest gap
        of the {admittedWhileAlreadyWithTeam.length} admitted while already with this team.
      </>,
    );
  }
  if (pastPlannedDateCount > 0) {
    attentionItems.push(
      <>
        {pastPlannedDateCount} of the {lists.expectedBack.length} planned discharge{" "}
        {lists.expectedBack.length === 1 ? "date has" : "dates have"} already passed for people this team can see.
      </>,
    );
  }
  return attentionItems;
}

/** The same prompts for the phone and the desktop rail, naming the person by name and UMRN. */
export function communityPhoneAttentionItems(view: CommunityScreenView) {
  const {
    now,
    lists,
    sentReferrals,
    waitingReferrals,
    pastPlannedDateCount,
    admittedWhileAlreadyWithTeam,
    shortestAcceptanceToAdmissionGap,
    phonePerson,
    phoneName,
  } = view;
  // Phone attention rows: the same four conditions as desktop, naming the person (UMRN) rather than
  // a referral or admission id, as one bold line and one quiet line.
  const phoneAttentionItems: ReactNode[] = [];
  if (waitingReferrals.length > 0) {
    const oldest = waitingReferrals[0];
    const person = phonePerson(oldest.patientId);
    phoneAttentionItems.push(
      <>
        <strong>Waiting {referralWaitLine(oldest, now)} for an answer</strong>
        <span className={phoneCss.attentionMeta}>
          {phoneName(person, "No person on file")} · longest of {waitingReferrals.length} waiting
        </span>
      </>,
    );
  }
  const sentWaiting = sentReferrals.sent.filter((referral) => sentMatches(referral, "waiting"));
  if (sentWaiting.length > 0) {
    const longest = sentWaiting[sentWaiting.length - 1]!;
    phoneAttentionItems.push(
      <>
        <strong>Sent, waiting: {sentWaiting.length}</strong>
        <span className={phoneCss.attentionMeta}>
          {phoneName(phonePerson(longest.patientId), "No person on file")} · sent {sentAgo(longest.raisedAt, now)}
        </span>
      </>,
    );
  }
  if (shortestAcceptanceToAdmissionGap) {
    const { admission, acceptedAt, arrivedAt } = shortestAcceptanceToAdmissionGap;
    const person = phonePerson(admission.patientId);
    phoneAttentionItems.push(
      <>
        <strong>Admitted {elapsedSinceOrUnderADay(daysBetween(acceptedAt, arrivedAt))} after this team accepted</strong>
        <span className={phoneCss.attentionMeta}>
          {phoneName(person, "No person on file")} · {person?.umrn ?? "No UMRN"} · shortest of{" "}
          {admittedWhileAlreadyWithTeam.length}
        </span>
      </>,
    );
  }
  if (pastPlannedDateCount > 0) {
    phoneAttentionItems.push(
      <>
        <strong>
          {pastPlannedDateCount} planned discharge {pastPlannedDateCount === 1 ? "date has" : "dates have"} passed
        </strong>
        <span className={phoneCss.attentionMeta}>Of {lists.expectedBack.length} expected back</span>
      </>,
    );
  }
  return phoneAttentionItems;
}

/** This team's notices, newest first, or null when there are none. */
export function communityNoticesSection(view: CommunityScreenView) {
  const {
    now,
    dayZero,
    umrnLookup,
    teamNotices,
    unreadTeamNoticeCount,
    markTeamNoticeRead,
    sentReferrals,
    identityOf,
  } = view;
  // An answer to a referral this team sent names the person, never the referral's number (D-39).
  const sentence = (notice: (typeof teamNotices)[number]) => {
    const said = withoutRecordNumbers(
      noticeTextForDesk(notice, (subject) => resolveSubjectPatient(subject, umrnLookup)),
    );
    const patientId = sentReferrals.sent.find((referral) => referral.id === notice.about.referralId)?.patientId;
    // D-766: a referral this team sent leads with who it is, so its UMRN is not said again.
    return patientId ? `${identityOf({ patientId })}: ${withoutRecordNumbers(notice.sentence)}` : said;
  };
  // Question 26 (Josh, 26 Dec 2026): an answer to a referral this team sent carries its date only.
  const when = (notice: (typeof teamNotices)[number]) =>
    dayZero && sentReferrals.sent.some((referral) => referral.id === notice.about.referralId)
      ? perthDayLabel(notice.raisedAt, dayZero)
      : formatInstantWithDay(notice.raisedAt, now);
  const noticesSection =
    teamNotices.length > 0 ? (
      <section aria-label="Notices for this team" data-testid="ward-community-notices">
        <p className={styles.teamNoticesHead}>
          Notices <span>· {unreadTeamNoticeCount} unread</span>
        </p>
        <ol className={styles.teamNoticesFeed}>
          {teamNotices.map((notice) => {
            const isRead = notice.readAt !== undefined;
            return (
              <li key={notice.id} data-notice-read={isRead}>
                <time>{when(notice)}</time>
                <div className={styles.teamNoticeContent}>
                  <span>{sentence(notice)}</span>
                  {isRead ? (
                    <span className={styles.teamNoticeReadLabel}>
                      <span className={styles.readDot} aria-hidden="true" />
                      Read
                    </span>
                  ) : (
                    <div className={styles.noticeStatusActionRow}>
                      <span className={styles.alertBadge}>
                        <span className={styles.alertDot} aria-hidden="true" />
                        Unread
                      </span>
                      <button
                        type="button"
                        className={styles.teamNoticeMarkRead}
                        onClick={() => markTeamNoticeRead(notice.id)}
                      >
                        Mark as read
                      </button>
                    </div>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      </section>
    ) : null;
  return noticesSection;
}

/** Since the start of this shift, folded to one quiet line when nothing changed. */
export function teamUnchangedThisShift(view: CommunityScreenView): boolean {
  const { now, team, sourceReferrals, waitingReferrals } = view;
  return teamSinceItems(
    sourceReferrals,
    [team.name, ...ratifiedSameServiceNames(team.name)],
    currentShiftStartInstant(now),
    now,
    waitingReferrals.length,
  ).every((item) => item.value === 0);
}

export function communitySinceElement(view: CommunityScreenView) {
  const { now, team, toast, sourceReferrals, waitingReferrals } = view;
  // Device audit option A: a digest of all zeros folds to one quiet line.
  const sinceElement = teamUnchangedThisShift(view) ? (
    <p className={phoneCss.quietLine} id="ward-community-since" data-testid="ward-community-since-quiet">
      <StatusGlyph tone="neutral" size={9} /> No changes since the start of this shift.
    </p>
  ) : (
    <SinceYouLooked
      id="ward-community-since"
      className={v6.since}
      // This page renders elapsed time, never a clock face (owner ruling), so the window is named.
      since="the start of this shift"
      items={teamSinceItems(
        sourceReferrals,
        [team.name, ...ratifiedSameServiceNames(team.name)],
        currentShiftStartInstant(now),
        now,
        waitingReferrals.length,
      )}
      onCopy={() => {
        const lines = teamSinceItems(
          sourceReferrals,
          [team.name, ...ratifiedSameServiceNames(team.name)],
          currentShiftStartInstant(now),
          now,
          waitingReferrals.length,
        ).map((item) => `${item.value} ${item.word}`);
        const text = `${team.name}, since the start of this shift (synthetic prototype): ${lines.join(", ")}.`;
        void copyTextToClipboard(text).then(
          () => toast?.push({ tone: "success", title: "Copied as handover text" }),
          () => toast?.push({ tone: "warning", title: "Could not copy", body: text }),
        );
      }}
    />
  );
  return sinceElement;
}

/** How to reach this team, from the contact register only (invented numbers and mailboxes). */
export function communityHowToReachPanel(view: CommunityScreenView) {
  const { team, isDemoMode } = view;
  const howToReachPanel = (
    <div style={{ display: isDemoMode ? "none" : "block" }} aria-hidden={isDemoMode ? "true" : undefined}>
      {(() => {
        const contact = contactForTeam(team.name);
        const decision = contactDecisionFor(team.name);
        return (
          <section className={v6.sideCard} aria-label="How to reach this team" data-testid="ward-community-contact">
            <div className={v6.sideHead}>
              <h2 className={v6.sideTitle}>How to reach</h2>
              {contact === null ? null : <span className={v6.sideMeta}>Invented for the demo</span>}
            </div>
            <div className={v6.sideBody} role="region" aria-label="How to reach this team details">
              {contact === null ? (
                <p className={v6.sideNote}>{NO_TEAM_CONTACT}</p>
              ) : (
                <>
                  <dl className={v6.keyValues} data-testid="ward-community-contact-detail">
                    {contact.publishedPhone === null ? null : (
                      <div>
                        <dt>Phone</dt>
                        <dd className={v6.mono}>
                          <DemoPhoneNumber number={contact.publishedPhone} who={team.name} />
                        </dd>
                      </div>
                    )}
                    {contact.publishedHours === null ? null : (
                      <div>
                        <dt>Hours</dt>
                        <dd>{contact.publishedHours}</dd>
                      </div>
                    )}
                    {contact.referralEmail === null ? null : (
                      <div>
                        <dt>Referrals</dt>
                        <dd>
                          <a href={`mailto:${contact.referralEmail}`}>{contact.referralEmail}</a>
                        </dd>
                      </div>
                    )}
                    {contact.suburb === null ? null : (
                      <div>
                        <dt>Suburb</dt>
                        <dd>{contact.suburb}</dd>
                      </div>
                    )}
                  </dl>
                  {/* Redesign (31 Oct 2026): the caveat and the recorded and paired lines are one
                      footnote under the details, in the same words, on phone and desktop. */}
                  <p className={styles.contactFootnote}>
                    {REFERENCE_TEAM_CAVEAT} Recorded{" "}
                    {contact.recordedOn
                      ? registerDateLabel(contact.recordedOn)
                      : "on a date the register does not give"}
                    {decision === null
                      ? "."
                      : `. Paired with ${decision.serviceName} by ${decision.decidedBy} on ${registerDateLabel(decision.decidedOn)}.`}
                  </p>
                </>
              )}
            </div>
          </section>
        );
      })()}
    </div>
  );
  return howToReachPanel;
}

/** The illustrative roster, rooms and vehicles. Sample content, never a record. */
export function communityOnDutyPanel(view: CommunityScreenView) {
  const { isDemoMode, teamConfig } = view;
  const onDutyPanel = isDemoMode ? (
    <>
      <div className={styles.cardPanel}>
        <div className={styles.panelHead}>
          <h2 className={styles.panelTitle}>
            <Users size={16} strokeWidth={1.75} aria-hidden="true" />
            <span>Catchment multidisciplinary team roster &amp; duty allocations</span>
          </h2>
          <span className={styles.badgePill} id="teamStaffCountBadge">
            {teamConfig.staff} key clinicians active
          </span>
        </div>
        <div className={styles.panelBody}>
          <div className={styles.teamRosterGrid}>
            {DEMO_COMMUNITY_STAFF.map((staff) => (
              <div key={staff.name} className={styles.staffCard}>
                <div className={styles.staffHead}>
                  <div>
                    <div
                      className={styles.staffName}
                      id={staff.name === "Dr A. Nair" ? "leadConsultantName" : undefined}
                    >
                      {staff.name === "Dr A. Nair" ? teamConfig.consultant : staff.name}
                    </div>
                    <div className={styles.staffRole}>{staff.role}</div>
                  </div>
                  <span className={`${styles.statusPillBadge} ${styles[staff.statusTone]}`}>{staff.status}</span>
                </div>
                <div className={styles.staffMetrics}>
                  <span>
                    Caseload: <b>{staff.caseload}</b>
                  </span>
                  <span>
                    Ext: <b>{staff.ext}</b>
                  </span>
                  <span>{staff.assignment}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className={styles.clinicFleetGrid}>
        <div className={styles.cardPanel}>
          <div className={styles.panelHead}>
            <h3 className={`${styles.panelTitle} ${styles.titleMd}`}>Clinic room utilisation</h3>
            <span className={styles.badgePill}>3 rooms active</span>
          </div>
          <div className={styles.panelBody}>
            <div className={styles.clinicRoomItem}>
              <div className={styles.clinicRoomTop}>
                <span className={styles.clinicRoomTitle}>Room 1 · consultant clinic</span>
                <span className={`${styles.statusPillBadge} ${styles.good}`}>
                  {clock(9)} to {clock(13)}
                </span>
              </div>
              <span className={styles.roomDetail}>Dr K. Rao · urgent intakes &amp; medication reviews</span>
            </div>
            <div className={styles.clinicRoomItem}>
              <div className={styles.clinicRoomTop}>
                <span className={styles.clinicRoomTitle}>Room 2 · Depot &amp; Physical Health</span>
                <span className={`${styles.statusPillBadge} ${styles.good}`}>
                  {clock(9)} to {clock(16, 30)}
                </span>
              </div>
              <span className={styles.roomDetail}>RN C. Davis · Long-acting injections, ECG, metabolic monitoring</span>
            </div>
            <div className={styles.clinicRoomItem}>
              <div className={styles.clinicRoomTop}>
                <span className={styles.clinicRoomTitle}>Room 3 · crisis walk-in &amp; triage</span>
                <span className={`${styles.statusPillBadge} ${styles.warn}`}>Active standby</span>
              </div>
              <span className={styles.roomDetail}>Dr J. Lim · Urgent walk-in community assessments</span>
            </div>
          </div>
        </div>

        <div className={styles.cardPanel}>
          <div className={styles.panelHead}>
            <h3 className={`${styles.panelTitle} ${styles.titleMd}`}>Mobile outreach vehicles</h3>
            <span className={styles.badgePill}>2 vehicles</span>
          </div>
          <div className={styles.panelBody}>
            <div className={styles.clinicRoomItem}>
              <div className={styles.clinicRoomTop}>
                <span className={styles.clinicRoomTitle} id="fleetVehicle1Title">
                  {teamConfig.fleet1}
                </span>
                <span className={`${styles.statusPillBadge} ${styles.warn}`}>In field</span>
              </div>
              <span className={styles.roomDetail}>Staff: T. Bradley RN &amp; Dr J. Lim · scheduled home visits</span>
            </div>
            <div className={styles.clinicRoomItem}>
              <div className={styles.clinicRoomTop}>
                <span className={styles.clinicRoomTitle} id="fleetVehicle2Title">
                  {teamConfig.fleet2}
                </span>
                <span className={`${styles.statusPillBadge} ${styles.good}`}>At base</span>
              </div>
              <span className={styles.roomDetail}>Staff: M. Davies SW · available for urgent dispatch</span>
            </div>
            <div className={styles.clinicRoomItem}>
              <div className={styles.clinicRoomTop}>
                <span className={styles.clinicRoomTitle}>Morning MDT huddle log</span>
                <span className={`${styles.statusPillBadge} ${styles.neutral}`}>{clock(10)} completed</span>
              </div>
              <span className={styles.roomDetail}>14 catchment cases reviewed · 2 inpatient transfers coordinated</span>
            </div>
          </div>
        </div>
      </div>
    </>
  ) : (
    <section
      className={v6.sideCard}
      id="section-team-workspace"
      aria-labelledby="ward-community-roster-title"
      data-testid="ward-community-roster"
    >
      <div className={v6.sideHead}>
        <h3 id="ward-community-roster-title" className={v6.sideTitle}>
          On duty today
        </h3>
        <span id="teamStaffCountBadge" className={v6.sideMeta}>
          Sample roster
        </span>
      </div>
      <p className={v6.sampleNote} role="note">
        Illustrative staffing and logistics only.
      </p>
      <ul className={v6.roster} aria-label="Sample roster, illustrative">
        {SAMPLE_ROSTER.map((member) => (
          <li key={member.role} className={v6.rosterRow}>
            <span className={v6.initials} aria-hidden="true">
              {member.initials}
            </span>
            <span className={v6.rosterWho}>
              <span className={v6.rosterRole} id={member.lead ? "leadConsultantName" : undefined}>
                {member.role}
              </span>
              <span className={v6.rosterDetail}>{member.detail}</span>
            </span>
            <span className={v6.rosterStatus}>
              <StatusGlyph tone={ROSTER_TONE[member.status]} size={9} />
              {member.status}
            </span>
          </li>
        ))}
      </ul>
      <details className={v6.sampleMore}>
        <summary>Sample rooms and vehicles</summary>
        <ul className={v6.sampleList} aria-label="Sample clinic rooms and vehicles, illustrative">
          <li>
            <span>Clinic room 1 · depot clinic</span>
            <span className={v6.rosterDetail}>Active</span>
          </li>
          <li>
            <span>Clinic room 2 · consultant reviews</span>
            <span className={v6.rosterDetail}>Active</span>
          </li>
          <li>
            <span>Clinic room 3 · urgent intake</span>
            <span className={v6.rosterDetail}>Standby</span>
          </li>
          <li>
            <span id="fleetVehicle1Title">Outreach vehicle 1 (dual crew)</span>
            <span className={v6.rosterDetail}>In field</span>
          </li>
          <li>
            <span id="fleetVehicle2Title">Outreach vehicle 2 (secondary)</span>
            <span className={v6.rosterDetail}>At base</span>
          </li>
        </ul>
      </details>
    </section>
  );
  return onDutyPanel;
}

/**
 * Provenance, coverage limits and team facts: what this page can and cannot tell you. Rendered
 * inside the one closed About this data section, so it carries no disclosure of its own (Q107).
 */
export function communityCoveragePanel(view: CommunityScreenView) {
  const {
    canOpenHref,
    team,
    isDemoMode,
    unattributable,
    nearDuplicates,
    sameService,
    ratifiedBy,
    waitlistedForTeam,
    suburbsNamingTeam,
  } = view;
  const coveragePanel = (
    <div style={{ display: isDemoMode ? "none" : "block" }} aria-hidden={isDemoMode ? "true" : undefined}>
      <div className={styles.governanceBody} data-testid="ward-community-limits">
        {/* Coverage limits */}
        <div className={styles.cardPanel}>
          <div className={styles.panelHead}>
            <h3 className={styles.panelTitle}>
              <span>Coverage limits</span>
            </h3>
          </div>
          <div className={styles.panelBody} role="region" aria-label="Coverage limits details" tabIndex={0}>
            <ul className={styles.limitsList}>
              <li>
                <strong>Completeness.</strong> Only admissions linked to a referral this page can find are shown;{" "}
                <span>{unattributable.length}</span> {unattributable.length === 1 ? "admission is" : "admissions are"}{" "}
                counted rather than shown.
              </li>
              <li>
                <strong>Current care.</strong> No community-team closure is recorded, so prior acceptance does not
                establish current care.
              </li>
              <li data-testid="ward-community-limits-follow-up">
                <strong>Follow-up.</strong> Follow-up arrangements and contact outcomes can be recorded for this team.
                Back in the community lists recorded discharges into the community.
              </li>
              <li>
                <strong>Referrals raised.</strong> A referral sent before the team was recorded does not name its team.
              </li>
              <li>
                <strong>Population.</strong> This page lists people referred to this team, not everyone who lives in its
                area.
              </li>
              <li>
                <strong>Dates.</strong> Times say how long ago something happened, not its date.
              </li>
            </ul>
          </div>
        </div>

        {/* This team facts */}
        <div className={styles.cardPanel} data-testid="ward-community-facts">
          <div className={styles.panelHead}>
            <h3 className={styles.panelTitle}>
              <span>About this team</span>
            </h3>
          </div>
          <div className={styles.panelBody} role="region" aria-label="This team details" tabIndex={0}>
            <dl className={styles.factsList}>
              <div className={styles.factsRow}>
                <dt>Name recorded as</dt>
                <dd>{team.name}</dd>
              </div>
              <div className={styles.factsRow}>
                <dt>Suburbs naming it</dt>
                <dd data-testid="ward-community-suburb-count">
                  {suburbsNamingTeam === undefined ? "Not known" : suburbsNamingTeam}
                </dd>
              </div>
              <div className={styles.factsRow}>
                <dt>Entries with similar names</dt>
                <dd>{nearDuplicates.length}</dd>
              </div>
              <div className={styles.factsRow}>
                <dt>Hours, contacts, staffing</dt>
                <dd>Invented demo contacts held; roster not held</dd>
              </div>
            </dl>
          </div>
        </div>

        {/* Quick links */}
        <div className={styles.cardPanel} data-testid="ward-community-links">
          <div className={styles.panelHead}>
            <h3 className={styles.panelTitle}>
              <span>Go to</span>
            </h3>
          </div>
          <div className={styles.panelBody} role="region" aria-label="Go to links" tabIndex={0}>
            <ul className={styles.linksList}>
              {/* SA-30: a desk held to one team may not open the list of every team. */}
              {canOpenHref(ALL_TEAMS_HREF) ? (
                <li>
                  <Link className={styles.linksItem} href={ALL_TEAMS_HREF}>
                    All community teams
                  </Link>
                </li>
              ) : null}
              <li>
                <Link className={styles.linksItem} href={WARD_REFERRAL_INTAKE_HREF}>
                  New referral
                </Link>
              </li>
              <li>
                <Link className={styles.linksItem} href="/bedchart/referrals">
                  Referrals
                </Link>
              </li>
            </ul>
          </div>
        </div>

        {/* Provenance and matching limits */}
        <div
          className={styles.aboutPage}
          data-testid="ward-community-about"
          role="group"
          aria-label="Community data provenance and matching limits"
        >
          <div className={styles.noticeGroup}>
            <p className={styles.notice} data-testid="ward-community-placeholder-notice">
              <strong>This team name comes from the 2015 suburb and team list.</strong> It is not a current roster of
              Western Australian community services. No team has agreed to be represented.{" "}
              {nearDuplicates.length > 0 ? (
                <strong data-testid="ward-community-near-duplicate-warning">
                  {" "}
                  That document also spells some teams more than one way, and this is one of them: it also contains{" "}
                  {nearDuplicates.map((name, index) => (
                    <span key={name}>
                      {index > 0 ? (index === nearDuplicates.length - 1 ? " and " : ", ") : ""}
                      <span className={styles.fieldName}>{name}</span>
                    </span>
                  ))}
                  {nearDuplicates[nearDuplicates.length - 1].endsWith(".") ? "" : "."} Those are separate pages:
                  somebody referred under another spelling is on that page, not this one.
                </strong>
              ) : null}
            </p>

            {sameService.length > 0 && ratifiedBy !== undefined ? (
              <p className={styles.ratifiedNotice} data-testid="ward-community-ratified-alias">
                <strong>
                  {ratifiedBy.decidedByKind === "person"
                    ? "A person has ruled that this team and "
                    : "This team has been recorded as the same service as "}
                  {sameService.map((name, index) => (
                    <span key={name}>
                      {index > 0 ? (index === sameService.length - 1 ? " and " : ", ") : ""}
                      <span className={styles.fieldName}>{name}</span>
                    </span>
                  ))}
                  {ratifiedBy.decidedByKind === "person" ? " are one service." : ", pending review."}
                </strong>{" "}
                This is a judgement about the real clinic, not a name match. Referrals under each spelling stay on that
                spelling&apos;s own page.
                <span className={styles.ratifiedProvenance} data-testid="ward-community-ratified-provenance">
                  {ratifiedBy.decidedByKind === "person" ? (
                    <>
                      Decided by {ratifiedBy.decidedBy} on {ratifiedBy.decidedOn}, after being shown each spelling and
                      the suburbs it routes.
                    </>
                  ) : (
                    <>
                      Recorded by {ratifiedBy.decidedBy} on {ratifiedBy.decidedOn}. No person has seen these spellings
                      or the suburbs they route, and this entry is waiting to be reviewed. Treat it as a working note,
                      not as a decision anyone has signed.
                    </>
                  )}
                </span>
              </p>
            ) : null}

            <p className={styles.notice} data-testid="ward-community-unattributable">
              <strong>
                {unattributable.length}{" "}
                {unattributable.length === 1
                  ? "admission is on no community team's page"
                  : "admissions are on no community team's page"}
                .
              </strong>{" "}
              Only admissions linked to a referral naming this team appear here. Admissions without a matching referral,
              or whose referral asked only for a bed or emergency department, appear on no team page. This is not a
              geographic or complete population view.
            </p>
          </div>

          <p className={styles.provenance} data-testid="ward-community-association">
            Matches use the destination team written on the referral, never home region. A later decline or cancellation
            does not remove that association.{" "}
            <strong>
              {waitlistedForTeam.length}{" "}
              {waitlistedForTeam.length === 1
                ? "admission is matched to this team and still on the waiting list"
                : "admissions are matched to this team and still on the waiting list"}
              .
            </strong>{" "}
            {waitlistedForTeam.length === 1 ? "That person is" : "Those people are"} in neither admitted list nor the
            unmatched count.
          </p>
        </div>
      </div>
    </div>
  );
  return coveragePanel;
}
