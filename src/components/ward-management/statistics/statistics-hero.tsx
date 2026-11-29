"use client";

import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ComponentPropsWithoutRef,
  type ReactNode,
} from "react";
import { Download, type LucideIcon } from "lucide-react";

import {
  Button,
  Card,
  CardHead,
  Hero,
  HeroTop,
  LiveChip,
  SrOnly,
  cx,
  folderTabClasses,
  useIsPhone,
} from "@/components/wf";
import { useWardFlowClock, useWardFlowSelect } from "@/components/ward-management/ward-flow-provider";
import {
  formatInstant,
  formatSheetMoment,
  type ClockZoneLabel,
  type Instant,
} from "@/components/ward-management/ward-clock";
import { useClockZoneLabel } from "@/components/ward-management/use-clock-zone-label";
import { WardPrototypeFooter } from "@/components/ward-management/shell/ward-prototype-footer";
import type { StatisticsSection } from "./statistics-sections";

import { StatisticsNav, StatisticsSamplesChip, type StatisticsNavSection } from "./statistics-nav";
import { downloadCsv, statisticsExportLines, type StatisticsExport } from "./statistics-csv";
import { useShareMenuHosted, useShareOutput } from "./statistics-share";
import { browseMeta, useBrowseEmbedded, useBrowseLead } from "./statistics-browse-slot";
import browseStyles from "./statistics-browse.module.css";
import styles from "./statistics-hero.module.css";
import topTitle from "../shell/page-top-title.module.css";
import phoneStyles from "./statistics-phone.module.css";
import { useExecutiveStatistics, useExecutiveStatisticsControl } from "./executive-statistics-context";
import { ExecutiveStatisticsUnavailable } from "./statistics-small-numbers";
import { useEffectiveWardAccess } from "../shell/ward-access-store";

/** The v10 phone eyebrow's section word ("Statistics · Compare"). */
const PHONE_SECTION_WORD: Partial<Record<StatisticsNavSection, string>> = {
  overview: "Overview",
  compare: "Compare",
};

/**
 * The phone hero's action row (v10 phone): the page's own control (Change ward), if any. The time
 * range pill is gone on phone (audit stats-5, 13 Oct 2026): only Now was live, and the Live pill on
 * the eyebrow line already says the figures are current. It returns when history exists.
 */
function PhoneHeroActions({ titleAction }: { titleAction?: ReactNode }) {
  if (!titleAction) return null;
  return (
    <span className={phoneStyles.heroActions}>
      <span className={styles.phoneTitleAction}>{titleAction}</span>
    </span>
  );
}

const STATISTICS_LIVE_KEYS = [
  "units",
  "admissions",
  "movements",
  "referrals",
  "bedReleases",
  "leaveBeds",
  "patients",
  "dayZero",
  "configuration",
  "eventLog",
  "morningRollupConfirmations",
] as const;

/**
 * Live figures that can be held still. While paused, the screen keeps reading the state and clock
 * it had at the moment of pausing, so a reader can finish a table without it reordering under them.
 */
export function useStatisticsLive() {
  // Only the fields the statistics and weekly report pages read, not the whole value, which
  // changes on every unrelated update. One object per change of these fields.
  const picked = useWardFlowSelect(...STATISTICS_LIVE_KEYS);
  const { units, admissions, movements, referrals, bedReleases, leaveBeds, patients } = picked;
  const { dayZero, configuration, eventLog, morningRollupConfirmations } = picked;
  const state = useMemo(
    () => ({
      units,
      admissions,
      movements,
      referrals,
      bedReleases,
      leaveBeds,
      patients,
      dayZero,
      configuration,
      eventLog,
      morningRollupConfirmations,
    }),
    [
      units,
      admissions,
      movements,
      referrals,
      bedReleases,
      leaveBeds,
      patients,
      dayZero,
      configuration,
      eventLog,
      morningRollupConfirmations,
    ],
  );
  const now = useWardFlowClock();
  const [held, setHeld] = useState<{ state: typeof state; now: Instant } | null>(null);
  const lastUnpausedSnapshotRef = useRef({ state, now });
  useEffect(() => {
    if (held === null) {
      lastUnpausedSnapshotRef.current = { state, now };
    }
  }, [state, now, held]);
  const togglePause = useCallback(() => setHeld((current) => (current ? null : lastUnpausedSnapshotRef.current)), []);
  return {
    state: held ? held.state : state,
    now: held ? held.now : now,
    paused: held !== null,
    togglePause,
  };
}

/** What a statistics page shows in its hero on a phone, in place of the desktop title and figures. */
export type StatisticsPhoneHero = {
  /** A short eyebrow in place of the page's detail line ("ARM · East Metro"). */
  eyebrow?: ReactNode;
  title?: ReactNode;
  sub?: ReactNode;
  lead?: ReactNode;
  stats?: ReactNode;
};

/**
 * The page-top redesign (Josh, 9 Nov 2026): one plain title with a soft second part, the Live pill,
 * then the page's own `HeroTop` (figures, act row, chips, band). The sections follow as folder tabs.
 * `content` receives the hero's export, so the page can offer it as a chip.
 */
export type StatisticsHeroTop = {
  title: ReactNode;
  /** The quieter second part of the title ("right now", "Royal Perth · adult locked"). */
  soft?: ReactNode;
  /** The Live pill beside the title; off where the title needs the width (a ward's phone top). Default on. */
  live?: boolean;
  content: (tools: { exportFigures?: () => void }) => ReactNode;
};

/** Downloads the hero's figures as a CSV, stamped with the board's date, time and zone words (F-113). */
export function downloadStatisticsFigures(
  exportFigures: StatisticsExport,
  now: Instant,
  dayZero: Date,
  zone?: ClockZoneLabel,
) {
  downloadCsv(
    `bedchart-synthetic-${exportFigures.stem}-figures.csv`,
    // The sheet moment every other export is stamped with (time audit D13, 13 Nov 2026).
    statisticsExportLines(exportFigures, formatSheetMoment(now, dayZero, { includeYearAndZone: true, zone })),
  );
}

/**
 * The one hero band on every statistics page: eyebrow, title and counts on the first row, the
 * section track with the Live chip and the Samples switch on the second. With `top`, the page-top
 * redesign instead (see `StatisticsHeroTop`).
 */
export function StatisticsHero(props: Omit<Parameters<typeof StatisticsHeroView>[0], "frame">) {
  const control = useExecutiveStatisticsControl();
  const data = useExecutiveStatistics();
  const access = useEffectiveWardAccess();
  if (control.executive || access.role === "executive") {
    if (!data) return <ExecutiveStatisticsUnavailable />;
    return (
      <StatisticsHeroView
        {...props}
        now={data.network.asAt.now}
        paused={control.paused}
        onTogglePause={control.togglePause ?? undefined}
        frame={{
          wardCount: data.wards.length,
          dayZero: new Date(data.network.asAt.dayZero),
          liveNow: data.network.asAt.now,
        }}
      />
    );
  }
  return <OperationalStatisticsHero {...props} />;
}

function OperationalStatisticsHero(props: Omit<Parameters<typeof StatisticsHeroView>[0], "frame">) {
  const { units, dayZero } = useWardFlowSelect("units", "dayZero");
  const liveNow = useWardFlowClock();
  return <StatisticsHeroView {...props} frame={{ wardCount: units.length, dayZero, liveNow }} />;
}

function StatisticsHeroView({
  section,
  slug,
  eyebrow,
  title,
  titleAction,
  stats,
  now: nowProp,
  paused,
  onTogglePause,
  navTestId,
  tools,
  chips,
  exportFigures,
  phone,
  top,
  plainTop,
  frame,
}: {
  section: StatisticsNavSection;
  /** The unit, service or team the page shows, so its own tab links back to it. */
  slug?: string;
  eyebrow: ReactNode;
  title: ReactNode;
  /** A control beside the title, such as "Change ward". */
  titleAction?: ReactNode;
  stats?: ReactNode;
  now?: Instant;
  paused: boolean;
  onTogglePause?: () => void;
  navTestId?: string;
  /** Page tools on the band (print, the matching index), before the time range. */
  tools?: ReactNode;
  /** v10 count chips (five at most) on their own line under the title, in place of `stats`. */
  chips?: ReactNode;
  /**
   * "Export the figures" in the hero's action slot (v10: the header's one primary is New referral,
   * so Export lives here). Open to every role; it downloads the hero's figures as a CSV.
   */
  exportFigures?: StatisticsExport;
  /** Phone only (v10 phone): a sentence title, its subtitle, a leading ring and up to three figures. */
  phone?: StatisticsPhoneHero;
  /** The page-top redesign (9 Nov 2026), on every size; `eyebrow`, `stats`, `chips` and `phone` are then unused. */
  top?: StatisticsHeroTop;
  /**
   * Role desks, desktop: the plain page top (title, Live pill, figure row, tool chips; no eyebrow),
   * built from the page's own `title`, `stats` and tools. A phone keeps its own hero.
   */
  plainTop?: boolean;
  frame: { wardCount: number; dayZero: Date; liveNow: Instant };
}) {
  const { wardCount, dayZero, liveNow } = frame;
  const zone = useClockZoneLabel();
  const now = nowProp ?? liveNow;
  const isPhone = useIsPhone();
  // Simplification mock-up (26 Nov 2026): on a page with a second output the figures join the one
  // Share menu at the end of the tabs row, and the hero's Export chip or button closes up.
  const exportShared = useShareOutput(
    exportFigures
      ? // Network keeps Share on every view (Bed board, Movement, Map), though only the board has a chart CSV.
        { id: "hero-figures", kind: "csv", label: "Export figures", order: 0, pinned: section === "hub" }
      : null,
    () => {
      if (exportFigures) downloadStatisticsFigures(exportFigures, now, dayZero, zone);
    },
  );
  // With chips (Summary) Export sits in the title row's action slot; with hero figures it leads
  // the band's tool row, so it never adds a row of its own under the figures.
  // Example history is an item of the tabs row's Share menu (audit two #97); the chip stays only
  // where no tabs row is drawn, and the tool row closes up when it holds nothing.
  const shareHosted = useShareMenuHosted();
  const exportButton =
    exportFigures && !exportShared ? (
      <Button
        variant="light"
        size="sm"
        icon={Download}
        data-testid="ward-statistics-export"
        onClick={() => downloadStatisticsFigures(exportFigures, now, dayZero, zone)}
      >
        Export the figures
      </Button>
    ) : null;
  if (plainTop && !isPhone && !top) {
    // Role desks: the demo's plain page top, with the page's own figures as the figure row and its
    // tools as the chip row beside them.
    const toolRow =
      exportButton || tools || !shareHosted ? (
        <div className={styles.heroToolRow}>
          {exportButton}
          {tools ? <span className={styles.heroTools}>{tools}</span> : null}
          <StatisticsSamplesChip />
        </div>
      ) : undefined;
    return (
      <>
        <Hero
          level={1}
          className={cx(topTitle.hero, folderTabClasses.hero)}
          // The eyebrow's words (section, "Counts only, so people are not listed") stay for a screen reader.
          title={
            <>
              <SrOnly>{eyebrow} · </SrOnly>
              {title}
            </>
          }
          titleMeta={titleAction ? <span className={styles.titleAction}>{titleAction}</span> : undefined}
          aside={
            <LiveChip
              state={paused ? "paused" : "live"}
              onHero
              age={formatInstant(now)}
              onTogglePause={onTogglePause}
            />
          }
        >
          <HeroTop figures={stats} chips={toolRow} />
        </Hero>
        <StatisticsNav
          currentSection={section}
          activeSlug={slug}
          withSamples={false}
          wardCount={wardCount}
          variant="folder"
          testId={navTestId}
        />
      </>
    );
  }
  if (top) {
    return (
      <>
        <Hero
          level={1}
          className={cx(topTitle.hero, folderTabClasses.hero)}
          title={
            <>
              {top.title}
              {top.soft ? (
                <>
                  {" "}
                  <span className={topTitle.soft}>{top.soft}</span>
                </>
              ) : null}
            </>
          }
          aside={
            top.live === false ? undefined : (
              <LiveChip
                state={paused ? "paused" : "live"}
                onHero
                age={formatInstant(now)}
                onTogglePause={onTogglePause}
              />
            )
          }
        >
          {top.content({
            exportFigures:
              exportFigures && !exportShared
                ? () => downloadStatisticsFigures(exportFigures, now, dayZero, zone)
                : undefined,
          })}
        </Hero>
        <StatisticsNav
          currentSection={section}
          activeSlug={slug}
          withSamples={false}
          wardCount={wardCount}
          variant="folder"
          testId={navTestId}
        />
      </>
    );
  }
  if (isPhone) {
    // v10 phone: eyebrow with the Live chip and its time, the title, up to three figures on
    // hairlines, the range pill (or the page's own control) with pause, then the sections as chips.
    return (
      <>
        <Hero
          level={1}
          className={cx(styles.phoneStatsHero, phone?.lead ? styles.phoneLeadBeside : undefined, folderTabClasses.hero)}
          // The phone eyebrow already keeps the page name for screen readers only; what it draws is
          // the scope, site or "Counts only", which the header does not say (Q153).
          phoneEyebrow="show"
          eyebrow={eyebrow}
          title={phone?.title ?? title}
          titleMeta={phone?.sub}
          lead={phone?.lead}
          stats={
            phone?.stats ? (
              <div className={styles.figuresSlot}>{phone.stats}</div>
            ) : (
              (chips ?? (stats ? <div className={styles.figuresSlot}>{stats}</div> : undefined))
            )
          }
          aside={
            <LiveChip
              state={paused ? "paused" : "live"}
              onHero
              age={formatInstant(now)}
              onTogglePause={onTogglePause}
            />
          }
          bar={titleAction ? <PhoneHeroActions titleAction={titleAction} /> : undefined}
        />
        {/* Final look (26 Nov 2026): the same folder tabs as Network on a phone (Network, Compare,
            Weekly, the rest under More), in place of the old row of seven section chips. */}
        <StatisticsNav
          currentSection={section}
          activeSlug={slug}
          withSamples={false}
          wardCount={wardCount}
          variant="folder"
          testId={navTestId}
        />
      </>
    );
  }
  // UX review (D-270): one header for every Statistics tab, as Network's: the tabs leave the
  // hero for the folder row under it, and the tools sit on one chip row in the hero.
  return (
    <>
      <Hero
        level={1}
        className={cx(styles.statsHero, chips ? styles.chipHero : undefined, folderTabClasses.hero)}
        eyebrow={eyebrow}
        title={title}
        titleMeta={titleAction ? <span className={styles.titleAction}>{titleAction}</span> : undefined}
        stats={chips ?? (stats ? <div className={styles.figuresSlot}>{stats}</div> : undefined)}
        statsAlign="end"
        aside={
          <LiveChip state={paused ? "paused" : "live"} onHero age={formatInstant(now)} onTogglePause={onTogglePause} />
        }
      >
        {exportButton || tools || !shareHosted ? (
          <div className={styles.heroToolRow}>
            {exportButton}
            {tools ? <span className={styles.heroTools}>{tools}</span> : null}
            <StatisticsSamplesChip />
          </div>
        ) : null}
      </Hero>
      <StatisticsNav
        currentSection={section}
        activeSlug={slug}
        withSamples={false}
        wardCount={wardCount}
        variant="folder"
        testId={navTestId}
      />
    </>
  );
}

/**
 * A statistics card: the v6 card, named by its own heading so it is a landmark, and marked as a
 * statistics panel for the shared presentation checks.
 */
export function StatCard({
  title,
  meta,
  icon,
  aside,
  action,
  className,
  children,
  ...rest
}: Omit<ComponentPropsWithoutRef<"section">, "title"> & {
  title: ReactNode;
  meta?: ReactNode;
  icon?: LucideIcon;
  aside?: ReactNode;
  action?: ReactNode;
}) {
  const id = useId();
  // Network's Browse card: the segment's first card carries the Browse head, its own control below.
  const browse = useBrowseLead();
  if (browse) {
    return (
      <Card aria-labelledby={id} data-ward-primitive="panel" className={cx(styles.card, className)} {...rest}>
        <div data-ward-primitive="panel-header">
          <CardHead id={id} title="Browse" meta={browseMeta(title, meta)} icon={icon} action={browse} />
        </div>
        {aside || action ? (
          <div className={browseStyles.tools}>
            {aside}
            {action}
          </div>
        ) : null}
        {children}
      </Card>
    );
  }
  return (
    <Card aria-labelledby={id} data-ward-primitive="panel" className={cx(styles.card, className)} {...rest}>
      <div data-ward-primitive="panel-header">
        <CardHead id={id} title={title} meta={meta} icon={icon} aside={aside} action={action} />
      </div>
      {children}
    </Card>
  );
}

/**
 * The v6 frame for a statistics section page: one hero band (section name and clock in the
 * eyebrow), the page's cards, and the synthetic-data footer.
 */
export function StatisticsPage({
  section,
  navSection,
  slug,
  testId,
  title,
  titleAction,
  stats,
  now,
  paused,
  onTogglePause,
  eyebrowLabel,
  eyebrowDetail,
  tools,
  exportFigures,
  phone,
  top,
  plainTop,
  children,
}: {
  section: StatisticsSection;
  navSection: StatisticsNavSection;
  slug?: string;
  testId: string;
  title: ReactNode;
  titleAction?: ReactNode;
  stats?: ReactNode;
  now: Instant;
  paused: boolean;
  onTogglePause?: () => void;
  /** The eyebrow's lead word when the title already names the section. Defaults to the section label. */
  eyebrowLabel?: string;
  /** What the page is about (a ward's hospital and kind), in place of the clock. */
  eyebrowDetail?: ReactNode;
  tools?: ReactNode;
  /** "Export the figures" in the hero (see `StatisticsHero`). */
  exportFigures?: StatisticsExport;
  /** The phone hero's own title, subtitle and figures (see `StatisticsHero`). */
  phone?: StatisticsPhoneHero;
  /** The page-top redesign (see `StatisticsHeroTop`). */
  top?: StatisticsHeroTop;
  /** Role desks: the plain page top without the eyebrow (see `StatisticsHero`). */
  plainTop?: boolean;
  children: ReactNode;
}) {
  const isPhone = useIsPhone();
  // Inside Network's Browse card only the page's cards show: Network has the hero, tabs and footer.
  const embedded = useBrowseEmbedded();
  if (embedded)
    return (
      <div data-testid={testId} className={browseStyles.contents}>
        {children}
      </div>
    );
  return (
    <div className={styles.page} data-testid={testId} data-ward-design="v6">
      <main id="main-content" className={styles.main}>
        <StatisticsHero
          section={navSection}
          slug={slug}
          eyebrow={
            isPhone ? (
              phone?.eyebrow ? (
                <>
                  <SrOnly>
                    <span data-testid="ward-statistics-section-eyebrow">{eyebrowLabel ?? section.label}</span> ·{" "}
                    {/* The page's identity (for a service, its hospitals) stays readable. */}
                    {eyebrowDetail ? <>{eyebrowDetail} · </> : null}
                  </SrOnly>
                  {phone.eyebrow}
                </>
              ) : eyebrowDetail ? (
                <>
                  <SrOnly>
                    <span data-testid="ward-statistics-section-eyebrow">{eyebrowLabel ?? section.label}</span> ·{" "}
                  </SrOnly>
                  {eyebrowDetail}
                </>
              ) : (eyebrowLabel ?? section.label).startsWith("Statistics ·") ? (
                <span data-testid="ward-statistics-section-eyebrow">{eyebrowLabel ?? section.label}</span>
              ) : (
                <>
                  Statistics ·{" "}
                  <span data-testid="ward-statistics-section-eyebrow">
                    {PHONE_SECTION_WORD[navSection] ?? eyebrowLabel ?? section.label}
                  </span>
                </>
              )
            ) : (
              <>
                <span data-testid="ward-statistics-section-eyebrow">{eyebrowLabel ?? section.label}</span>
                {/* No "as at" stamp: it equalled the header clock (audit two #71). */}
                {eyebrowDetail ? <> · {eyebrowDetail}</> : null}
              </>
            )
          }
          title={title}
          titleAction={titleAction}
          stats={stats}
          now={now}
          paused={paused}
          onTogglePause={onTogglePause}
          tools={tools}
          exportFigures={exportFigures}
          phone={phone}
          top={top}
          plainTop={plainTop}
        />
        {children}
        <WardPrototypeFooter testId="ward-statistics-section-footer" />
      </main>
    </div>
  );
}
