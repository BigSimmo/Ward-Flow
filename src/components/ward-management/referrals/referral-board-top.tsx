"use client";

/**
 * The Referrals board's top for the bed coordinator (page tops, Josh 9 Nov 2026). Josh kept the live
 * layout's structure: the "7 awaiting decision" headline with its oldest and median line, the
 * Decision overdue and Beds ready figures, Next overdue as the act row, the bed meeting and type
 * chips, the since-referral runway on a desktop (a quiet due-times line on a phone) and Beds ready as
 * one slim band. Every figure comes from the board; nothing here counts or decides. The other desks
 * (ward, ED, community, site bed manager) take the same structure through `ReferralDeskTop` (D-285).
 */
import type { ReactNode } from "react";
import { ChevronRight, ListOrdered } from "lucide-react";

import {
  FolderTabs,
  Hero,
  HeroAct,
  HeroBand,
  HeroFigures,
  HeroQuickChips,
  HeroTop,
  LiveChip,
  cx,
  folderTabClasses,
  type HeroChipItem,
  type HeroFigureItem,
} from "@/components/wf";
import { BED_MEETING_REFERRALS_HREF } from "@/components/ward-management/bed-meeting/bed-meeting-actions";
import { OVERDUE_AFTER_MINUTES_BY_TIER } from "@/components/ward-management/ward-operational-defaults";
import { durMinutes } from "@/components/wf";

import type { BedsReadySummary } from "./referral-board-parts";
import pageTop from "../page-top-hero.module.css";
import top from "./referral-board-top.module.css";

const CHIP_ICON = { size: 16, strokeWidth: 1.75, "aria-hidden": true } as const;

export type ReferralTopChip = { key: string; label: string; count: number };

export function ReferralCoordinatorTop({
  isPhone,
  title,
  titleMeta,
  overdueCount,
  oldest,
  overdueHighlighted,
  onOverdueFigure,
  nextOverdue,
  onNextOverdue,
  beds,
  onBeds,
  chips,
  highlight,
  onHighlight,
  runway,
  axisOpen,
  onAxis,
  viewSwitch,
  view,
  tabsAside,
  className,
  testId,
  level,
  children,
}: {
  isPhone: boolean;
  /** Heading level of the hero title: 1 when it is the page's title. */
  level?: 1 | 2;
  title: ReactNode;
  /** "Oldest 3d 3h · decided in 4h 30m (median)", worded by the board. */
  titleMeta: ReactNode;
  overdueCount: number;
  /** Desktop: the oldest wait since referral, as the hero's second figure (the line then says the median). */
  oldest?: string;
  overdueHighlighted: boolean;
  onOverdueFigure: () => void;
  /** The referral Next overdue opens: how long overdue, and who (named on a desktop). */
  nextOverdue: { by: string; name: string } | undefined;
  onNextOverdue: () => void;
  beds: BedsReadySummary;
  /** Phone: the Beds ready figure opens the beds sheet. */
  onBeds: () => void;
  chips: readonly ReferralTopChip[];
  highlight: string | null;
  onHighlight: (key: string) => void;
  /** Desktop: the since-referral runway. */
  runway: ReactNode;
  axisOpen: boolean;
  /** Phone: the due-times line opens the runway sheet. */
  onAxis: () => void;
  /** Queue and History (a PillTabs); it gets the folder tab class here. */
  viewSwitch: (className: string) => ReactNode;
  view: string;
  /** Right of the tabs: the order note, or the highlight note with Clear. */
  tabsAside: ReactNode;
  className?: string;
  testId?: string;
  /** After the tabs: the phone's waiting-time and beds sheet. */
  children?: ReactNode;
}) {
  // Opted out of the React Compiler, as the shared page top parts are (hero-top.tsx): memoising it
  // added to the Referrals phone download (script-budget.json) and changed nothing visible.
  "use no memo";
  const chipItems: HeroChipItem[] = [
    {
      id: "meeting",
      label: "Bed meeting",
      icon: <ListOrdered {...CHIP_ICON} />,
      href: BED_MEETING_REFERRALS_HREF,
      testId: "ward-referral-meeting",
    },
    ...chips.map((chip) => ({
      id: chip.key,
      label: chip.label,
      count: chip.count,
      countTone: "quiet" as const,
      pressed: highlight === chip.key,
      onClick: () => onHighlight(chip.key),
      testId: isPhone ? `ward-referral-phone-chip-${chip.key}` : `ward-referral-highlight-${chip.key}`,
    })),
  ];
  const updated = beds.oldestUpdateMinutes;
  return (
    <div className={top.wrap} data-testid={testId}>
      <Hero
        level={level}
        className={cx(pageTop.hero, folderTabClasses.hero, top.hero, className)}
        // The page's name stays in the heading for a screen reader; the slate shows no eyebrow.
        title={
          <>
            <span className="sr-only">Referrals </span>
            {title}
          </>
        }
        titleMeta={titleMeta}
        aside={<LiveChip state="live" onHero />}
        testId={isPhone ? "ward-referral-phone-hero" : undefined}
      >
        <HeroTop
          className={top.heroTop}
          testId="ward-referral-top"
          figures={
            <HeroFigures
              label="Highlight referrals"
              items={[
                {
                  id: "overdue",
                  value: overdueCount,
                  label: "Decision overdue",
                  tone: overdueCount > 0 ? "danger" : undefined,
                  onClick: overdueCount > 0 || overdueHighlighted ? onOverdueFigure : undefined,
                  testId: "ward-referral-figure-overdue",
                },
                // Simplification 26 Nov 2026 (plan flag 3): one figure looked thin beside the act card,
                // so the oldest wait moves out of the line under the title into a second figure.
                ...(!isPhone && oldest !== undefined
                  ? [
                      {
                        id: "oldest",
                        value: oldest,
                        label: "Longest referral wait",
                        testId: "ward-referral-figure-oldest",
                      },
                    ]
                  : []),
                // Desktop: the Beds ready band below carries the same total with type and stale age.
                ...(isPhone
                  ? [
                      {
                        id: "beds",
                        value: beds.total,
                        label: "Beds ready",
                        onClick: onBeds,
                        linkTestId: "ward-referral-phone-beds",
                        testId: "ward-referral-figure-beds",
                      },
                    ]
                  : []),
              ]}
            />
          }
          act={
            nextOverdue ? (
              <HeroAct
                tone="danger"
                testId="ward-referral-next"
                title={isPhone ? `Overdue by ${nextOverdue.by}` : `Overdue by ${nextOverdue.by} · ${nextOverdue.name}`}
                action={{ label: "Next overdue", onClick: onNextOverdue, testId: "ward-referral-next-overdue" }}
              />
            ) : (
              <HeroAct tone="calm" testId="ward-referral-next" title="No decision overdue" />
            )
          }
          chips={<HeroQuickChips label="Referral highlights" items={chipItems} />}
          band={
            <>
              {isPhone ? (
                <button
                  type="button"
                  className={top.dueLine}
                  aria-expanded={axisOpen}
                  onClick={onAxis}
                  data-testid="ward-referral-phone-axis"
                >
                  <span>
                    Due T1 <b>{OVERDUE_AFTER_MINUTES_BY_TIER[1] / 60}h</b> · T2{" "}
                    <b>{OVERDUE_AFTER_MINUTES_BY_TIER[2] / 60}h</b> · T3 <b>{OVERDUE_AFTER_MINUTES_BY_TIER[3] / 60}h</b>
                  </span>
                  <span className="sr-only">, waiting time against due times</span>
                  <ChevronRight size={16} aria-hidden="true" />
                </button>
              ) : (
                <div className={top.runway}>{runway}</div>
              )}
              <HeroBand
                title="Beds ready"
                fitPhone
                // Audit three #57: the stamp says whose count is old, so it is not read against Capacity's time.
                aside={updated === undefined ? undefined : `oldest ward count confirmed ${durMinutes(updated)} ago`}
                testId="ward-referral-beds-ready"
                cells={[
                  // P29 (mock-up): Locked and Being made ready are parts of the total, so they say "of which".
                  ...beds.cells.map((cell) => ({
                    id: cell.label,
                    label: cell.label === "Locked" ? "of which locked" : cell.label,
                    value: cell.value,
                  })),
                  ...(beds.preparing > 0
                    ? [
                        {
                          id: "preparing",
                          label: "of which still being made ready",
                          value: beds.preparing,
                          tone: "warning" as const,
                        },
                      ]
                    : []),
                ]}
              />
            </>
          }
        />
      </Hero>
      <FolderTabs className={top.tabs} label="Referral views" value={view} testId="ward-referral-tabs" more={tabsAside}>
        {viewSwitch(folderTabClasses.switch)}
      </FolderTabs>
      {children}
    </div>
  );
}

/**
 * D-285 (Josh, 29 Nov 2026): the ward, ED, community and site bed manager desks take the
 * coordinator's top structure. A plain title that carries the desk's scope (no uppercase label),
 * the kit figures, at most one act card when something needs doing, the desk's chips, an optional
 * band and the Queue and History folder tabs. The board words and counts every part; each desk's
 * scope, permissions and actions are unchanged.
 */
export function ReferralDeskTop({
  isPhone,
  title,
  titleMeta,
  figures,
  act,
  chips,
  band,
  viewSwitch,
  view,
  tabsAside,
  className,
  testId,
  children,
}: {
  isPhone: boolean;
  title: ReactNode;
  titleMeta?: ReactNode;
  figures: HeroFigureItem[];
  /** The one next step, only when something needs doing. */
  act?: ReactNode;
  chips?: HeroChipItem[];
  band?: ReactNode;
  viewSwitch: (className: string) => ReactNode;
  view: string;
  tabsAside: ReactNode;
  className?: string;
  testId?: string;
  children?: ReactNode;
}) {
  "use no memo";
  return (
    <div className={top.wrap} data-testid={testId}>
      <Hero
        level={2}
        className={cx(pageTop.hero, folderTabClasses.hero, top.hero, className)}
        title={
          <>
            <span className="sr-only">Referrals </span>
            {title}
          </>
        }
        titleMeta={titleMeta}
        aside={<LiveChip state="live" onHero />}
        testId={isPhone ? "ward-referral-phone-hero" : undefined}
      >
        <HeroTop
          className={top.heroTop}
          testId="ward-referral-top"
          quickBar={false}
          figures={figures.length > 0 ? <HeroFigures label="Referral figures" items={figures} /> : undefined}
          act={act}
          chips={chips && chips.length > 0 ? <HeroQuickChips label="Referral highlights" items={chips} /> : undefined}
          band={band}
        />
      </Hero>
      <FolderTabs className={top.tabs} label="Referral views" value={view} testId="ward-referral-tabs" more={tabsAside}>
        {viewSwitch(folderTabClasses.switch)}
      </FolderTabs>
      {children}
    </div>
  );
}

/** The bed meeting agenda as the chip row's first quick link, as on the coordinator's top. */
export function bedMeetingChip(): HeroChipItem {
  return {
    id: "meeting",
    label: "Bed meeting",
    icon: <ListOrdered {...CHIP_ICON} />,
    href: BED_MEETING_REFERRALS_HREF,
    testId: "ward-referral-meeting",
  };
}

/** ROLE BRANCH (bed_manager): the title carries the site, as the coordinator's carries the count. */
export function siteDeskTitle(count: number, siteName: string | undefined): string {
  const where = siteName ? ` at ${siteName} wards` : "";
  return count === 0 ? `Nothing awaiting a decision${where}` : `${count} awaiting decision${where}`;
}

/** The coordinator's Beds ready band, for a desk that places (the ED desk). */
export function ReferralBedsBand({ beds }: { beds: BedsReadySummary }) {
  "use no memo";
  const updated = beds.oldestUpdateMinutes;
  return (
    <HeroBand
      title="Beds ready"
      aside={updated === undefined ? undefined : `oldest ward count confirmed ${durMinutes(updated)} ago`}
      testId="ward-referral-beds-ready"
      cells={[
        // P29 (psychology audit, mock-up): Locked and Being made ready are parts of the total, not more
        // beds beside it, so they say so ("of which") and nobody adds them to Adult, Older adult, Youth.
        ...beds.cells.map((cell) => ({
          id: cell.label,
          label: cell.label === "Locked" ? "of which locked" : cell.label,
          value: cell.value,
        })),
        ...(beds.preparing > 0
          ? [
              {
                id: "preparing",
                label: "of which still being made ready",
                value: beds.preparing,
                tone: "warning" as const,
              },
            ]
          : []),
      ]}
    />
  );
}

/** Phone: the due-times line that opens the waiting-time sheet, as on the coordinator's top. */
function ReferralDueLine({ open, onOpen }: { open: boolean; onOpen: () => void }) {
  "use no memo";
  return (
    <button
      type="button"
      className={top.dueLine}
      aria-expanded={open}
      onClick={onOpen}
      data-testid="ward-referral-phone-axis"
    >
      <span>
        Due T1 <b>{OVERDUE_AFTER_MINUTES_BY_TIER[1] / 60}h</b> · T2 <b>{OVERDUE_AFTER_MINUTES_BY_TIER[2] / 60}h</b> · T3{" "}
        <b>{OVERDUE_AFTER_MINUTES_BY_TIER[3] / 60}h</b>
      </span>
      <span className="sr-only">, waiting time against due times</span>
      <ChevronRight size={16} aria-hidden="true" />
    </button>
  );
}

/** The runway (desktop) or the due-times line (phone), as the coordinator's band leads. */
export function ReferralRunwayBand({
  isPhone,
  runway,
  axisOpen,
  onAxis,
}: {
  isPhone: boolean;
  runway: ReactNode;
  axisOpen: boolean;
  onAxis: () => void;
}) {
  "use no memo";
  return isPhone ? <ReferralDueLine open={axisOpen} onOpen={onAxis} /> : <div className={top.runway}>{runway}</div>;
}
