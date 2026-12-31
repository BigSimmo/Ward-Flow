"use client";

import { RECORDED_END_TIME_PASSED } from "@/components/ward-management/ward-legal-end-time";
import { useMemo, type ReactNode } from "react";
import { Send, Tv, UserPlus, Zap } from "lucide-react";
import { bedMeetingTvHref, WARD_REFERRAL_INTAKE_HREF } from "@/components/ward-management/ward-nav";
import { useCanOpenHref } from "@/components/ward-management/shell/ward-access";
import { useEffectiveWardAccess } from "@/components/ward-management/shell/ward-access-store";
import { useWardFeatureFlag } from "@/components/ward-management/shell/ward-feature-flag-store";
import { formatInstant, formatInstantWithDay } from "@/components/ward-management/ward-clock";
import {
  acceptedInEdAt,
  acceptedNotPulledInEd,
  acceptedReferralsAwaitingPull,
} from "@/components/ward-management/ward-accepted-awaiting-pull";
import { edById } from "@/components/ward-management/ward-sites";
import { useWardFlowClock, useWardFlowSelect } from "@/components/ward-management/ward-flow-provider";
import { CountBreakdown } from "@/components/ward-management/count-breakdown";
import type { BreakdownRow } from "@/components/ward-management/count-breakdown-model";
import {
  acceptedNotPulledRows,
  noMovementYetFacts,
  waitingTransitFacts,
} from "@/components/ward-management/count-breakdown-rows";
import { patientHref } from "@/components/ward-management/shell/ward-facade";
import { resolveSubjectPatient } from "@/components/ward-management/ward-patient-resolver";
import { useSinceLastLookReview } from "@/components/ward-management/since-last-look-pill";

import {
  Button,
  Hero,
  HeroAct,
  HeroBand,
  HeroFigures,
  HeroQuickChips,
  HeroTop,
  LiveChip,
  SrOnly,
  folderTabClasses,
  useIsPhone,
  useMediaQuery,
  type CheckingItem,
  type WfTone,
} from "@/components/wf";

import styles from "./ed-overview.module.css";
import pageTop from "@/components/ward-management/page-top-title.module.css";

type EdOverviewDepartment = {
  id: string;
  name: string;
  code: string;
  service: string;
  waiting: number;
  longest: string;
  /** Sorts the Switch ED band, longest wait first; without it the band keeps the given order. */
  longestMinutes?: number;
  breaches: number;
};

/** A hero highlight (v10): pressing one dims the other rows. */
type EdOverviewChip = { id: string; label: string; value: number; tone?: WfTone; word?: string };

type Props = {
  departmentId: string;
  departments: EdOverviewDepartment[];
  /** People on this department's psychiatry board: the first figure. */
  onBoard: number;
  /**
   * Audit two #91: the board's split ("8 waiting, 1 in transit") reads in the first figure's
   * breakdown, over the same people the figure counts, not under the act row.
   */
  onBoardBreakdown?: {
    rows: () => readonly BreakdownRow[];
    waiting: number;
    inTransit: number;
    /** FE-14, MR-04: in the department with no movement yet, listed above the board rows. */
    noRequest?: number;
    asked?: number;
  };
  /** Audit two #115: the act button opens the longest-waiting person over the access target. */
  onOpenNext?: () => void;
  /** Clinical sitting 26 Dec 2026, Q10: people here with a form past its typed end; leads the act row. */
  formsPassed?: number;
  onOpenPassedForm?: () => void;
  chips: EdOverviewChip[];
  /** The pressed chip, or null when nothing is highlighted. */
  highlight: string | null;
  onHighlight: (id: string | null) => void;
  /** "N of M past 24h, everyone stays on the board" while a chip is pressed. */
  highlightNote?: ReactNode;
  checks: CheckingItem[];
  /**
   * Opens the one referral slide-out, from this department (option B, 13 Oct 2026). Every desk gets
   * the New referral chip (page tops, Josh 9 Nov 2026), the ED desk included.
   */
  onRaiseReferral: () => void;
  /** The page's tabs (`FolderTabs`), drawn straight under the hero so the folder can measure it. */
  tabs?: ReactNode;
};

// REG-141 (signed by Josh, 31 Dec 2026): the two short screens, matching ed-overview.module.css.
const SHORT_DESKTOP_QUERY = "screen and (min-width: 64rem) and (max-height: 760px)";
const SHORT_ZOOM_QUERY = "screen and (max-width: 46.4375rem) and (max-height: 500px) and (pointer: fine)";

const shortName = (name: string) => name.replace(/ Emergency Department$/, "");

const ICON = { size: 16, strokeWidth: 1.75, "aria-hidden": true } as const;

/**
 * The department's top (page tops, Josh 9 Nov 2026), the same parts as Home's: the board figures,
 * the act row for anyone past the access target (Show highlights them on the board), the desk's jobs
 * as chips and, for every desk but an ED desk, one slim band of every emergency department, longest
 * wait first, each a link to its own board. Departments nobody waits in share one quiet cell.
 */
export function EdOverview({
  departmentId,
  departments: reported,
  onBoard: reportedOnBoard,
  onBoardBreakdown: reportedBreakdown,
  onOpenNext,
  formsPassed = 0,
  onOpenPassedForm,
  chips,
  highlight,
  onHighlight,
  highlightNote,
  checks,
  onRaiseReferral,
  tabs,
}: Props) {
  const isPhone = useIsPhone();
  const shortDesktop = useMediaQuery(SHORT_DESKTOP_QUERY);
  const shortZoom = useMediaQuery(SHORT_ZOOM_QUERY);
  const short = shortDesktop || shortZoom;
  const tvViewsOn = useWardFeatureFlag("bed-meeting-tv");
  // DA-09: an ED desk opens only its own department and not the TV, so those links follow the role filter.
  const canOpen = useCanOpenHref();
  // WT-24 and the ED desk redesign (Josh, 30 Oct 2026): an ED desk's copy holds only its own
  // department's people, so the Switch ED band is left out for that desk.
  const edDesk = useEffectiveWardAccess().role === "ed";
  // Deep audit (4 Nov 2026): off the phone the app bar always shows New referral to a desk that can
  // open the intake, so the hero's copy is left out there too. The phone bar has none, so it stays.
  const barHasReferral = !isPhone && canOpen(WARD_REFERRAL_INTAKE_HREF);
  // The Demo pill reads the clock, as on every other page top ("Demo 10:42").
  const now = useWardFlowClock();
  // FLOW-1: people accepted into a ward, bed not pulled, have no movement but are still in the
  // department, so every count here includes them, as Home's "Accepted, bed not pulled" list does.
  const { patients, referrals, units, movements } = useWardFlowSelect("patients", "referrals", "units", "movements");
  const edAccepted = useMemo(
    () => acceptedNotPulledInEd(acceptedReferralsAwaitingPull(referrals, units, movements)),
    [referrals, units, movements],
  );
  const acceptedAt = (edId: string) => acceptedInEdAt(edAccepted, edById(edId)?.siteCode ?? "");
  const departments = reported.map((department) => ({
    ...department,
    waiting: department.waiting + acceptedAt(department.id),
  }));
  const acceptedHere = acceptedAt(departmentId);
  const onBoard = reportedOnBoard + acceptedHere;
  const onBoardBreakdown = reportedBreakdown && {
    ...reportedBreakdown,
    // DA-064: the accepted people are rows too, so the list always adds up to the figure.
    rows: () => [
      ...reportedBreakdown.rows(),
      ...acceptedNotPulledRows(
        edAccepted.filter((item) => item.referral.originSiteCode === edById(departmentId)?.siteCode),
        (item) => {
          const person = resolveSubjectPatient(item.referral, { patients, referrals, movements });
          return person.patient
            ? { name: person.formalName, umrn: person.umrn, href: patientHref(person.patient.id) }
            : { name: "Name not recorded" };
        },
        canOpen,
      ),
    ],
    waiting: reportedBreakdown.waiting + acceptedHere,
  };
  // Page tops (QA, 10 Nov 2026): the since-you-last-looked review is a hero chip, as on the ward
  // ("Updates 2"); it shows only while there is something to review (Simplification A4).
  const updates = useSinceLastLookReview(`ed:${departmentId}`);
  const current = departments.find((department) => department.id === departmentId);
  if (!current) return null;

  const chipOf = (id: string) => chips.find((chip) => chip.id === id);
  const past = chipOf("past");
  const noBed = chipOf("no_bed");
  const underForm = chipOf("under_form");
  const longest = checks.find((check) => check.id === "longest")?.value ?? "—";
  const tvHref = bedMeetingTvHref({ ed: departmentId });
  const addPatientHref = "/bedchart/people/new";
  const waitingEds = departments
    .filter((department) => department.waiting > 0)
    .sort((a, b) => (b.longestMinutes ?? 0) - (a.longestMinutes ?? 0) || b.waiting - a.waiting);
  const clearEds = departments.filter((department) => department.waiting === 0);
  const edLink = (id: string) => {
    const href = `/bedchart/ed/${id}`;
    // DA-09: a department this desk cannot open keeps its figures but is not a link; this one is here.
    return id !== departmentId && canOpen(href) ? href : undefined;
  };

  const jobChips = (
    <HeroQuickChips
      label="Board jobs"
      items={[
        // The updates since you last looked lead the row: "Updates 2" on a phone, "Updates since
        // 10:27 2" on a wider screen.
        ...(updates.count > 0
          ? [
              {
                id: "updates",
                label: "Since you looked",
                icon: <Zap {...ICON} />,
                count: updates.count,
                countLabel: `${updates.count === 1 ? "update" : "updates"}${isPhone ? ` since ${formatInstantWithDay(updates.since, now)}` : ""}`,
                onClick: updates.open,
                testId: "ward-ed-updates",
              },
            ]
          : []),
        // New referral repeats the app bar's, which opens the same slide-out: so it shows only
        // on a phone, and never on the ED desk (ED desk redesign, Josh 30 Oct 2026; deep
        // audit, 4 Nov 2026). The mock-up's chip row keeps the rest.
        ...(edDesk || barHasReferral
          ? []
          : [
              {
                id: "referral",
                label: "New referral",
                icon: <Send {...ICON} />,
                onClick: onRaiseReferral,
                testId: "ward-ed-raise-referral-toggle",
              },
            ]),
        // P142 (Josh, 27 Oct 2026, 10:12 PM AWST): Add patient sits beside the referral chip.
        ...(canOpen(addPatientHref)
          ? [
              {
                id: "add",
                label: "Add patient",
                main: true,
                icon: <UserPlus {...ICON} />,
                href: addPatientHref,
                testId: "ward-ed-add-patient",
              },
            ]
          : []),
        // This department's own TV screen, behind the `bed-meeting-tv` flag.
        ...(!isPhone && tvViewsOn && canOpen(tvHref)
          ? [{ id: "tv", label: "Open on TV", icon: <Tv {...ICON} />, href: tvHref, testId: "ward-ed-open-tv" }]
          : []),
      ]}
    />
  );
  const live = <LiveChip state="live" age={formatInstant(now)} onHero />;
  // REG-141: on a short screen the chips share the title's line. They move in the markup too, so
  // keyboard and reading order match the screen: chips then Demo on a short desktop; Demo (under the
  // title) then chips at 200% zoom.
  const headAside = shortDesktop ? (
    <>
      {jobChips}
      {live}
    </>
  ) : shortZoom ? (
    <>
      {live}
      {jobChips}
    </>
  ) : (
    live
  );

  return (
    <section
      className={styles.overview}
      aria-label="Emergency department overview"
      data-testid={`ward-ed-card-${departmentId}`}
    >
      <Hero
        level={1}
        className={`${pageTop.hero} ${folderTabClasses.hero} ${styles.shortHero}`}
        title={
          <>
            <SrOnly>{`${shortName(current.name)}, `}</SrOnly>
            ED psychiatry <span className={styles.titleSoft}>board</span>
          </>
        }
        aside={headAside}
      >
        <HeroTop
          figures={
            <HeroFigures
              label="Highlight people on the board"
              items={[
                {
                  id: "on-board",
                  value: onBoard,
                  label: "on the board",
                  testId: "ward-ed-figure-on-board",
                  renderPress: onBoardBreakdown
                    ? (press) => (
                        <CountBreakdown
                          value={onBoard}
                          noun={onBoard === 1 ? "person on the board" : "people on the board"}
                          countedAt={now}
                          rows={onBoardBreakdown.rows}
                          facts={() => [
                            ...waitingTransitFacts({
                              waiting: onBoardBreakdown.waiting,
                              inTransit: onBoardBreakdown.inTransit,
                              acceptedNotPulled: acceptedHere,
                            }),
                            ...noMovementYetFacts(onBoardBreakdown.noRequest ?? 0, onBoardBreakdown.asked ?? 0),
                          ]}
                          className={press.className}
                          id={press.id}
                          labelledBy={press.labelledBy}
                          testId="ward-ed-figure-on-board-breakdown"
                        >
                          {press.children}
                        </CountBreakdown>
                      )
                    : undefined,
                },
                { id: "longest", value: longest, label: "longest here", testId: "ward-ed-figure-longest" },
                ...[noBed, ...(isPhone ? [] : [underForm])]
                  .filter((chip) => chip !== undefined)
                  .map((chip) => ({
                    id: chip.id,
                    value: chip.value,
                    label: chip.label.toLowerCase(),
                    testId: `ward-ed-figure-${chip.id}`,
                  })),
              ]}
            />
          }
          act={
            formsPassed > 0 ? (
              <HeroAct
                tone="danger"
                title={
                  formsPassed === 1
                    ? RECORDED_END_TIME_PASSED
                    : `${formsPassed} recorded end times passed. Check the paper forms.`
                }
                action={
                  onOpenPassedForm
                    ? { label: "Open next", onClick: onOpenPassedForm, testId: "ward-ed-act-form" }
                    : undefined
                }
                testId="ward-ed-act"
              />
            ) : past && past.value > 0 ? (
              <HeroAct
                // Q15 (26 Dec 2026): a long wait is stated plainly, never in red.
                tone="calm"
                title={`${past.value} ${past.word ?? past.label.toLowerCase()} in ED`}
                action={
                  onOpenNext
                    ? {
                        label: "Open next: longest wait",
                        phoneLabel: "Open next",
                        // Item 11: Add patient is the header's one main button when it shows.
                        secondary: canOpen(addPatientHref),
                        onClick: onOpenNext,
                        testId: "ward-ed-act-show",
                      }
                    : undefined
                }
                testId="ward-ed-act"
              />
            ) : (
              <HeroAct
                tone="calm"
                title={`Nobody ${past?.word ?? "over the access target"} in ED`}
                testId="ward-ed-act"
              />
            )
          }
          chips={short ? undefined : jobChips}
          // The chips sit in the header line on a short screen (REG-141), so no Quick bar takes their place.
          quickBar={!short}
          band={
            edDesk ? undefined : (
              <HeroBand
                title="Switch ED"
                note="Waiting at each ED. The board also includes people in transit."
                aside="All EDs"
                asideHref={canOpen("/bedchart/ed") ? "/bedchart/ed" : undefined}
                testId="ward-ed-switch"
                noteInHead={short}
                cells={[
                  ...waitingEds.map((department) => ({
                    id: department.id,
                    label: department.code,
                    value: department.waiting,
                    sub: department.longest,
                    href: edLink(department.id),
                    // The name starts with the cell's visible words (WCAG 2.5.3, label in name).
                    ariaLabel: `${department.code} ${department.waiting}, ${department.longest}: ${department.name}, ${department.waiting} waiting, longest ${department.longest}${department.breaches > 0 ? `, ${department.breaches} over target` : ""}${department.id === departmentId ? ", this department" : ""}`,
                    testId: `ward-ed-switch-${department.id}`,
                  })),
                  ...(clearEds.length > 0
                    ? [
                        {
                          id: "clear",
                          label: clearEds.map((department) => department.code).join(" · "),
                          value: "no wait",
                          quiet: true,
                          ariaLabel: `Nobody waiting at ${clearEds.map((department) => department.name).join(", ")}`,
                        },
                      ]
                    : []),
                ]}
              />
            )
          }
        >
          {highlight && highlightNote ? (
            <span className={styles.note} aria-live="polite" data-testid="ward-ed-highlight-note">
              <span>{highlightNote}</span>
              <Button variant="onHero" size="sm" onClick={() => onHighlight(null)}>
                Clear
              </Button>
            </span>
          ) : null}
        </HeroTop>
      </Hero>
      {updates.sheet}
      {tabs}
    </section>
  );
}
