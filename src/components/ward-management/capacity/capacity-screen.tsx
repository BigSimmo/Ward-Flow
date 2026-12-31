"use client";

import { useAddressPick } from "@/components/ward-management/ward-url-state";
import { useWardFormSave } from "../use-ward-form-save";
import { wardScrollBehavior } from "../ward-scroll";

import dynamic from "next/dynamic";
import { withLoadRetry } from "@/components/ward-management/load-retry";
import { startTransition, useEffect, useMemo, useState } from "react";

import {
  Drawer,
  FolderTabs,
  folderTabClasses,
  PanelDrawer,
  Segmented,
  StatusPill,
  useIsPhone,
  useOptionalToast,
} from "@/components/wf";
import { useDueSoonThresholds, useWardFlowSelect } from "@/components/ward-management/ward-flow-provider";
import { usePatientOf } from "@/components/ward-management/ward-patient-name";
import { sheetPatientLabel } from "@/components/ward-management/ward-patient-resolver";
import { deskServiceOf, gapUnits } from "@/components/ward-management/ward-own-units";
import { useEffectiveWardAccess } from "@/components/ward-management/shell/ward-access-store";
import { useServiceScope } from "@/components/ward-management/shell/ward-service-store";
import { WardServiceScopeBar } from "@/components/ward-management/shell/ward-service-scope-bar";
import { WardPrototypeFooter } from "@/components/ward-management/shell/ward-prototype-footer";
import { unitHealthService } from "@/components/ward-management/ward-service-scope";
import { useWardFeatureFlag } from "@/components/ward-management/shell/ward-feature-flag-store";
import { tvServiceParam, tvSiteScope } from "@/components/ward-management/bed-meeting/tv-derivations";
import { bedMeetingTvHref } from "@/components/ward-management/ward-nav";
import { siteLabel } from "@/components/ward-management/ward-absence-labels";
import { siteByCode } from "@/components/ward-management/ward-sites";
import type { BedRelease, Unit } from "@/components/ward-management/ward-model";
import { askedToConfirmAt } from "@/components/ward-management/ward-asked-to-confirm";
import { formatInstantWithDay } from "@/components/ward-management/ward-clock";

import { bedMeetingSheet } from "./bed-meeting-derivations";
import { BedMapCards, type Highlight } from "./capacity-bed-map-cards";
import { ForecastCard } from "./capacity-forecast-card";
import { HeldUpCard } from "./capacity-held-up-rail";
import { CapacityHero } from "./capacity-hero";
import { useCapacityModel, type CapacityModel } from "./capacity-model";
import { OtherSitesCounts } from "./capacity-other-sites";
import { CapacityNeedsMe } from "./capacity-needs-me";
import { PhoneOverview } from "./capacity-phone-overview";
import { PlannedCounts } from "./capacity-planned-counts";
import { useSiteEdWaiting } from "./capacity-site-ed";
import { heldUpReleases } from "./capacity-held-up";
import { shiftConfirmations, unchangedConfirmations } from "./shift-confirmations";
import { useCapacityWardTabs } from "./capacity-ward-tabs";
import styles from "./capacity-page.module.css";

// Phone size limit (9 Nov 2026): the ward drawer's body and the two pop-ups load when first opened,
// not with the page. Each is drawn only while open, as the bed meeting sheet already was.
const ScenarioDialog = dynamic(
  withLoadRetry(() => import("./capacity-open-parts").then((m) => m.ScenarioDialog)),
  {
    ssr: false,
  },
);
const BedMeetingSheetDialog = dynamic(
  withLoadRetry(() => import("./capacity-open-parts").then((m) => m.BedMeetingSheetDialog)),
  {
    ssr: false,
  },
);
const CapacityWardFoot = dynamic(
  withLoadRetry(() => import("./capacity-open-parts").then((m) => m.CapacityWardFoot)),
  {
    ssr: false,
  },
);
const CapacityWardSidebar = dynamic(
  withLoadRetry(() => import("./capacity-open-parts").then((m) => m.CapacityWardSidebar)),
  {
    ssr: false,
  },
);
// Wave 4 put the forecast chart behind the Forecast card's Open, so it loads on first open too
// (phone size limit, 13 Nov 2026).
const BedForecast = dynamic(
  withLoadRetry(() => import("./capacity-open-parts").then((m) => m.BedForecast)),
  {
    ssr: false,
  },
);
// Wave 4 moved Planned moves to its own tab, which always starts closed, so its list and drawers
// load when the tab is first chosen (phone size limit, 13 Nov 2026).
const ComingIn = dynamic(
  withLoadRetry(() => import("./capacity-coming-in").then((m) => m.ComingIn)),
  {
    ssr: false,
  },
);

type Popup = { kind: "scenario" } | { kind: "sheet" } | { kind: "ward"; unitId: string } | { kind: "forecast" } | null;
type PageTab = "overview" | "wards" | "planned";

/**
 * Capacity (redesign approved by Josh, 31 Oct 2026; wave 4, D-191). The page answers "where are the
 * beds, where are the gaps, and what's blocking discharges", never "where could this person go":
 * the gap by bed type in the hero, then the bed map with Held up and the Forecast in a rail. On a
 * phone the Overview is three cards: Held up, Wards needing a look and the Forecast. Every figure comes from the derivations in
 * `capacity-model.ts`; nothing here ranks a ward for a patient.
 *
 * One component serves every desk that opens Capacity:
 * - the bed coordinator sees the modelled network;
 * - a site bed manager (D-80) sees its own site's wards in detail and every other site as bed
 *   counts only, with its own ED as counts (`model.site`);
 * - the executive (Josh, 27 Oct 2026) sees counts only: no bed meeting, no TV view, no asking a
 *   ward, no list of people and no link to a page the desk cannot open.
 *
 * A chosen service narrows every ward-based panel: the bed map, nearest ready beds, This shift and
 * the phone's wards to check. The hero, mismatch, forecast and planned moves count people waiting or
 * booked across the network, so they stay whole-network and say "Network-wide" (scope audit, Josh,
 * 3 Nov 2026).
 */
export function CapacityScreen({ openOnLoad }: { openOnLoad?: string } = {}) {
  const model = useCapacityModel();
  const isPhone = useIsPhone();
  const access = useEffectiveWardAccess();
  const executive = access.role === "executive";
  const siteDesk = model.site !== undefined;
  const service = useServiceScope();
  const tvOn = useWardFeatureFlag("bed-meeting-tv");
  const [openPopup, setOpenPopup] = useState<{ popup: Popup; generation: number | null }>(() => ({
    popup: initialPopup(openOnLoad, model),
    generation: null,
  }));
  const [tab, setTab] = useState<PageTab>("overview");
  // The folder tabs show the choice at once (an urgent update); the page below follows in a
  // transition, as before. One state for both let the folder's outline see the new tab before its
  // move began, so the outline jumped instead of making its 280ms move (interaction audit, 10 Nov 2026).
  const [chosenTab, setChosenTab] = useState<PageTab>("overview");
  const chooseTab = (next: PageTab) => {
    setChosenTab(next);
    startTransition(() => setTab(next));
  };
  // Simplification (26 Nov 2026): off the phone the Wards tab repeated Overview's bed map, so it is
  // gone there; All wards is the hero chip row's last, quiet link to Find. The phone keeps its Wards tab.
  const shownChosenTab: PageTab = chosenTab === "wards" && !isPhone ? "overview" : chosenTab;
  const shownTab: PageTab = tab === "wards" && !isPhone ? "overview" : tab;
  const [highlight, setHighlight] = useAddressPick<Highlight>("mark", ["any", "stale"]);
  // R2b (5 Dec 2026): a phone opens on the Wards tab (the bed map, with its ready beds), once.
  // A link that opens a pop-up on load keeps the Overview, and the person's own later choice stands.
  const [phoneStarted, setPhoneStarted] = useState(false);
  if (isPhone && !phoneStarted) {
    setPhoneStarted(true);
    if (openOnLoad === undefined) {
      setTab("wards");
      setChosenTab("wards");
    }
  }
  // Site bed manager: another site's ward has no drawer here (its ward page and Discharge board are
  // not this desk's to open), so choosing one shows its row in Other sites instead.
  const [focusUnitId, setFocusUnitId] = useState<string | undefined>(undefined);
  const {
    dispatch,
    units,
    movements,
    bedReleases,
    admissions,
    leaveBeds,
    referrals,
    configuration,
    worldGeneration,
    dayZero,
    refreshRequests,
    broadcastAlerts,
  } = useWardFlowSelect(
    "dispatch",
    "units",
    "movements",
    "bedReleases",
    "admissions",
    "leaveBeds",
    "referrals",
    "configuration",
    "worldGeneration",
    "dayZero",
    "refreshRequests",
    "broadcastAlerts",
  );
  // A demo reset closes whatever was open (the old side panel did the same), so no drawer shows a
  // ward from the world before; the drawer then hands focus back to its opener.
  const [firstGeneration] = useState(worldGeneration);
  const popup = (openPopup.generation ?? firstGeneration) === worldGeneration ? openPopup.popup : null;
  const setPopup = (next: Popup) => setOpenPopup({ popup: next, generation: worldGeneration });
  // The ward a demo reset closed. The bed map redraws for the new world, so the card that opened
  // the drawer may be a new element; focus goes to that ward's card by its id, once per reset, and
  // only when nothing else has taken focus.
  const resetWardId =
    openPopup.popup?.kind === "ward" && (openPopup.generation ?? firstGeneration) !== worldGeneration
      ? openPopup.popup.unitId
      : undefined;
  useEffect(() => {
    if (resetWardId === undefined) return;
    if (document.activeElement !== document.body && document.activeElement !== null) return;
    const card = [...document.querySelectorAll<HTMLElement>("#capacity-bed-map [data-unit-id]")].find(
      (candidate) => candidate.dataset.unitId === resetWardId,
    );
    card?.focus({ preventScroll: true });
  }, [resetWardId, worldGeneration]);
  const thresholds = useDueSoonThresholds();
  const patientOf = usePatientOf();
  const toast = useOptionalToast();
  const edWaiting = useSiteEdWaiting(model.site, model.now);
  const { now } = model;

  const mapModel = useMemo<CapacityModel>(
    () => scopeToService(model, service, bedReleases),
    [model, service, bedReleases],
  );
  // Held up · by tomorrow is ward-based, so it follows the chosen service (and a site's own wards).
  const railReleases = useMemo(() => {
    const ids = new Set(mapModel.networkRows.map((row) => row.unit.id));
    return bedReleases.filter((release) => ids.has(release.unitId));
  }, [mapModel, bedReleases]);
  // A figure that does not follow the chosen service says so, quietly.
  const networkWide = service !== null && !siteDesk;
  // R-FIGS-19 (Josh, 14 Nov 2026): a site desk's sheet counts its own site's wards, as its Capacity
  // and its TV do (`tvSiteScope`, the TV's own scope), and names the site in its title.
  const sheetSite = useMemo(() => (siteDesk ? tvSiteScope(access, units) : undefined), [siteDesk, access, units]);
  const sheet = useMemo(
    () =>
      popup?.kind === "sheet"
        ? bedMeetingSheet({
            units: sheetSite?.units ?? units,
            movements,
            bedReleases,
            admissions,
            leaveBeds,
            now,
            thresholds,
            service: sheetSite?.service ?? service,
            ...(sheetSite ? { scopeName: sheetSite.name } : {}),
            // REG-41 (D-672): a service desk's gap sets its own people against its own wards.
            ...(deskServiceOf(access) ? { gapUnits: gapUnits(access, units), gapScope: deskServiceOf(access) } : {}),
            // M103 (Josh, 10 Nov 2026): the printed sheet shows initials and UMRN only.
            nameOf: (movement) => sheetPatientLabel(patientOf(movement)),
            referrals,
            referralLimitMinutes: configuration.referralDecisionTargetMinutes,
            communityTeamHours: configuration.communityTeamHours,
            dayZero,
          })
        : null,
    [
      access,
      popup,
      sheetSite,
      units,
      movements,
      bedReleases,
      admissions,
      leaveBeds,
      now,
      thresholds,
      service,
      patientOf,
      referrals,
      configuration,
      dayZero,
    ],
  );
  const selectedRow =
    popup?.kind === "ward" ? model.networkRows.find((row) => row.unit.id === popup.unitId) : undefined;
  const wardTabs = useCapacityWardTabs(selectedRow?.unit.id);

  const refreshSave = useWardFormSave(`capacity-refresh:${worldGeneration}`);
  const askedToConfirm = (unit: Unit) => askedToConfirmAt(unit, refreshRequests, broadcastAlerts, now);
  // Asking a ward to confirm its beds (REQUEST_CAPACITY_REFRESH), as in the ward drawer: the
  // coordinator's step, and the site bed manager's for its own site (D-709), the only wards its model
  // holds. Every other desk, the executive included, changes nothing here.
  const askRole = access.role === "coordinator" || access.role === "bed_manager" ? access.role : undefined;
  const askWard =
    askRole === undefined
      ? undefined
      : (unitId: string) => {
          const unit = units.find((candidate) => candidate.id === unitId);
          const askedAt = unit && askedToConfirm(unit);
          if (askedAt !== undefined) {
            toast?.push({
              tone: "info",
              title: `${unit?.name ?? "The ward"} was already asked at ${formatInstantWithDay(askedAt, now)}.`,
            });
            return;
          }
          refreshSave.submit(
            () => dispatch({ type: "REQUEST_CAPACITY_REFRESH", role: askRole, now, unitId }),
            () => toast?.push({ tone: "success", title: `Asked ${unit?.name ?? "the ward"} to confirm its beds.` }),
          );
        };
  useEffect(() => {
    if (refreshSave.error) toast?.push({ tone: "warning", title: refreshSave.error });
  }, [refreshSave.error, toast]);
  const openWard = (unitId: string) => {
    if (siteDesk && !model.networkRows.some((row) => row.unit.id === unitId)) {
      setFocusUnitId(unitId);
      chooseTab("wards");
      window.setTimeout(
        () =>
          document
            .getElementById(`bm-other-${unitId}`)
            ?.scrollIntoView({ block: "center", behavior: wardScrollBehavior() }),
        50,
      );
      return;
    }
    setPopup({ kind: "ward", unitId });
  };
  // The In use figure's own list: the bed map on this page (a phone keeps it on its Wards tab).
  const showBedMap = () => {
    if (isPhone) chooseTab("wards");
    window.setTimeout(() => focusBedMap(), 50);
  };
  const bedMap = (
    <>
      {service !== null && !siteDesk ? (
        <WardServiceScopeBar
          service={service}
          shown={mapModel.networkRows.length}
          total={model.networkRows.length}
          noun="wards"
        />
      ) : null}
      <BedMapCards
        model={mapModel}
        onSelectWard={openWard}
        selectedUnitId={selectedRow?.unit.id}
        highlight={highlight}
        onHighlight={setHighlight}
        // Desktop: the highlights sit at the right of the page tabs (page tops, 9 Nov 2026).
        highlightsInCard
        onAskWard={askWard}
        askedToConfirm={askedToConfirm}
        // Every service starts open on a tablet or desktop; a phone folds all but the first two.
        foldLater={isPhone}
      />
      {siteDesk ? <OtherSitesCounts model={model} focusUnitId={focusUnitId} /> : null}
    </>
  );
  // The executive sees planned bookings as counts only: the list names each person.
  // Capacity issue 6 (Josh, 3 Nov 2026): every other desk gets Planned moves, on the phone too.
  const planned = executive ? (
    <PlannedCounts now={now} networkWide={networkWide} />
  ) : (
    <ComingIn
      key={worldGeneration}
      now={now}
      wardRows={[...model.networkRows, ...model.otherSiteRows]}
      networkWide={networkWide}
    />
  );

  return (
    <div className={styles.screen} data-testid="ward-capacity-screen" data-ward-design="redesign-2026-10">
      <main id="main-content" className={styles.main}>
        <CapacityHero
          model={model}
          isPhone={isPhone}
          service={service}
          executive={executive}
          edWaiting={edWaiting}
          networkWide={networkWide}
          hideEmptyTypes={siteDesk}
          tvHref={tvOn && !executive ? bedMeetingTvHref({ service: tvServiceParam(service) }) : undefined}
          onSheet={() => setPopup({ kind: "sheet" })}
          onWard={openWard}
          onAskWard={askWard}
          askedToConfirm={askedToConfirm}
          onBedMap={showBedMap}
        />
        {/* Page tops (Josh, 9 Nov 2026): Overview, Wards and Planned on every size. The Mismatch card
            is gone: its gap by bed type is the hero's band, and each band cell opens its pop-up. */}
        <FolderTabs label="Capacity view" value={shownChosenTab} testId="capacity-tabs" className={styles.pageTabs}>
          <Segmented
            label="Capacity view"
            size="md"
            className={folderTabClasses.switch}
            items={[
              { id: "overview" as const, label: "Overview" },
              ...(isPhone ? [{ id: "wards" as const, label: "Wards", count: mapModel.networkRows.length }] : []),
              { id: "planned" as const, label: "Planned", count: model.plannedBooked },
            ]}
            value={shownChosenTab}
            onChange={chooseTab}
          />
          {/* Audit three #17 (Josh, 28 Nov 2026): Has ready and Count old sit in the Bed map's head,
              where they light wards; they are not on the tab row. */}
        </FolderTabs>
        {/* C9 mock-up (5 Dec 2026): a site bed manager's Home opens on what needs it and who has waited longest.
            Below the tab row, not above it: the row rises into the hero's foot and would cover the cards. */}
        {siteDesk && !executive ? <CapacityNeedsMe now={now} edWaiting={edWaiting} /> : null}
        {shownTab === "wards" ? (
          bedMap
        ) : shownTab === "planned" ? (
          planned
        ) : isPhone ? (
          <PhoneOverview
            model={mapModel}
            networkWide={networkWide}
            executive={executive}
            heldUpReleases={railReleases}
            onAllWards={() => chooseTab("wards")}
            onForecast={() => setPopup({ kind: "forecast" })}
            onWard={openWard}
            onAskWard={askWard}
            askedToConfirm={askedToConfirm}
          />
        ) : (
          // Wave 4 (D-191, ruling 8): a shorter Overview. The bed map, with Held up · by tomorrow and
          // the Forecast card in a rail; the forecast chart and expected occupancy sit behind the
          // Forecast card's Open, and the Planned card lives on its own tab. Closed beds past review
          // and tonight's intake windows are said on each ward's note line.
          <div className={styles.overview}>
            <div className={styles.overviewMain}>{bedMap}</div>
            <div className={styles.rail} data-wf-rail="1201">
              {executive ? null : <HeldUpCard releases={railReleases} now={now} />}
              <ForecastCard
                model={model}
                networkWide={networkWide}
                onOpen={() => setPopup({ kind: "forecast" })}
                onWard={openWard}
                onAskWard={askWard}
              />
            </div>
          </div>
        )}
        <WardPrototypeFooter
          testId="ward-capacity-governance"
          note="Modelled network · CAHS wards not modelled · Not approved for clinical use"
        />
      </main>

      {popup?.kind === "scenario" ? (
        <ScenarioDialog
          open
          onClose={() => setPopup(null)}
          model={model.forecastModel}
          networkWide={networkWide}
          ownWards={model.deskService}
        />
      ) : null}
      {sheet ? <BedMeetingSheetDialog open onClose={() => setPopup(null)} sheet={sheet} now={now} /> : null}
      <PanelDrawer
        open={selectedRow !== undefined}
        onClose={() => setPopup(null)}
        title={selectedRow?.unit.name ?? "Ward capacity"}
        subtitle={selectedRow ? wardPlace(selectedRow.unit.siteCode) : undefined}
        tag={
          selectedRow ? (
            <StatusPill tone={selectedRow.ready > 0 ? "success" : "warning"}>{selectedRow.ready} ready</StatusPill>
          ) : undefined
        }
        tabs={wardTabs.tabs}
        tab={wardTabs.tab}
        onTabChange={wardTabs.onTabChange}
        tabsLabel="Ward panel view"
        testId="ward-capacity-ward-drawer"
        foot={selectedRow ? <CapacityWardFoot row={selectedRow} now={now} /> : undefined}
      >
        {selectedRow ? (
          <CapacityWardSidebar
            row={selectedRow}
            onBack={() => setPopup(null)}
            now={now}
            tab={wardTabs.tab}
            showPlace={false}
            footInDrawer
            // C3 (Josh, 4 Nov 2026): the ward's own row of the forecast's days, the "By ward" view's row.
            week={{
              days: model.days,
              row: model.week.rows.find((weekRow) => weekRow.unitId === selectedRow.unit.id),
            }}
          />
        ) : null}
      </PanelDrawer>
      <Drawer
        open={popup?.kind === "forecast"}
        onClose={() => setPopup(null)}
        // D-198: plain words, no "Bed forecast"; the Forecast card that opens it keeps its title.
        title="Beds ahead"
        description={["From ward dates", networkWide ? "Network-wide" : model.deskService].filter(Boolean).join(" · ")}
        mobileSize="viewport"
        testId="ward-capacity-forecast-sheet"
      >
        <BedForecast
          model={model}
          onTryScenario={() => setPopup({ kind: "scenario" })}
          stacked
          siteName={model.site?.name}
          onWard={openWard}
          onAskWard={askWard}
        />
      </Drawer>
    </div>
  );
}

/**
 * The ward-based part of the model, narrowed to the chosen health service (null is all services):
 * the bed map, nearest ready beds, wards to check and This shift. Waiting people and the forecast
 * are not narrowed; the panels showing them say "Network-wide".
 */
function scopeToService(
  model: CapacityModel,
  service: string | null,
  bedReleases: readonly BedRelease[],
): CapacityModel {
  if (service === null || model.site) return model;
  const networkRows = model.networkRows.filter((row) => unitHealthService(row.unit) === service);
  const units = networkRows.map((row) => row.unit);
  const ids = new Set(units.map((unit) => unit.id));
  return {
    ...model,
    networkRows,
    notLoaded: model.notLoaded.filter((unit) => unitHealthService(unit) === service),
    mapGroups: model.mapGroups.filter((group) => group.service === service),
    wardsToCheck: model.wardsToCheck.filter((row) => ids.has(row.unit.id)),
    confirmations: shiftConfirmations(units, model.now),
    unchanged: unchangedConfirmations(units),
    heldUp: heldUpReleases(
      bedReleases.filter((release) => ids.has(release.unitId)),
      model.now,
    ),
  };
}

/** Brings the bed map into view and moves focus to it, so a keyboard carries on from there. */
function focusBedMap() {
  const map = document.getElementById("capacity-bed-map");
  if (!map) return;
  if (!map.hasAttribute("tabindex")) map.setAttribute("tabindex", "-1");
  map.scrollIntoView({ block: "start", behavior: wardScrollBehavior() });
  map.focus({ preventScroll: true });
}

/** "Royal Perth Hospital · East Metro": the ward drawer's line under its title. */
function wardPlace(siteCode: string): string {
  const site = siteByCode(siteCode);
  return `${siteLabel(siteCode, site?.name)} · ${site?.service ?? "Service not recorded"}`;
}

/** The design preview opens a pop-up on load; the app always opens on the page itself. */
function initialPopup(openOnLoad: string | undefined, model: CapacityModel): Popup {
  if (openOnLoad === "scenario") return { kind: "scenario" };
  if (openOnLoad === "sheet") return { kind: "sheet" };
  if (openOnLoad === "forecast") return { kind: "forecast" };
  if (openOnLoad === "ward") {
    const first = model.networkRows.find((row) => !row.unit.isClosed);
    return first ? { kind: "ward", unitId: first.unit.id } : null;
  }
  return null;
}
