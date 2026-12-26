"use client";

// The ward drawer on Capacity (October 2026 redesign): one ward's beds as a picture, whether its
// count is fresh, its facts, closing the ward behind its own button, and its discharge records.

import { staffingClosure, staffingClosureText } from "./staffing-closures";
import { useWardFormSave } from "../use-ward-form-save";
import { capacityConfirmer } from "../ward-capacity-confirmer";
import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { LEAVING_DESTINATIONS } from "@/components/ward-management/ward-admissions";
import { dayOf, formatInstantWithDay, type Instant } from "@/components/ward-management/ward-clock";
import type { DischargeOpenHandle, DischargeRecord } from "@/components/ward-management/ward-discharge-records";
import { useWardFlowSelect } from "@/components/ward-management/ward-flow-provider";
import { patientListName } from "@/components/ward-management/ward-patients";
import { useCanOpenHref, useWardRecordActors } from "@/components/ward-management/shell/ward-access";
import { usePermit } from "@/components/ward-management/shell/use-permit";
import { BarChart2, BookUser, ChevronLeft, ChevronRight } from "lucide-react";
import {
  Button,
  buttonClass,
  cx,
  DrawerFootRow,
  PanelDrawer,
  StatusGlyph,
  StatusPill,
  type DrawerPagerProps,
  useIsPhone,
  useOptionalToast,
} from "@/components/wf";
import { wardStatisticsHref } from "@/components/ward-management/shell/ward-facade";
import { useCapacityWardTabs } from "./capacity-ward-tabs";
import { siteLabel } from "@/components/ward-management/ward-absence-labels";
import { siteByCode } from "@/components/ward-management/ward-sites";
import { WardFreshness } from "@/components/ward-management/ward-freshness";
import { BED_RELEASE_BLOCKED_LABEL, bedReleaseStateLabels } from "@/components/ward-management/ward-derivations";
import { BED_STATE_LABELS } from "@/components/ward-management/ward-bed-states";
import { openBedReleases } from "@/components/ward-management/ward-bed-availability";
import { countCellText, freeingCellText, type NetworkWardRow } from "./capacity-derivations";
import local from "./capacity-page.module.css";
import { BedSquaresStrip, bedSquareCounts } from "@/components/ward-management/bed-squares";
import { wardExtras } from "./capacity-bed-map-cards";
import { DayBars } from "./capacity-day-bars";
import { wardDayBars } from "./capacity-bed-forecast";
import type { HorizonDay, HorizonRow } from "@/components/ward-management/forecast/forecast-horizon";
import type { BedRelease } from "@/components/ward-management/ward-model";
import { WardClosuresDialog } from "./capacity-ward-closures-dialog";
import { patientHref } from "@/components/ward-management/shell/ward-patient-href";
import { BED_COUNT_FRESH_MINUTES } from "@/components/ward-management/ward-clinical-values";
import { bedKindsServed, isConfirmationFresh } from "./capacity-gap-words";
import { askedToConfirmAt } from "@/components/ward-management/ward-asked-to-confirm";
import { OnBehalfReasonForm } from "../on-behalf-reason-form-lazy";
import type { OnBehalfReasonId } from "../ward-on-behalf-reason";
import { authorisationValue } from "../ward-authorisation";
import { currentLegalMismatchesFor } from "../ward-stay-legal";
import { LegalMismatchBadge } from "../legal-mismatch-badge";
import { resolveSubjectPatient } from "@/components/ward-management/ward-patient-resolver";

const DISCHARGES_HREF = "/bedchart/discharges";

import type { CapacityWardTab } from "./capacity-ward-tabs";

/** Keyed by generation, declared actor and ward: stale selection receipts never cross a scope change. */
/** `now` is the page's clock from `usePageLive()`, so pausing the hero freezes this panel too. */
export function CapacityWardSidebar({
  row,
  onBack,
  now,
  tab = "ward",
  showPlace = true,
  footInDrawer = false,
  week,
}: {
  row: NetworkWardRow;
  /** The forecast's days and this ward's own row of them (the "By ward" view's row), for its bars. */
  week?: { days: readonly HorizonDay[]; row: HorizonRow | undefined };
  onBack: () => void;
  now: Instant;
  /** The drawer's selected tab (`useCapacityWardTabs`); the drawer draws the tabs themselves. */
  tab?: CapacityWardTab;
  /** False when the drawer's own header already names the hospital and service. */
  showPlace?: boolean;
  /** True when the drawer pins `CapacityWardFoot` to its own foot (Capacity issue 4). */
  footInDrawer?: boolean;
}) {
  const canOpen = useCanOpenHref();
  // Josh, 4 Nov 2026: on a phone "Open patient" beside each discharge row is a 40px icon button.
  const isPhone = useIsPhone();
  const refreshSave = useWardFormSave(`capacity-ward-refresh:${row.unit.id}`);
  const toast = useOptionalToast();
  const {
    bedReleases,
    refreshRequests,
    broadcastAlerts,
    dispatch,
    readDischargeRecords,
    openDischargeRecord,
    readDischargeRecord,
    movements,
    patients,
    referrals,
  } = useWardFlowSelect(
    "bedReleases",
    "refreshRequests",
    "broadcastAlerts",
    "dispatch",
    "readDischargeRecords",
    "openDischargeRecord",
    "readDischargeRecord",
    "movements",
    "patients",
    "referrals",
  );
  // R-LEGAL-4 (Josh, 14 Nov 2026): people accepted for this ward with a recorded legal mismatch.
  const legalMismatches = currentLegalMismatchesFor(movements, row.unit.id);
  const recordActors = useWardRecordActors();
  const recordActor =
    recordActors.find((actor) => actor.role === "ward" && actor.actingUnitId === row.unit.id) ?? recordActors[0]!;
  const [opened, setOpened] = useState<{ admissionId: string; handle: DischargeOpenHandle | null } | null>(null);
  // A tab change closes an opened discharge record, as before the tabs moved into the kit drawer.
  const [shownTab, setShownTab] = useState(tab);
  if (shownTab !== tab) {
    setShownTab(tab);
    setOpened(null);
  }
  const recordHeading = useRef<HTMLHeadingElement>(null);
  const recordOrigin = useRef<string | null>(null);
  useEffect(() => {
    if (opened) recordHeading.current?.focus();
  }, [opened]);
  // D-709: the coordinator, or the site bed manager for a ward at its own site (permit() asks the place).
  const askRole = recordActor.role === "bed_manager" ? "bed_manager" : "coordinator";
  const askPermit = usePermit({ type: "REQUEST_CAPACITY_REFRESH", role: askRole, now, unitId: row.unit.id });
  const site = siteByCode(row.unit.siteCode);
  const records = readDischargeRecords(recordActor, row.unit.id);
  const detail = opened ? readDischargeRecord(recordActor, opened.admissionId, opened.handle) : null;
  const anonymousReleases = bedReleases.filter((release) => release.unitId === row.unit.id);
  // Integration QA (3 Nov 2026): the Discharges count is the ward page's own window, releases not
  // yet discharged (`openBedReleases`), not every record plus every past release.
  const openReleases = openBedReleases(bedReleases, row.unit.id);
  const askedAt = askedToConfirmAt(row.unit, refreshRequests, broadcastAlerts, now);
  function closeRecord() {
    setOpened(null);
    // The list remounts after state changes; restore its deliberate opener on the next frame.
    requestAnimationFrame(() => {
      if (recordOrigin.current) document.getElementById(recordOrigin.current)?.focus();
    });
  }
  function openRecord(record: DischargeRecord) {
    // D-80 item 17: a coordinator's opening waits for its "on behalf of the ward" reason (null handle).
    const handle = recordActor.role === "coordinator" ? null : openDischargeRecord(recordActor, record.admissionId);
    setOpened({ admissionId: record.admissionId, handle });
  }
  function openOnBehalf(reason: OnBehalfReasonId) {
    if (opened?.handle !== null || !opened) return;
    try {
      setOpened({
        admissionId: opened.admissionId,
        handle: openDischargeRecord(recordActor, opened.admissionId, reason),
      });
    } catch {
      // The same failure handle as the Discharges board: the drawer says the record is unavailable.
      setOpened({ admissionId: opened.admissionId, handle: { generation: -1, requestId: -1 } });
    }
  }
  const sortedRecords =
    records.status === "allowed" ? [...records.value].sort((x, y) => recordOrder(x, now) - recordOrder(y, now)) : [];
  const fresh = isConfirmationFresh(row.unit, now);
  // Wave 4 (D-191, ruling 7): the shared bed squares replace the 4 Nov discharge colours (C4). A
  // discharge due later today and not held up is hatched; held up is said in words.
  const extra = wardExtras([row.unit], bedReleases, now).get(row.unit.id);
  // D-179 item 8 (PR C): `row.ready` no longer counts a bed being made ready; those are
  // `row.beingMadeReady`, drawn hollow.
  const squares = bedSquareCounts({
    beds: row.unit.beds,
    ready: row.ready,
    beingMadeReady: row.beingMadeReady,
    dischargesToday: extra?.dischargesToday ?? 0,
    closed: row.closed,
  });
  const wardBars = week ? wardDayBars(week.days, week.row) : null;
  const freeingWords =
    row.freeing === undefined
      ? "Freeing today is not tracked here"
      : row.freeing === 0
        ? "No beds freeing today"
        : `${row.freeing} ${row.freeing === 1 ? "bed" : "beds"} freeing today`;
  // FR-11: beds that exist but have no staff are named as their own reason.
  const staffing = staffingClosure(row.unit);
  const bedNotes = [
    `${countCellText(row.occupied)} ${BED_STATE_LABELS.occupied.toLowerCase()}`,
    row.onLeave > 0 ? `${row.onLeave} ${BED_STATE_LABELS.onLeave.toLowerCase()}` : "",
    row.pulled > 0 ? `${row.pulled} ${BED_STATE_LABELS.pulled.toLowerCase()}` : "",
    row.closed > 0 ? `${row.closed} ${BED_STATE_LABELS.closed.toLowerCase()}` : "",
    staffing ? staffingClosureText(staffing) : "",
    (row.pendingPreparation ?? 0) > 0 ? `${row.pendingPreparation} being made ready` : "",
    extra?.dischargesToday
      ? `${extra.dischargesToday} ${extra.dischargesToday === 1 ? "discharge" : "discharges"} today`
      : "",
    extra?.heldUp ? `${extra.heldUp} ${BED_RELEASE_BLOCKED_LABEL.toLowerCase()} · by tomorrow` : "",
  ].filter(Boolean);
  // Polish (Josh, 31 Oct 2026): the panel leads with the ward's beds as one picture, then whether
  // the count is fresh with its one action, then the facts in two short groups. Closing the ward
  // is folded behind its own button. The Discharges tab lists records soonest first, surname
  // first, with a status tag on each.
  return (
    <>
      {showPlace ? (
        <p className={local.wdIdentity}>
          {siteLabel(row.unit.siteCode, site?.name)} · {site?.service ?? "Service not recorded"}
        </p>
      ) : null}
      {/* eslint-disable-next-line jsx-a11y/no-static-element-interactions -- catches Escape bubbling up from the focused control inside */}
      <div
        id="capacity-ward-panel"
        className={local.wdBody}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            event.preventDefault();
            if (opened) closeRecord();
            else onBack();
          }
        }}
      >
        {tab === "ward" ? (
          <>
            <section className={local.wdBeds} aria-label="Beds now">
              <p className={local.wdBedsHead}>
                <span className={local.wdBedsFigure}>{countCellText(row.ready)}</span>
                <span>ready of {row.unit.beds} beds</span>
                <span className={`${local.tag} ${local.wdKind}`}>{bedKindsServed(row.unit)}</span>
              </p>
              <BedSquaresStrip counts={squares} className={local.wdSquares} />
              <p className={local.mutedXs}>{bedNotes.join(" · ")}</p>
            </section>

            {wardBars ? (
              <section className={local.wdWeek} aria-labelledby="capacity-ward-week">
                <h3 id="capacity-ward-week" className={local.wdGroupTitle}>
                  Going out, next {wardBars.bars.length} days
                </h3>
                <DayBars days={wardBars.bars} summary={wardBars.summary} mini />
              </section>
            ) : null}

            <section className={local.wdConfirm} aria-label="Confirmed beds">
              <div className={local.wdConfirmMain}>
                <WardFreshness
                  confirmedAt={row.confirmedAt}
                  confirmedByRole={capacityConfirmer(row.unit)}
                  derived={row.unit.allocatable.source !== "ward"}
                  now={now}
                />
                {/* Polish (Josh, 31 Oct 2026): said only when the count is past its limit. */}
                {fresh ? null : (
                  <span className={`${local.mutedXs} ${local.warnInk}`}>
                    Past the {BED_COUNT_FRESH_MINUTES} minute confirmation threshold
                  </span>
                )}
                {askedAt !== undefined ? (
                  <span role="status" className={local.mutedXs}>
                    Update requested {formatInstantWithDay(askedAt, now)}
                  </span>
                ) : null}
              </div>
              {/* Redesign (Josh, 30 Oct): one name for this request, "Ask the ward". Polish (31 Oct): a
                  desk that may not ask sees no button, rather than a locked one with a reason. */}
              {askPermit.kind === "allow" ? (
                <Button
                  size="sm"
                  variant="sec"
                  // One open request at a time, as before the redesign: the status above says it is sent.
                  disabled={askedAt !== undefined || refreshSave.pending}
                  onClick={() =>
                    refreshSave.submit(
                      () => dispatch({ type: "REQUEST_CAPACITY_REFRESH", role: askRole, now, unitId: row.unit.id }),
                      // 16 Nov walk: say the request was sent, as the Capacity page's own Ask does.
                      () => toast?.push({ tone: "success", title: `Asked ${row.unit.name} to confirm its beds.` }),
                    )
                  }
                >
                  Ask the ward
                </Button>
              ) : null}
              {refreshSave.error ? (
                <p role="alert" className={local.mutedXs}>
                  {refreshSave.error}
                </p>
              ) : null}
            </section>

            {(row.reservationReleaseCapacityConflicts ?? 0) > 0 ||
            (row.arrivalCapacityConflicts ?? 0) > 0 ||
            (row.bedKindConflicts ?? 0) > 0 ||
            row.bedRecordsMidUpdate ? (
              <ul className={local.wdNotices}>
                {(row.reservationReleaseCapacityConflicts ?? 0) > 0 ? (
                  <li>
                    <StatusGlyph tone="warning" size={9} />
                    {row.reservationReleaseCapacityConflicts} reservation release(s) need capacity re-confirmation. No
                    extra physical vacancy is implied.
                  </li>
                ) : null}
                {(row.arrivalCapacityConflicts ?? 0) > 0 ? (
                  <li>
                    <StatusGlyph tone="warning" size={9} />
                    {row.arrivalCapacityConflicts} arrival(s) awaiting capacity reconciliation.
                  </li>
                ) : null}
                {(row.bedKindConflicts ?? 0) > 0 ? (
                  <li>
                    <StatusGlyph tone="warning" size={9} />
                    {row.bedKindConflicts} patient(s) recorded in a locked or open bed with no bed of that type free.
                    Check the bed numbers with the ward.
                  </li>
                ) : null}
                {row.bedRecordsMidUpdate ? (
                  <li>
                    <StatusGlyph tone="warning" size={9} />
                    Bed records are mid-update. Gender mix may not be settled.
                  </li>
                ) : null}
              </ul>
            ) : null}

            {legalMismatches.length > 0 ? (
              <ul className={local.wdNotices} aria-label="Legal mismatch" data-testid="capacity-ward-legal-mismatch">
                {legalMismatches.map((movement) => (
                  <li key={movement.id}>
                    <LegalMismatchBadge movement={movement} />
                    {resolveSubjectPatient(movement, { patients, referrals }).formalName}
                  </li>
                ))}
              </ul>
            ) : null}

            <div className={local.wdGroups}>
              <FactGroup
                title="Today"
                rows={[
                  ["Freeing today", freeingCellText(row.freeing)],
                  [
                    "Specialling free",
                    row.speciallingFree === undefined
                      ? "Not tracked here"
                      : `${row.speciallingFree} of ${row.speciallingStaffable}`,
                  ],
                ]}
              />
              <FactGroup
                title="Ward"
                rows={[
                  ["Sex designation", row.unit.sexDesignation],
                  ["Gender mix", `Female ${row.unit.sexMix.Female} · Male ${row.unit.sexMix.Male}`],
                  // D-209 item 9: the register reading for this ward, never a bare Yes or No.
                  ["Involuntary admissions", authorisationValue(row.unit)],
                ]}
              />
            </div>

            {/* Capacity issue 4 (Josh, 3 Nov 2026): closing is a last resort, so it moved to a quiet
                "Closures" button in the drawer's foot. A closed ward still says so here. */}
            {row.unit.isClosed ? (
              <p className={`${local.wdNoticeLine} ${local.warnInk}`}>
                <StatusGlyph tone="closed" size={9} /> Closed to admissions. Reopen ward is below.
              </p>
            ) : null}
          </>
        ) : opened ? (
          <section className={local.wdRecord} aria-label="Discharge record detail">
            <button type="button" className={local.wdBack} onClick={closeRecord}>
              <ChevronLeft strokeWidth={1.75} size={14} aria-hidden="true" /> All discharges
            </button>
            {detail?.status === "allowed" ? (
              <>
                <h3 ref={recordHeading} tabIndex={-1} className={local.wdRecordName}>
                  {dischargeRecordName(detail.value)}
                </h3>
                <span className={`${local.tag} ${stageTone(detail.value, now)}`}>{stageWords(detail.value, now)}</span>
                <DischargeRecordFacts record={detail.value} now={now} />
                {detail.value.identity.kind === "linked" && canOpen(patientHref(detail.value.identity.patient.id)) ? (
                  <div className={local.wdRecordActions}>
                    <Link
                      href={patientHref(detail.value.identity.patient.id)}
                      className={buttonClass({ variant: "sec", size: "sm" })}
                    >
                      Open patient
                    </Link>
                    {canOpen(DISCHARGES_HREF) ? (
                      <Link href={DISCHARGES_HREF} className={buttonClass({ variant: "ghost", size: "sm" })}>
                        Change on Discharge board
                      </Link>
                    ) : null}
                  </div>
                ) : null}
              </>
            ) : opened.handle === null ? (
              // D-80 item 17: the coordinator says why before the ward's record opens.
              <OnBehalfReasonForm key={opened.admissionId} onOpen={openOnBehalf} />
            ) : (
              <p role="status">This discharge record is unavailable. Return to the list and open it again.</p>
            )}
          </section>
        ) : (
          <>
            <p className={local.wdSummary}>{freeingWords}</p>
            <p className={local.mutedXs}>{openReleases.length} not yet discharged, the count the ward page shows.</p>
            {records.status === "denied" ? (
              <p className={local.mutedXs}>Discharge records are unavailable for this role.</p>
            ) : sortedRecords.length === 0 ? (
              <p className={local.mutedXs}>No discharge records for this ward.</p>
            ) : (
              <ul className={local.wdList} aria-label="Discharge records, soonest first">
                {sortedRecords.map((record) => {
                  // C4 (Josh, 4 Nov 2026): one click to the patient, beside the row and never inside it.
                  const href = record.identity.kind === "linked" ? patientHref(record.identity.patient.id) : null;
                  const openHref = href !== null && canOpen(href) ? href : null;
                  return (
                    <li key={record.id} className={openHref ? local.wdListWithLink : undefined}>
                      <button
                        type="button"
                        id={`capacity-discharge-${record.id}`}
                        className={local.wdListRow}
                        onClick={(event) => {
                          recordOrigin.current = event.currentTarget.id;
                          openRecord(record);
                        }}
                      >
                        <span className={local.wdListMain}>
                          <span className={local.wdListName}>{dischargeRecordName(record)}</span>
                          <span className={local.mutedXs}>
                            {record.expectedDischargeAt === null
                              ? "Expected date not recorded"
                              : `Expected ${formatInstantWithDay(record.expectedDischargeAt, now)}`}
                          </span>
                          {record.blockReason !== null ? (
                            <span className={`${local.mutedXs} ${local.warnInk}`}>{record.blockReason}</span>
                          ) : null}
                        </span>
                        <span className={`${local.tag} ${stageTone(record, now)}`}>{stageWords(record, now)}</span>
                        <ChevronRight strokeWidth={1.75} size={14} aria-hidden="true" className={local.helpChevron} />
                      </button>
                      {openHref ? (
                        <Link
                          href={openHref}
                          className={`${buttonClass({ variant: "ghost", size: "sm", iconOnly: isPhone })} ${local.wdListLink}`}
                          aria-label={`Open patient, ${dischargeRecordName(record)}`}
                        >
                          {isPhone ? <BookUser size={16} strokeWidth={1.75} aria-hidden="true" /> : "Open patient"}
                        </Link>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            )}
            {anonymousReleases.length > 0 ? (
              <>
                <h3 className={local.wdGroupTitle}>Bed releases without a name</h3>
                <ul className={local.wdList}>
                  {anonymousReleases.map((release) => (
                    <li key={release.id} className={`${local.wdListStatic} ${local.wdListTagged}`}>
                      <span className={local.wdListMain}>
                        <span className={local.wdListName}>{bedReleaseStateLabels[release.state]}</span>
                        <span className={local.mutedXs}>{formatInstantWithDay(release.expectedAt, now)}</span>
                        {release.blocker ? (
                          <span className={`${local.mutedXs} ${local.warnInk}`}>{release.blocker}</span>
                        ) : release.waitingOn ? (
                          <span className={local.mutedXs}>{release.waitingOn}</span>
                        ) : null}
                        {release.preparing ? (
                          <span className={local.mutedXs}>
                            Being made ready
                            {release.preparationNote ? ` · ${release.preparationNote}` : " · reason not recorded"}
                          </span>
                        ) : null}
                      </span>
                      <span className={`${local.tag} ${toneOfWords(releaseWords(release, now))}`}>
                        {releaseWords(release, now)}
                      </span>
                    </li>
                  ))}
                </ul>
              </>
            ) : null}
          </>
        )}
      </div>
      {footInDrawer ? null : <CapacityWardFoot row={row} now={now} />}
    </>
  );
}

/**
 * The ward drawer's actions, pinned to the drawer's foot so they stay in reach however far the
 * discharge list scrolls (Capacity issue 4, Josh, 3 Nov 2026). Open ward leads; Closures is the
 * quiet last item, a last resort.
 */
export function CapacityWardFoot({ row, now }: { row: NetworkWardRow; now: Instant }) {
  const canOpen = useCanOpenHref();
  const recordActors = useWardRecordActors();
  const recordActor =
    recordActors.find((actor) => actor.role === "ward" && actor.actingUnitId === row.unit.id) ?? recordActors[0]!;
  const [closures, setClosures] = useState(false);
  const wardHref = `/bedchart/ward/${row.unit.id}`;
  const statsHref = wardStatisticsHref(row.unit.id);
  // Area 3 item 1: All wards' panel foot merges here. Batch 3: /board now redirects to the ward
  // page's Grid view, so the Bed board link beside Open ward is gone.
  // A ward desk may close beds only on its own ward, the same test as the closure panel's mayAct.
  const mayClose =
    recordActor.role === "coordinator" ||
    recordActor.role === "bed_manager" ||
    (recordActor.role === "ward" && recordActor.actingUnitId === row.unit.id);
  // Redesign (Josh, 30 Oct): each link shows only when this desk can open its page.
  if (!canOpen(wardHref) && !canOpen(DISCHARGES_HREF) && !canOpen(statsHref) && !mayClose) return null;
  const quietCount = (canOpen(statsHref) ? 1 : 0) + (mayClose ? 1 : 0);
  // Gate r10 look upgrade 1: one drawer foot shape, the Alerts drawer's. The filled step takes the
  // full width on row one (a long ward name gets all of it); the quiet steps share row two in equal
  // halves, so no link is left alone on its own line.
  return (
    <>
      <DrawerFootRow className={cx(local.wdFoot, quietCount === 1 && local.wdFootOne)}>
        {/* One filled action, as every Capacity pop-up foot: Open ward, or the Discharge board when this
            desk cannot open the ward (audit two #6: it is not offered beside Open ward). Closures is never the filled one. */}
        {/* Audit four #41: the one unit drawer foot, as the ED preview's. Filled Open <unit>, then quiet
            Statistics and the closures step, all one size. */}
        {canOpen(wardHref) ? (
          <Link href={wardHref} className={cx(buttonClass({ variant: "pri" }), local.wdFootPri)}>
            Open {row.unit.name}
          </Link>
        ) : null}
        {canOpen(DISCHARGES_HREF) && !canOpen(wardHref) ? (
          <Link href={DISCHARGES_HREF} className={cx(buttonClass({ variant: "pri" }), local.wdFootPri)}>
            Discharge board
          </Link>
        ) : null}
        {/* Batch 3 (one Ward panel): All wards' "View statistics", for this ward, one weight as in the ED preview. */}
        {canOpen(statsHref) ? (
          <Link
            href={statsHref}
            className={buttonClass({ variant: "sec" })}
            aria-label={`Statistics, ${row.unit.name}`}
          >
            <BarChart2 size={16} aria-hidden="true" />
            Statistics
          </Link>
        ) : null}
        {mayClose ? (
          <Button variant="sec" aria-haspopup="dialog" onClick={() => setClosures(true)}>
            {/* Audit four item 40: the button says the act. A closed ward opens on its reopen step. */}
            {row.unit.isClosed ? "Reopen ward" : "Close a bed or ward"}
          </Button>
        ) : null}
      </DrawerFootRow>
      {mayClose ? (
        <WardClosuresDialog
          open={closures}
          onClose={() => setClosures(false)}
          unit={row.unit}
          now={now}
          actor={recordActor}
        />
      ) : null}
    </>
  );
}

/** Capacity issue 4: one colour per discharge state, the word always beside it. */
function stageWords(record: DischargeRecord, now: Instant): string {
  const stage = dischargeRecordStage(record);
  if (stage === "Discharge held up") return BED_RELEASE_BLOCKED_LABEL;
  if (stage !== "Expected" || record.expectedDischargeAt === null) return stage;
  if (record.expectedDischargeAt < now) return "Date passed";
  const days = dayOf(record.expectedDischargeAt) - dayOf(now);
  return days === 0 ? "Due today" : days === 1 ? "Due tomorrow" : "Expected";
}

function stageTone(record: DischargeRecord, now: Instant): string {
  return toneOfWords(stageWords(record, now));
}

/** One tone per status word, shared by the named records and the bed releases without a name. */
function toneOfWords(words: string): string {
  if (words === BED_RELEASE_BLOCKED_LABEL) return local.wdTagWarn ?? "";
  // Q8 (Josh, 4 Nov 2026): a passed date is amber, as everywhere else. Red means act now only.
  if (words === "Date passed") return local.wdTagWarn ?? "";
  if (words === "Due today" || words === "Due tomorrow") return local.wdTagInfo ?? "";
  if (words === "Confirmed" || words === "Left ward" || words === "Discharged") return local.wdTagGood ?? "";
  return "";
}

/** A bed release's status word, worded as the named records' (C4, Josh, 4 Nov 2026). */
function releaseWords(release: BedRelease, now: Instant): string {
  if (release.state !== "discharged" && release.blocker !== null) return BED_RELEASE_BLOCKED_LABEL;
  if (release.state !== "expected") return bedReleaseStateLabels[release.state];
  if (release.expectedAt < now) return "Date passed";
  const days = dayOf(release.expectedAt) - dayOf(now);
  return days === 0 ? "Due today" : days === 1 ? "Due tomorrow" : bedReleaseStateLabels.expected;
}

function FactGroup({ title, rows }: { title: string; rows: [string, string][] }) {
  return (
    <section className={local.wdGroup} aria-label={title}>
      <h3 className={local.wdGroupTitle}>{title}</h3>
      <dl className={local.wdFacts}>
        {rows.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

/** Blocked first, then soonest expected; a record with no date and departed records last. */
function recordOrder(record: DischargeRecord, now: Instant): number {
  if (record.leftAt !== null) return Number.MAX_SAFE_INTEGER;
  if (record.blockReason !== null) return Number.MIN_SAFE_INTEGER + (record.expectedDischargeAt ?? now);
  return record.expectedDischargeAt ?? Number.MAX_SAFE_INTEGER - 1;
}

function dischargeRecordName(record: DischargeRecord): string {
  // Surname first (D-83), with the list form every page uses.
  if (record.identity.kind === "linked") return patientListName(record.identity.patient);
  return record.identity.kind === "legacy-anonymous" ? "Identity not linked" : "Patient link unavailable";
}

function dischargeRecordStage(record: DischargeRecord): string {
  // Left ward, not Discharged: a record that has left also covers a death or a transfer.
  if (record.leftAt !== null) return "Left ward";
  if (record.blockReason !== null) return "Discharge held up";
  return record.dischargeConfirmedAt !== null ? "Confirmed" : "Expected";
}

function DischargeRecordFacts({ record, now }: { record: DischargeRecord; now: Instant }) {
  return (
    <dl className={local.wdFacts}>
      {record.identity.kind === "linked" ? (
        <div>
          <dt>UMRN</dt>
          <dd>{record.identity.patient.umrn ?? "Not recorded"}</dd>
        </div>
      ) : null}
      <div>
        <dt>Status</dt>
        <dd>{dischargeRecordStage(record)}</dd>
      </div>
      <div>
        <dt>Expected</dt>
        <dd>
          {record.expectedDischargeAt === null ? "Not recorded" : formatInstantWithDay(record.expectedDischargeAt, now)}
        </dd>
      </div>
      <div>
        <dt>Date recorded by</dt>
        <dd>{record.dischargeDateSetBy ?? "Not recorded"}</dd>
      </div>
      <div>
        <dt>Date recorded at</dt>
        <dd>
          {record.dischargeDateSetAt === null ? "Not recorded" : formatInstantWithDay(record.dischargeDateSetAt, now)}
        </dd>
      </div>
      <div>
        <dt>Confirmed</dt>
        <dd>
          {record.dischargeConfirmedAt === null
            ? "Not confirmed"
            : formatInstantWithDay(record.dischargeConfirmedAt, now)}
        </dd>
      </div>
      <div>
        <dt>Confirmed by</dt>
        <dd>{record.dischargeConfirmedBy ?? "Not recorded"}</dd>
      </div>
      {record.blockReason !== null ? (
        <div>
          <dt>Held up by</dt>
          <dd>{record.blockReason}</dd>
        </div>
      ) : null}
      {record.leftAt !== null ? (
        <>
          <div>
            <dt>Left ward</dt>
            <dd>{formatInstantWithDay(record.leftAt, now)}</dd>
          </div>
          <div>
            <dt>Destination</dt>
            <dd>
              {LEAVING_DESTINATIONS.find((destination) => destination.id === record.leavingDestination)?.label ??
                "Not recorded"}
            </dd>
          </div>
        </>
      ) : null}
    </dl>
  );
}

/**
 * Batch 3 (one Ward panel, 26 Nov 2026 mock-up): the one ward side panel, Capacity's, which All
 * wards now opens too. Head: the ward, an optional "Site · Service" line and an optional "N ready"
 * pill; tabs Ward and Discharges; body the Capacity sidebar, with a page's own extras (Heading here,
 * Ward profile) under it on the Ward tab; foot Open ward, Discharge board, Statistics and Closures.
 * `countsOnly` (another site's ward for a site bed manager) hides the foot.
 */
export function CapacityWardPanel({
  row,
  now,
  onClose,
  subtitle,
  readyPill = true,
  countsOnly = false,
  testId,
  week,
  pager,
  children,
}: {
  row: NetworkWardRow | undefined;
  now: Instant;
  onClose: () => void;
  subtitle?: string;
  readyPill?: boolean;
  countsOnly?: boolean;
  testId?: string;
  /** The ward's row of the seven-day forecast ("Going out, next 7 days"), as Capacity passes it. */
  week?: { days: readonly HorizonDay[]; row: HorizonRow | undefined };
  /** Audit four #31: the kit pager, when the panel was opened from a list of wards. */
  pager?: DrawerPagerProps;
  /** Under the sidebar on the Ward tab only. */
  children?: ReactNode;
}) {
  const wardTabs = useCapacityWardTabs(row?.unit.id);
  return (
    <PanelDrawer
      open={row !== undefined}
      onClose={onClose}
      title={row?.unit.name ?? "Ward"}
      subtitle={subtitle}
      pager={pager}
      tag={
        row && readyPill ? (
          <StatusPill tone={row.ready > 0 ? "success" : "warning"}>{row.ready} ready</StatusPill>
        ) : undefined
      }
      tabs={wardTabs.tabs}
      tab={wardTabs.tab}
      onTabChange={wardTabs.onTabChange}
      tabsLabel="Ward panel view"
      testId={testId}
      foot={row && !countsOnly ? <CapacityWardFoot row={row} now={now} /> : undefined}
    >
      {row ? (
        <>
          <CapacityWardSidebar
            row={row}
            onBack={onClose}
            now={now}
            tab={wardTabs.tab}
            showPlace={false}
            footInDrawer
            week={week}
          />
          {wardTabs.tab === "ward" ? children : null}
        </>
      ) : null}
    </PanelDrawer>
  );
}
