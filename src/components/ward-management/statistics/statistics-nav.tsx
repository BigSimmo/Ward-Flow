"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Suspense } from "react";
import { ChevronDown, ChevronLeft, Clock, Ellipsis } from "lucide-react";

import {
  FolderTabs,
  HeroQuickChips,
  HeroTrack,
  Segmented,
  buttonClass,
  cx,
  folderTabClasses,
  useIsPhone,
} from "@/components/wf";
import { EarlyMenu } from "@/components/ward-management/menu-early";
import { COMMUNITY_TEAM_PAGES } from "@/components/ward-management/community/community-derivations";
import { HEALTH_SERVICES } from "@/components/ward-management/ward-model";
import { allEmergencyDepartments } from "@/components/ward-management/ward-sites";
import {
  STATISTICS_COMPARE_HREF,
  STATISTICS_EDS_HREF,
  STATISTICS_HOME_HREF,
  STATISTICS_SERVICES_HREF,
  STATISTICS_TEAMS_HREF,
  STATISTICS_WARDS_HREF,
} from "./statistics-sections";
import { WEEKLY_REPORT_HREF } from "@/components/ward-management/reports/report-routes";
import { useCanOpenHref } from "@/components/ward-management/shell/ward-access";
import { useEffectiveWardAccess } from "@/components/ward-management/shell/ward-access-store";
import { statisticsHeldToOwnPlace } from "@/components/ward-management/ward-role-access";
import { useStatisticsSamples, setStatisticsSamples } from "./statistics-samples";
import { StatisticsShareMenu, useShareMenuHosted } from "./statistics-share";
import { StatisticsScopePicker } from "./statistics-scope-picker";
import styles from "./statistics-nav.module.css";
import dynamic from "next/dynamic";
import { withLoadRetry } from "@/components/ward-management/load-retry";

// Phone script budget (28 Nov 2026): the example history switch's kit code loads on its own. The
// server still draws the switch, so the page looks the same while it arrives.
const Switch = dynamic(withLoadRetry(() => import("@/components/wf/form-switch").then((m) => m.Switch)));

export type StatisticsNavSection = "hub" | "overview" | "compare" | "service" | "ward" | "ed" | "community" | "weekly";

interface StatisticsNavProps {
  currentSection?: StatisticsNavSection;
  /**
   * The unit, service or team the page shows. Since the four index pages (9 Oct 2026) each unit
   * tab opens its index, from a detail page as from anywhere else. The phone `chips` row reads it:
   * on one unit's page the row leads with a back chip to that kind's index ("All Wards").
   */
  activeSlug?: string;
  /** Leave the Samples switch out, when the hero places it on its own. */
  withSamples?: boolean;
  /** How many wards the network has, from the page's own state. Left off, Wards shows no count. */
  wardCount?: number;
  /**
   * `chips`: the phone Summary's row of section chips on the sheet under the hero (v10 phone), in
   * place of the hero track and its phone select. `folder`: the page-top tabs (Josh, 9 Nov 2026),
   * curved folder tabs under the hero on a phone and tablet and underline tabs on a desktop; render
   * it as the next sibling of the page's Hero. Defaults to `hero`.
   */
  variant?: "hero" | "chips" | "folder";
  /** The folder row's test id (defaults to `ward-statistics-nav`). */
  testId?: string;
}

/**
 * The four unit kinds. Since the simplification mock-up (26 Nov 2026) they are no longer tabs: their
 * lists are Network's Browse segments, so the tabs are Network, Compare and Weekly. A phone, which
 * keeps the four index pages, opens them from More.
 */
const UNIT_SECTIONS: readonly StatisticsNavSection[] = ["service", "ward", "ed", "community"];

/**
 * The current chip scrolls into the row's view, so a later section (Teams, Weekly) never hides
 * its own chip. Only the row scrolls, never the page.
 */
function scrollActiveIntoView(node: HTMLAnchorElement | null) {
  if (!node) return;
  // Measured from the screen, not offsetLeft, and again on the next frame: WebKit showed the
  // Weekly chip still off the right edge when the row was measured before fonts and layout settled.
  const reveal = () => {
    const row = node.parentElement;
    if (!row) return;
    const rowBox = row.getBoundingClientRect();
    const chipBox = node.getBoundingClientRect();
    // Device sweep R1-16/R2-09 (24 Oct 2026): stop at the row's own padding, so the current chip
    // keeps the page gutter beside it rather than sitting flush against the screen edge.
    const rowStyle = getComputedStyle(row);
    const startInset = parseFloat(rowStyle.paddingLeft) || 0;
    const endInset = parseFloat(rowStyle.paddingRight) || 0;
    if (chipBox.left < rowBox.left + startInset) row.scrollLeft += chipBox.left - rowBox.left - startInset;
    else if (chipBox.right > rowBox.right - endInset) row.scrollLeft += chipBox.right - rowBox.right + endInset;
  };
  reveal();
  if (typeof requestAnimationFrame === "function") requestAnimationFrame(reveal);
}

/** Each unit kind's tab is current on its index page and on any one unit's page of that kind. */
function sectionOf(pathname: string): StatisticsNavSection {
  if (pathname.includes("/statistics/compare")) return "compare";
  if (pathname.includes("/statistics/service")) return "service";
  if (pathname.includes("/statistics/ward")) return "ward";
  if (pathname.includes("/statistics/ed")) return "ed";
  if (pathname.includes("/statistics/community") || pathname.includes("/statistics/teams")) return "community";
  if (pathname.includes("/statistics/weekly")) return "weekly";
  return "hub";
}

/**
 * The router, or null when the nav renders outside the app router (a screen rendered on its own in
 * a test or preview). Links still work there; only the phone select falls back to a plain load.
 */
export function useOptionalRouter(): ReturnType<typeof useRouter> | null {
  try {
    return useRouter();
  } catch {
    return null;
  }
}

/**
 * The current path, or an empty string where no app router is mounted (a page rendered on its own,
 * as unit tests do). A page that names its own section never needs it.
 */
function useOptionalPathname(): string {
  try {
    return usePathname() || "";
  } catch {
    return "";
  }
}

/**
 * The example history switch (was "Samples"; owner polish, 3 Nov 2026). Invented 30-day charts appear
 * at the foot of the page while it is on. On by default in the demo, off in production.
 */
function StatisticsSamplesSwitch() {
  const samples = useStatisticsSamples();
  return (
    <span className={styles.samples}>
      <Switch checked={samples} onCheckedChange={setStatisticsSamples} label="Show example history" onHero />
    </span>
  );
}

/**
 * Example history as the hero's pressed chip (final look, 26 Nov 2026). Since audit two (#97) it is a
 * ticked item of the tabs row's Share menu, so the chip shows only on a desk with no tabs row.
 */
export function StatisticsSamplesChip() {
  const samples = useStatisticsSamples();
  const hosted = useShareMenuHosted();
  if (hosted) return null;
  return (
    <HeroQuickChips
      label="Statistics tools"
      items={[
        {
          id: "history",
          label: "Example history",
          icon: <Clock size={16} strokeWidth={1.75} aria-hidden="true" />,
          onClick: () => setStatisticsSamples(!samples),
          pressed: samples,
          testId: "ward-statistics-example-history",
        },
      ]}
    />
  );
}

/**
 * The statistics section track. It sits on each page's hero band: Network and Compare,
 * then the four unit kinds with their counts. On a phone it becomes one kit menu of sections.
 */
export function StatisticsNav({
  currentSection,
  activeSlug,
  withSamples = true,
  wardCount,
  variant = "hero",
  testId,
}: StatisticsNavProps) {
  const pathname = useOptionalPathname();
  const router = useOptionalRouter();

  const activeSection = currentSection || sectionOf(pathname);
  // D-80: a ward, ED or team desk opens only its own place's page, so no section leads anywhere.
  const access = useEffectiveWardAccess();
  const ownPlaceOnly = statisticsHeldToOwnPlace(access);

  // The four unit kinds open their index pages (Statistics A, 9 Oct 2026): every service, ward, ED
  // and team on one page, each the way into its own page. The tab stays current on a detail page.
  const allItems = [
    // D-77 (change 9, 21 Oct 2026): Summary and Overview are one Network page. The old Overview
    // address redirects here, and Overview's figures that Summary lacked sit on this page.
    { id: "hub", label: "Network", href: STATISTICS_HOME_HREF },
    { id: "compare", label: "Compare", href: STATISTICS_COMPARE_HREF },
    { id: "service", label: "Services", count: HEALTH_SERVICES.length, href: STATISTICS_SERVICES_HREF },
    { id: "ward", label: "Wards", count: wardCount, href: STATISTICS_WARDS_HREF },
    { id: "ed", label: "EDs", count: allEmergencyDepartments().length, href: STATISTICS_EDS_HREF },
    { id: "community", label: "Teams", count: COMMUNITY_TEAM_PAGES.length, href: STATISTICS_TEAMS_HREF },
    { id: "weekly", label: "Weekly", href: WEEKLY_REPORT_HREF },
  ] satisfies Array<{ id: StatisticsNavSection; label: string; href: string; count?: number }>;
  // Every desk sees only the sections its access opens (access audit, 31 Oct 2026), by the same
  // table the menu reads, so no tab leads to "Not part of your role".
  const canOpen = useCanOpenHref();
  const openable = allItems.filter((item) => canOpen(item.href));
  // Role view (site bed manager, D-80): its sections are its site, Wards and Weekly
  // (`BED_MANAGER_STATISTICS`). The first tab is the desk's own site, not the network, and Wards
  // carries no count: the network's ward total is not its list.
  const items: Array<{ id: StatisticsNavSection; label: string; href: string; count?: number }> =
    access.role === "bed_manager"
      ? openable.map((item) => ({ ...item, count: undefined, label: item.id === "hub" ? "Site" : item.label }))
      : openable;

  // A desk with one section or none has nowhere to move to, so no track or row of one is drawn.
  if (ownPlaceOnly || items.length < 2) return withSamples && variant !== "chips" ? <StatisticsSamplesSwitch /> : null;

  if (variant === "folder") return <StatisticsFolderTabs items={items} activeSection={activeSection} testId={testId} />;

  if (variant === "chips") {
    // Phone review F-12 (15 Oct 2026): every statistics screen shows the same eight chips, in the
    // desktop track's order, scrolling sideways, so no section is reachable only from another. On
    // one unit's page its kind's chip leads with a back chevron, as it opens that kind's index.
    const unitKinds: StatisticsNavSection[] = ["service", "ward", "ed", "community"];
    const onUnitPage = Boolean(activeSlug) && unitKinds.includes(activeSection);
    return (
      <nav className={styles.chipNav} aria-label="BedChart statistics sections" data-testid="ward-statistics-nav">
        {items.map((item) => {
          const current = item.id === activeSection;
          return (
            <Link
              key={item.id}
              href={item.href}
              className={styles.chip}
              aria-current={current ? "page" : undefined}
              ref={current ? scrollActiveIntoView : undefined}
              data-testid={current && onUnitPage ? "ward-statistics-nav-back" : undefined}
            >
              {current && onUnitPage ? <ChevronLeft size={14} aria-hidden="true" /> : null}
              {item.label}
              {item.count !== undefined ? <span className={styles.chipCount}>{item.count}</span> : null}
            </Link>
          );
        })}
      </nav>
    );
  }

  const currentLabel = items.find((item) => item.id === activeSection)?.label ?? "Statistics";
  return (
    // The landmark wraps both forms of the section list, so it is there at every width: the track
    // on a desktop and the section menu on a phone.
    <nav className={styles.navBar} aria-label="BedChart statistics sections" data-testid="ward-statistics-nav">
      {/* The phone's section picker: the kit menu, not the browser's own select (owner polish, 3 Nov 2026). */}
      <EarlyMenu
        label="Statistics section"
        className={styles.mobileSelect}
        items={items.map((item) => ({
          id: item.id,
          label: item.label,
          checked: item.id === activeSection,
          checkable: "radio" as const,
          onSelect: () => {
            if (item.id === activeSection) return;
            if (router) router.push(item.href);
            else window.location.assign(item.href);
          },
        }))}
        trigger={(props) => (
          <button
            {...props}
            type="button"
            className={styles.mobileTrigger}
            aria-label={`Statistics section, ${currentLabel}`}
          >
            <span className={styles.mobileTriggerLabel}>{currentLabel}</span>
            <ChevronDown size={16} strokeWidth={1.75} aria-hidden="true" />
          </button>
        )}
      />
      <HeroTrack className={styles.track} label="Statistics sections" value={activeSection} items={items} />
      {withSamples ? <StatisticsSamplesSwitch /> : null}
    </nav>
  );
}

type NavItem = { id: StatisticsNavSection; label: string; href: string; count?: number };

/**
 * The statistics sections as page-top folder tabs (Josh, 9 Nov 2026). Each tab is a link, so a
 * section opens at its own address; the chosen one carries aria-current. A phone shows Network,
 * Services and Wards (and the current section) and puts the rest under More.
 */
function StatisticsFolderTabs({
  items,
  activeSection,
  testId = "ward-statistics-nav",
}: {
  items: NavItem[];
  activeSection: StatisticsNavSection;
  testId?: string;
}) {
  const isPhone = useIsPhone();
  const router = useOptionalRouter();
  // Final look (26 Nov 2026): a phone shows the same three tabs as a desktop, on a unit's page too
  // (Network is current there, as on a desktop); the unit lists open from More.
  // G-01 mock-up (5 Dec 2026): two tabs, Statistics and Weekly. Compare and the four unit lists are
  // the scope picker beside Share; nothing is left for a phone's More menu.
  const shown = items.filter((item) => !UNIT_SECTIONS.includes(item.id) && item.id !== "compare");
  const rest: NavItem[] = [];
  void isPhone;
  // A unit's own page and the old index addresses belong to Network now (its Browse card).
  const value = shown.some((item) => item.id === activeSection) ? activeSection : "hub";
  return (
    <>
      <FolderTabs label="BedChart statistics sections" value={value} testId={testId}>
        <Segmented<StatisticsNavSection>
          className={folderTabClasses.switch}
          label="Statistics sections"
          size="md"
          value={value}
          items={shown.map((item) => ({ id: item.id, label: item.label, count: item.count, href: item.href }))}
        />
      </FolderTabs>
      {/* Review fix (5 Dec 2026): the scope picker and Share sit on their own row under the tabs, so the
          tab row stays one even strip at every width. */}
      <div className={styles.scopeRow} data-testid="ward-statistics-scope-row">
        <Suspense fallback={null}>
          <StatisticsScopePicker />
        </Suspense>
        <StatisticsShareMenu />
        {rest.length === 0 ? null : (
          <EarlyMenu
            label="More"
            align="end"
            items={rest.map((item) => ({
              id: item.id,
              label: item.count === undefined ? item.label : `${item.label} ${item.count}`,
              onSelect: () => {
                if (router) router.push(item.href);
                else window.location.assign(item.href);
              },
            }))}
            trigger={(props) => (
              <button
                type="button"
                {...props}
                className={cx(buttonClass({ variant: "ghost", size: "sm" }), folderTabClasses.more)}
                data-testid="ward-statistics-nav-more"
              >
                <Ellipsis size={16} strokeWidth={1.75} aria-hidden="true" />
                <span className="sr-only">More</span>
              </button>
            )}
          />
        )}
      </div>
    </>
  );
}
