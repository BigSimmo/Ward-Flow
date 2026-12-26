"use client";

import { byRecordOrder } from "@/components/ward-management/ward-record-order";
import { useState, type ReactNode } from "react";
import { ChevronDown, Printer, Search } from "lucide-react";

import {
  Button,
  folderTabClasses,
  Hero,
  HeroBand,
  HeroFigures,
  HeroQuickChips,
  HeroTop,
  heroChipClassName,
  Menu,
  SrOnly,
  StatusGlyph,
  type HeroChipItem,
} from "@/components/wf";
import { formatWardOccupancy } from "@/components/ward-management/ward-occupancy";
import { isBedAlert, occupancyTone } from "@/components/ward-management/shell/ward-service-bed-alerts";
import {
  OCCUPANCY_ALERT_PERCENT,
  OCCUPANCY_CRITICAL_PERCENT,
} from "@/components/ward-management/ward-operational-defaults";
import { PageLiveChip } from "@/components/ward-management/ward-page-live";
import { CountBreakdown } from "@/components/ward-management/count-breakdown";
import {
  movementBreakdownRows,
  wardConfirmedBreakdownRows,
  wardReadyBreakdownRows,
} from "@/components/ward-management/count-breakdown-rows";
import { needsABed } from "@/components/ward-management/figures/bed-demand";
import { useWardFlowSelect } from "@/components/ward-management/ward-flow-provider";
import { usePatientOf } from "@/components/ward-management/ward-patient-name";
import { useCanOpenHref } from "@/components/ward-management/shell/ward-access";
import { PAGE_OWNERS } from "@/components/ward-management/ward-page-owners";
import { BED_MEETING_AGENDA_HREF } from "@/components/ward-management/bed-meeting/bed-meeting-actions";
import { useOptionalRouter } from "@/components/ward-management/ward/ward-screen-helpers";
import { requestToolsTool } from "@/components/ward-management/shell/ward-tools-open";

import type { BedKindGap } from "./capacity-derivations";
import { lastConfirmedText } from "./shift-confirmations";
import { bedCountWindowWords, freshBedCounts } from "@/components/ward-management/ward-bed-count-words";
import { bedsFitWords } from "./capacity-gap-words";
import { shortNeed } from "./capacity-mismatch-band";
import { shortagePreset } from "./capacity-gap-words";
import { MismatchPopup } from "./capacity-mismatch-popup";
import type { CapacityModel } from "./capacity-model";
import { waitingHref } from "../delays/waiting-href";
import type { SiteEdWaiting } from "./capacity-site-ed";
import { unitHealthService } from "@/components/ward-management/ward-service-scope";
import { formatInstantWithDay, type Instant } from "@/components/ward-management/ward-clock";
import type { Unit } from "@/components/ward-management/ward-model";
import styles from "./capacity-page.module.css";
import pageTop from "@/components/ward-management/page-top-title.module.css";

const ICON = { size: 16, strokeWidth: 1.75, "aria-hidden": true } as const;

/** "6 short", "2 spare", "enough": the band's short words (the Mismatch pop-up keeps the long ones). */
function gapShort(gap: number): string {
  if (gap === 0) return "enough";
  return gap < 0 ? `${-gap} short` : `${gap} spare`;
}

/**
 * Wave 4 (D-191, ruling 8): four figures with their windows (Ready, Need a bed, Short, In use, each
 * "· now"), the counts pill that says since when, one on-hero action (Bed meeting sheet, a split
 * chip with the TV view and agenda under its caret) and the gap by bed type. The forecast and
 * held-up chips went (both are rail cards now). D-436 item 6 (13 Dec 2026): Find a bed is back as
 * the hero's one filled button, before the outline bed meeting chips.
 *
 * Capacity's top (page tops, Josh 9 Nov 2026): three figures, the counts-confirmed pill with the
 * coordinator's Ask, the page's jobs as chips, and one slim band of the gap by bed type now (each
 * cell opens who is waiting and where, the pop-up the Mismatch card used to open). The figures are
 * the whole modelled network (or the site, for a site bed manager), whatever service is chosen;
 * the bed map below is the part a service narrows, so the eyebrow then says so.
 */
export function CapacityHero({
  model,
  isPhone,
  service,
  executive,
  edWaiting,
  networkWide,
  hideEmptyTypes,
  onSheet,
  onWard,
  onAskWard,
  askedToConfirm,
  onBedMap,
}: {
  model: CapacityModel;
  isPhone: boolean;
  service: string | null;
  /** The executive desk opens neither the bed meeting nor the bed finder. */
  executive: boolean;
  /** Site bed manager only: the site's own ED as counts (Josh, 30 Oct 2026). */
  edWaiting: SiteEdWaiting | null;
  /** A service is chosen, but who is waiting is counted across the network, so the band says so. */
  networkWide: boolean;
  /** A site bed manager's site holds only some bed types; an empty type is left out. */
  hideEmptyTypes: boolean;
  /** The bed meeting TV link, or undefined when the TV view is off. */
  tvHref: string | undefined;
  onSheet: () => void;
  onWard: (unitId: string) => void;
  /** The coordinator's Ask on the counts pill; absent for a desk that may not ask a ward. */
  onAskWard?: (unitId: string) => void;
  /** When a ward was last asked to confirm, while that ask still stands (`askedToConfirmAt`). */
  askedToConfirm?: (unit: Unit) => Instant | undefined;
  /** Shows the bed map, which lists the wards the In use figure counts. */
  onBedMap?: () => void;
}) {
  const canOpen = useCanOpenHref();
  const router = useOptionalRouter();
  const go = (href: string) => (router ? router.push(href) : window.location.assign(href));
  const [openKind, setOpenKind] = useState<BedKindGap["id"] | null>(null);
  const { totals, gapTotals, gapRows, tomorrowByKind, occupancy, live, now, site } = model;
  const { movements } = useWardFlowSelect("movements");
  const patientOf = usePatientOf();
  const place = site ? site.name : "Modelled network";
  // The wards the page counts, against the signed bed count time: the same rule as "Count old" on the map.
  const countedUnits = model.networkRows.map((row) => row.unit);
  const counts = freshBedCounts(countedUnits, now);
  const oldestLate = counts.outOfDate[0];
  const countsWindow = bedCountWindowWords();
  // REG-117: a ward asked in the last four hours is not asked again; the pill says when it was.
  const askedAt = oldestLate && askedToConfirm?.(oldestLate);
  const byId = new Map(tomorrowByKind.kinds.map((kind) => [kind.id, kind]));
  // Role view (site bed manager): a type with nobody waiting, no bed that fits and nothing
  // forecast is left out, not drawn as 0 (the rule the Mismatch card had).
  const typeRows = hideEmptyTypes
    ? gapRows.filter((row) => {
        const next = byId.get(row.id);
        const forecastNothing = next === undefined || (next.low === 0 && next.likely === 0 && next.high === 0);
        return row.waiting > 0 || row.bedsThatFit > 0 || !forecastNothing;
      })
    : gapRows;
  const openRow = gapRows.find((row) => row.id === openKind) ?? null;
  // D-191 item 4: the 85% figure keeps its amber dot, the rail's own rule (`isBedAlert`, the whole percent shown).
  // D-672: Ready and In use count every ward, so on a service desk, or with a service chosen, they say
  // "network-wide", and that service's own ready beds stand beside Ready.
  const ownService = site ? null : (service ?? model.deskService);
  const ownReady =
    ownService === null
      ? 0
      : model.networkRows.reduce((sum, row) => sum + (unitHealthService(row.unit) === ownService ? row.ready : 0), 0);
  const occupancyAlert = occupancy.percent !== null && isBedAlert(occupancy.percent);
  const occupancyLabel = (
    <span className={styles.figLabel}>
      {occupancyAlert ? <StatusGlyph tone="warning" size={8} /> : null}
      In use{ownService === null ? null : " · network-wide"}
      {occupancy.percent === null ? null : <OccupancyBands percent={occupancy.percent} />}
      {/* Occupancy counts pulled beds as in use (audit P100, D-81). Last, so the link's name keeps its
          visible words in one run (axe label-content-name-mismatch). */}
      {model.pulled > 0 ? <SrOnly>, including pulled beds</SrOnly> : null}
    </span>
  );

  // Wave 4 (D-191, ruling 8): one on-hero action. The sheet opens in one tap; the TV view and the
  // agenda sit under its caret (MU3, Josh 5 Nov 2026, kept).
  const meetingMore = [
    // Open on TV left this menu (audit two, #80): the door stays in the meeting sheet.
    // Only when this desk may open the agenda (access audit, 31 Oct 2026).
    ...(canOpen(BED_MEETING_AGENDA_HREF)
      ? [{ id: "agenda", label: "Open the meeting agenda", onSelect: () => go(BED_MEETING_AGENDA_HREF) }]
      : []),
  ];
  const chips: HeroChipItem[] = [
    ...(executive
      ? []
      : [
          // D-436 item 6: the hero's one filled button is Find a bed (it came back from the bed map's
          // head); the bed meeting sheet and agenda stay as outline chips beside it.
          {
            id: "find-bed",
            label: "Find a bed",
            node: (
              <Button
                variant="light"
                size="sm"
                icon={Search}
                className={styles.heroFindBed}
                onClick={(event) => requestToolsTool("bed-finder", event.currentTarget, shortagePreset(gapRows))}
                data-testid="capacity-hero-find-bed"
              >
                Find a bed
              </Button>
            ),
          },
          {
            id: "meeting",
            label: "Bed meeting sheet",
            // Visual review (13 Dec 2026): with Find a bed back, a separate Agenda chip fell to an orphan
            // second row at 1280, so the agenda sits under the sheet's caret again (MU3, Josh 5 Nov 2026).
            node:
              meetingMore.length === 0 ? (
                <button
                  type="button"
                  className={heroChipClassName}
                  onClick={onSheet}
                  aria-haspopup="dialog"
                  data-testid="capacity-bed-meeting"
                >
                  <Printer {...ICON} />
                  <span>Bed meeting sheet</span>
                </button>
              ) : (
                <span className={styles.splitChip}>
                  <button
                    type="button"
                    className={`${heroChipClassName} ${styles.splitMain}`}
                    onClick={onSheet}
                    aria-haspopup="dialog"
                    data-testid="capacity-bed-meeting"
                  >
                    <Printer {...ICON} />
                    <span>Bed meeting sheet</span>
                  </button>
                  {meetingMore.length > 0 ? (
                    <Menu
                      label="More bed meeting views"
                      items={meetingMore}
                      align="end"
                      trigger={(props) => (
                        <button
                          type="button"
                          {...props}
                          className={`${heroChipClassName} ${styles.splitCaret}`}
                          aria-label={`More bed meeting views: ${meetingMore.map((item) => item.label).join(", ")}`}
                          data-testid="capacity-bed-meeting-more"
                        >
                          <ChevronDown size={14} strokeWidth={1.75} aria-hidden="true" />
                        </button>
                      )}
                    />
                  ) : null}
                </span>
              ),
          },
        ]),
    // Site bed manager: the site's ED, counts only, with the All EDs page's words (WF-FIG-016).
    ...(edWaiting && canOpen(PAGE_OWNERS.waiting.route)
      ? [
          {
            id: "ed-waiting",
            label: `Waiting in ${edWaiting.short}`,
            count: edWaiting.waiting,
            countTone: edWaiting.pastTarget > 0 ? ("warning" as const) : ("quiet" as const),
            href: waitingHref(undefined, edWaiting.edId),
            testId: "capacity-hero-ed-waiting-link",
          },
        ]
      : []),
    // C-02 (5 Dec 2026, D-375): the All wards chip is gone. This page is the ward list now: the bed
    // map below has Cards and Table views, and /bedchart/wards opens here.
  ];

  const jobs = chips.length > 0 ? <HeroQuickChips label="Capacity jobs" items={chips} /> : undefined;
  const pill = (
    <CountsRegion>
      {/* The kit pill is a paragraph, which cannot hold the pop-up list, so its look sits on a div here. */}
      <div className={styles.countsPill} data-testid="capacity-hero-confirmed">
        {oldestLate ? <span className={styles.countsPillDot} aria-hidden="true" /> : null}
        <CountBreakdown
          value={counts.total}
          noun="bed counts"
          countedAt={now}
          rows={() => {
            // The wards to chase lead the list; the rest keep the page's own order.
            const current = countedUnits.filter((unit) => !counts.outOfDate.includes(unit));
            return wardConfirmedBreakdownRows([...counts.outOfDate, ...current], now, canOpen);
          }}
          sentence={`${counts.confirmed} of ${counts.total} bed counts confirmed ${countsWindow}.`}
          panelTitle="When each ward confirmed its beds"
          align="end"
          className={styles.pillOpen}
          testId="capacity-hero-confirmed-list"
        >
          <span>
            <b className={styles.pillCount}>
              {counts.confirmed} of {counts.total}
            </b>{" "}
            bed counts confirmed <span className={styles.heroWin}>{countsWindow}</span>
            {oldestLate ? ` · ${oldestLate.name} ${lastConfirmedText(oldestLate, now)}` : null}
            {askedAt === undefined ? null : `, asked ${formatInstantWithDay(askedAt, now)}`}
          </span>
          <ChevronDown size={14} strokeWidth={1.75} aria-hidden="true" />
        </CountBreakdown>
        {oldestLate && !(onAskWard && askedAt !== undefined) ? (
          // Mock-up U59 (30 Nov 2026): Ask says whom it asks. The visible words sit inside the spoken
          // name, so voice control finds the button by what it shows. A phone shows the short "Ask".
          <button
            type="button"
            className={styles.countsPillAction}
            aria-label={onAskWard ? `Ask ${oldestLate.name} to confirm its beds` : undefined}
            onClick={() => (onAskWard ?? onWard)(oldestLate.id)}
            data-testid={onAskWard ? "capacity-hero-ask" : "capacity-hero-open-count"}
          >
            {onAskWard ? (isPhone ? "Ask" : `Ask ${oldestLate.name} to confirm`) : "Open"}
          </button>
        ) : null}
      </div>
    </CountsRegion>
  );
  // Count labels "Label · window" (shared spec 2): the kit's window word in the hero's quiet ink, under
  // the label on a phone.
  return (
    <Hero
      level={1}
      className={`${pageTop.hero} ${folderTabClasses.hero} ${styles.capHero}`}
      // A chosen service says the figures are not only that service's; a site desk's place is in the
      // header's place chip, so no eyebrow then.
      eyebrow={service !== null ? `${place}, not only ${service}` : undefined}
      phoneEyebrow={service !== null ? "show" : undefined}
      // Design lane A (14 Nov 2026): one short page title, the sidebar's name for the page.
      // UX review (D-270, pattern A): the bar names the page; the hero says what it shows.
      title={
        <>
          Beds <span className={pageTop.soft}>right now</span>
        </>
      }
      aside={<PageLiveChip paused={live.paused} onTogglePause={live.togglePause} />}
    >
      <HeroTop
        figures={
          <HeroFigures
            label={site ? `${site.name} beds` : "Network beds"}
            items={[
              {
                id: "ready",
                value: totals.ready,
                unit: `/ ${totals.beds}`,
                // D-179 item 8: Ready leaves out beds still being made ready, which are said beside it,
                // as the Ward hero says it (`networkTotals` sums each row's `pendingPreparation`).
                label: (
                  <span className={styles.figLabel}>
                    {/* Review (390): the comma rides with Ready, and a phone sets the rest on its own line. */}
                    {/* Audit four item 28: a phone reads "Ready" and sets the beds being made ready as the
                        figure's quiet second line, so the label never wraps to three lines. */}
                    Ready{totals.pendingPreparation && !isPhone ? "," : null}
                    {totals.pendingPreparation ? (
                      <span
                        className={styles.readySub}
                        data-testid="capacity-hero-being-made-ready"
                      >{` ${totals.pendingPreparation} being made ready`}</span>
                    ) : null}
                    {ownService === null ? null : (
                      <span
                        className={styles.readyOwn}
                        data-testid="capacity-hero-ready-own"
                      >{` network-wide, ${ownReady} in ${ownService}`}</span>
                    )}
                  </span>
                ),
                testId: "capacity-hero-ready",
                // Item 5: the wards the figure sums (`networkTotals` over these rows), each with its ready beds.
                renderPress: (press) => (
                  <CountBreakdown
                    value={totals.ready}
                    noun={totals.ready === 1 ? "bed ready" : "beds ready"}
                    kind="beds"
                    scope={executive ? "aggregate" : "own"}
                    countedAt={now}
                    rows={() => wardReadyBreakdownRows(model.networkRows, canOpen)}
                    className={press.className}
                    id={press.id}
                    labelledBy={press.labelledBy}
                    testId="capacity-hero-ready-breakdown"
                  >
                    {press.children}
                  </CountBreakdown>
                ),
              },
              {
                id: "need",
                value: gapTotals.waiting,
                // Review (390): a phone's equal columns take each label's full width, so the phone
                // shows "Need a bed" and says the rest to a screen reader only.
                label: (
                  <span className={styles.figLabel}>
                    Need a bed
                    {model.deskService === null ? null : ` in ${model.deskService}`}
                    {isPhone ? <SrOnly>, no bed agreed yet</SrOnly> : ", no bed agreed yet"}
                  </span>
                ),
                testId: "capacity-hero-need",
                // The executive reads counts only, so its figure opens no list of people.
                renderPress: executive
                  ? undefined
                  : (press) => (
                      <CountBreakdown
                        value={gapTotals.waiting}
                        noun={gapTotals.waiting === 1 ? "person needs a bed" : "people need a bed"}
                        countedAt={now}
                        rows={() =>
                          movementBreakdownRows(
                            movements.filter(needsABed).sort((a, b) => a.openedAt - b.openedAt || byRecordOrder(a, b)),
                            (movement) => ({ name: patientOf(movement).formalName }),
                            now,
                            canOpen,
                          )
                        }
                        panelTitle="Who needs a bed"
                        className={press.className}
                        id={press.id}
                        labelledBy={press.labelledBy}
                        testId="capacity-hero-need-breakdown"
                      >
                        {press.children}
                      </CountBreakdown>
                    ),
              },
              // Item 75 option A (Josh, 19 Dec 2026): Home's Beds that fit card owns the network shortage,
              // so the hero has no Beds short figure; the By bed type band keeps each type's gap and pop-up.
              {
                id: "occupancy",
                value: formatWardOccupancy(occupancy, "Not known"),
                label: occupancyLabel,
                // REG-78: /bedchart/wards comes straight back here, so the figure goes to the bed map below.
                onClick: onBedMap,
                testId: "capacity-hero-occupancy",
              },
            ]}
          />
        }
        // A phone stacks figures, pill, then chips. Wider screens set the pill beside the figures and the
        // chips on their own row under them.
        pill={isPhone ? pill : undefined}
        act={isPhone ? undefined : pill}
        chips={jobs}
        // The site bed manager's home never shows the shell Quick bar as a second chip row.
        quickBar={false}
        band={
          typeRows.length > 0 ? (
            <HeroBand
              title="By bed type"
              aside={networkWide ? "Network-wide" : (model.deskService ?? undefined)}
              testId="capacity-mismatch"
              cells={typeRows.map((row) => {
                const title = shortNeed(row.need);
                const likely = byId.get(row.id)?.likely;
                const short = row.gap < 0;
                // Wave 4: "13 waiting · 7 fit"; tomorrow is the Forecast card's, not repeated here.
                const fit = bedsFitWords(row.bedsThatFit);
                const tomorrow = likely === undefined ? "" : `, tomorrow ${gapShort(likely)}`;
                return {
                  id: row.id,
                  label: title,
                  value: (
                    <>
                      {row.gap === 0 ? null : Math.abs(row.gap)}{" "}
                      <span className={styles.bandWord}>{row.gap === 0 ? "enough" : short ? "short" : "spare"}</span>
                    </>
                  ),
                  tone: short ? "warning" : row.gap === 0 ? undefined : "ok",
                  note: `${row.waiting} waiting · ${fit}`,
                  // The spoken name starts with the cell's visible words in order (WCAG 2.5.3, label in
                  // name), then adds the beds that fit and what pressing it opens.
                  ariaLabel: `${title}: ${gapShort(row.gap)}, ${row.waiting} waiting, ${fit}${tomorrow}. Who is waiting and where`,
                  onClick: () => setOpenKind(row.id),
                  testId: `capacity-mismatch-${row.id}`,
                };
              })}
            />
          ) : undefined
        }
      />
      <MismatchPopup
        row={openRow}
        title={shortNeed(openRow?.need ?? "")}
        tomorrow={openKind ? byId.get(openKind) : undefined}
        now={now}
        onClose={() => setOpenKind(null)}
        units={model.gapUnits}
        onWard={(unitId) => {
          setOpenKind(null);
          onWard(unitId);
        }}
      />
    </Hero>
  );
}

/**
 * The counts pill and its Ask are the "Bed counts confirmed" region on every screen size, as the
 * hero's shift figure was. The Overview's This shift card that once held it on a phone is gone
 * (wave 4), so the name stays unique and a phone keeps the region.
 */
function CountsRegion({ children }: { children: ReactNode }) {
  return (
    <section aria-label="Bed counts confirmed" className={styles.pillWrap}>
      {children}
    </section>
  );
}

/**
 * R-STRUCT-42 (Josh, 14 Nov 2026, "draw them on Capacity"): the signed occupancy colour bands
 * (`occupancyAmber` 90%, `occupancyCritical` 98%, D-22) drawn under In use, so the two settings show
 * somewhere. Each band tests the whole percent shown (`occupancyTone`, D-122), as the figure reads.
 */
function OccupancyBands({ percent }: { percent: number }) {
  const { code } = occupancyTone(percent);
  const shown = Math.min(100, Math.max(0, Math.round(percent)));
  const words =
    code === "red"
      ? `In the ${OCCUPANCY_CRITICAL_PERCENT}% band`
      : code === "yellow"
        ? `In the ${OCCUPANCY_ALERT_PERCENT}% band`
        : `Under the ${OCCUPANCY_ALERT_PERCENT}% band`;
  return (
    <span className={styles.occBands} data-testid="capacity-occupancy-bands" data-band={code}>
      <span className={styles.occBandsTrack} aria-hidden="true">
        <span
          className={styles.occBandAmber}
          style={{
            left: `${OCCUPANCY_ALERT_PERCENT}%`,
            width: `${OCCUPANCY_CRITICAL_PERCENT - OCCUPANCY_ALERT_PERCENT}%`,
          }}
        />
        <span
          className={styles.occBandRed}
          style={{ left: `${OCCUPANCY_CRITICAL_PERCENT}%`, width: `${100 - OCCUPANCY_CRITICAL_PERCENT}%` }}
        />
        <span className={styles.occBandMark} style={{ left: `${shown}%` }} />
      </span>
      {code === "green" ? (
        <>
          {/* Under the band there is nothing to warn of: the sentence stays for a screen reader and the
              line keeps its height, so the four figures stay level. The leading space keeps "In use"
              a word of its own in the link's name (axe label-content-name-mismatch). */}
          <SrOnly>{` ${words}`}</SrOnly>
          <span className={`${styles.occBandsWords} ${styles.occBandsQuiet}`} aria-hidden="true">
            {"\u00a0"}
          </span>
        </>
      ) : (
        <span className={styles.occBandsWords}>{words}</span>
      )}
    </span>
  );
}
