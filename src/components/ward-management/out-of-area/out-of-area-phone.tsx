"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { BedSingle, ChevronLeft, ChevronRight, House, Map as MapIcon, Route } from "lucide-react";

import {
  Button,
  DrawerPager,
  EmptyState,
  Icon,
  FolderTabs,
  Sheet,
  SrOnly,
  Segmented,
  StatusGlyph,
  SearchField,
  ShowMoreRow,
  cx,
  folderTabClasses,
  type WfTone,
} from "@/components/wf";
import { formatInstantWithDay, type Instant } from "@/components/ward-management/ward-clock";
import { TRAVEL_BAND_LABELS } from "@/components/ward-management/ward-distance";
import type { RepatriationRecord } from "@/components/ward-management/ward-flow-reducer";
import type { OutOfAreaEntry } from "@/components/ward-management/ward-referrals";

import {
  RETURN_STATUS_SHORT,
  showReturnWords,
  TRAVEL_SHORT,
  dischargeShort,
  shortSiteName,
  type ReturnStatus,
  DEPART_TIME_NOT_RECORDED,
  PROVIDER_NOT_RECORDED,
} from "./out-of-area-model";
import { TravelIcon } from "./out-of-area-return-plan";
import styles from "./out-of-area-board.module.css";

/**
 * Out of area on a phone (option A, 9 Oct 2026). Its own layout from the phone plan rather than a
 * reflow of the desktop register: three hero tiles, a Needs you list first, everyone second and the
 * bed picture third, a glass action bar, a peek sheet for one person and the full return plan as a
 * full-screen sheet. It renders rows the page has already read and owns only which tab is open and
 * whether the sheet shows the summary or the plan.
 */

export type PhonePerson = {
  entry: OutOfAreaEntry;
  name: string;
  umrn: string;
  profileHref: string | null;
  /** Audit A3-18: the short legal status or form, before the UMRN. */
  legal?: string;
  daysLabel: string;
  offset: number | null;
  status: ReturnStatus;
  /** This page holds an unsaved plan for the person, whatever the status reads. */
  started: boolean;
  /** R2-3-10: "Review date passed 2 days ago", when the home service review day has ended. */
  reviewPassed?: string;
  record: RepatriationRecord | undefined;
  highlighted: boolean;
  who: { who: string; what: string };
};

type PhoneTab = "now" | "history";

// Design audit 4 (B21): no plan yet is a gap (the ring), not declined or closed (the cross).
const STATUS_TONE: Record<ReturnStatus, WfTone> = {
  none: "neutral",
  started: "neutral",
  not_agreed: "neutral",
  agreed: "neutral",
  ward_declined: "closed",
  home_asked: "neutral",
  home_not_yet_agreed: "neutral",
  home_declined: "closed",
  home_agreed: "neutral",
};

/**
 * v10 phone: the discharge date leads the card ("Due in 2 days", "Due today"). A passed date reads
 * "Date passed 4 days ago", the hero's own words, since "Due 4 days ago" named no noun (31 Oct 2026).
 */
function dueWords(offset: number | null): string {
  const short = dischargeShort(offset);
  if (offset === null) return short;
  const lower = `${short.charAt(0).toLowerCase()}${short.slice(1)}`;
  return offset < 0 ? `Date passed ${lower}` : `Due ${lower}`;
}

function PersonCard({
  person,
  withReason = false,
  first = false,
  testId,
  selected,
  onOpen,
  showPlan = true,
}: {
  person: PhonePerson;
  /** False when every card would read the same plan state ("No plan" eighteen times). */
  showPlan?: boolean;
  withReason?: boolean;
  first?: boolean;
  testId?: string;
  selected: boolean;
  onOpen: () => void;
}) {
  const { entry } = person;
  const overdue = person.offset !== null && person.offset < 0;
  const reason = entry.admission.blockReason;
  return (
    <li
      className={cx(styles.phoneCard, person.highlighted && styles.phoneCardLit)}
      data-first={first || undefined}
      data-testid={testId}
      data-selected={selected || undefined}
    >
      {/* One button covers the card, so the profile link beside it is never nested inside a button. */}
      <button
        type="button"
        className={styles.phoneCardOpen}
        aria-current={selected || undefined}
        aria-label={`Open ${person.name} (${person.umrn}), ${entry.admission.homeRegion} in ${entry.unit.name}`}
        onClick={onOpen}
      />
      <span className={styles.pcLine1}>
        <b>{person.name}</b>
        {!showPlan ? (
          // Device audit 11 Oct 2026: with no plan row the card is three lines, and the top line
          // carries both the discharge date and the days away.
          <span className={cx(styles.pcDue, !overdue && styles.pcDays)}>
            {overdue ? <StatusGlyph tone="warning" size={9} /> : null}
            {dueWords(person.offset)} · {person.daysLabel} away
          </span>
        ) : overdue ? (
          <span className={styles.pcDue}>
            <StatusGlyph tone="warning" size={9} />
            {dueWords(person.offset)}
          </span>
        ) : person.offset !== null ? (
          <span className={styles.pcDue}>{dueWords(person.offset)}</span>
        ) : (
          <span className={styles.pcDays}>
            {person.daysLabel}
            <SrOnly> away</SrOnly>
          </span>
        )}
      </span>
      <span className={styles.pcLine2}>
        {person.legal ? (
          <>
            <span className={styles.pcLegal}>{person.legal}</span>
            <span className={styles.pcDot} aria-hidden="true" />
          </>
        ) : null}
        {person.profileHref ? (
          <Link
            href={person.profileHref}
            className={styles.umrnLink}
            title={`Open profile for ${person.name} (${person.umrn})`}
          >
            {person.umrn}
          </Link>
        ) : (
          <span className={styles.mono}>{person.umrn}</span>
        )}
        <span className={styles.pcDot} aria-hidden="true" />
        <span className={styles.truncate}>{entry.admission.homeRegion}</span>
        <span className={styles.pcTravel} title={TRAVEL_BAND_LABELS[entry.band]}>
          <TravelIcon entry={entry} />
          <span aria-hidden="true">{TRAVEL_SHORT[entry.band]}</span>
          <SrOnly>{TRAVEL_BAND_LABELS[entry.band]}</SrOnly>
        </span>
      </span>
      {withReason && reason ? (
        <span className={cx(styles.pcLine3, styles.inkWarning)}>{reason}</span>
      ) : (
        <span className={styles.pcLine3}>
          {entry.unit.name} · {shortSiteName(entry.unit.siteCode)}
        </span>
      )}
      {showPlan && person.reviewPassed ? (
        <span className={cx(styles.pcLine3, styles.inkWarning)}>{person.reviewPassed}</span>
      ) : null}
      {showPlan ? (
        <span className={styles.pcLine4}>
          <StatusGlyph tone={STATUS_TONE[person.status]} size={9} />
          <span>{RETURN_STATUS_SHORT[person.status]}</span>
          <span className={styles.pcEnd}>
            {person.offset === null ? "No discharge date" : `${person.daysLabel} away`}
          </span>
          <Icon icon={ChevronRight} size={14} />
        </span>
      ) : null}
    </li>
  );
}

export function OutOfAreaPhone({
  hero,
  people,
  emptyLine,
  notBanded,
  query,
  onQuery,
  anyHighlight,
  highlightedCount,
  onClear,
  readyIds,
  leavingToday,
  now,
  selectedId,
  onSelect,
  onClose,
  toolNote,
  renderPlan,
  shift,
  beds,
  history,
  historyCount,
}: {
  /** The page top (the shared hero), drawn above the folder tabs. */
  hero: ReactNode;
  people: PhonePerson[];
  /** D-193: read out in Everyone when it lists nobody, the same words as the desktop list. */
  emptyLine: string;
  /** D-174 / D-193: how many have no travel time recorded, said even when nobody is away. */
  notBanded: number;
  query: string;
  onQuery: (value: string) => void;
  anyHighlight: boolean;
  highlightedCount: number;
  onClear: () => void;
  readyIds: string[];
  leavingToday: RepatriationRecord[];
  now: Instant;
  selectedId: string | null;
  onSelect: (id: string) => void;
  onClose: () => void;
  toolNote: string | null;
  renderPlan: (entry: OutOfAreaEntry) => ReactNode;
  shift: ReactNode;
  beds: ReactNode;
  /** The returns recorded this session, as the desktop's History tab lists them. */
  history: ReactNode;
  historyCount: number;
}) {
  const [tab, setTab] = useState<PhoneTab>("now");
  // Audit four #104: Everyone opens inside Away now, from its "more" row; no tab of its own.
  const [showEveryone, setShowEveryone] = useState(false);
  const [mode, setMode] = useState<"peek" | "plan">("peek");
  const byId = new Map(people.map((person) => [person.entry.admission.id, person]));
  const planVaries = showReturnWords(people);
  const leaving = [...leavingToday]
    .filter((record) => byId.has(record.admissionId))
    .sort((a, b) => (a.estimatedAt ?? Infinity) - (b.estimatedAt ?? Infinity));
  const leavingIds = new Set(leaving.map((record) => record.admissionId));
  const ready = readyIds.filter((id) => !leavingIds.has(id)).map((id) => byId.get(id)!);
  // Each person appears in one Needs you list only, and "more" counts everyone not shown above.
  const soon = people.filter(
    (person) =>
      !leavingIds.has(person.entry.admission.id) && person.offset !== null && person.offset >= 0 && person.offset <= 2,
  );
  const more = Math.max(0, people.length - leavingIds.size - ready.length - soon.length);
  const selected = selectedId ? byId.get(selectedId) : undefined;
  // A3-19: the sheet steps through the list the person was opened from. On Needs you that is its
  // own order (home today, then date passed, then due soon), so its first card reads 1/6, not
  // its place in everyone.
  const needsList = leaving
    .flatMap((record) => {
      const person = byId.get(record.admissionId);
      return person ? [person] : [];
    })
    .concat(ready, soon);
  const stepList = tab === "now" && selected && needsList.includes(selected) ? needsList : people;
  const index = selected ? stepList.indexOf(selected) : -1;

  const open = (id: string) => {
    setMode("peek");
    onSelect(id);
  };
  // Audit four #31: the kit pager steps through the list in view and wraps at the ends, as every
  // other list drawer does.
  const stepTo = (delta: -1 | 1) => {
    if (stepList.length < 2) return;
    const from = index < 0 ? (delta === 1 ? -1 : 0) : index;
    const next = stepList[(from + delta + stepList.length) % stepList.length];
    if (next) onSelect(next.entry.admission.id);
  };
  const close = () => {
    setMode("peek");
    onClose();
  };

  // The phone sheet keeps its 44px tap size around the kit pager's buttons.
  const stepButtons =
    stepList.length < 2 ? undefined : (
      <span className={styles.sheetNav}>
        <DrawerPager index={index} total={stepList.length} noun="person" onStep={stepTo} />
      </span>
    );

  return (
    <div className={styles.phone}>
      {hero}
      {/* Page tops (9 Nov 2026): My list, Everyone and Beds as the folder tabs under the hero. */}
      <FolderTabs
        label="Out of area views"
        value={tab}
        className={styles.phoneFolder}
        testId="ward-out-of-area-phone-tabs"
      >
        <Segmented<PhoneTab>
          label="Out of area view"
          className={folderTabClasses.switch}
          size="md"
          value={tab}
          onChange={setTab}
          items={[
            { id: "now", label: "Away now", count: people.length },
            { id: "history", label: "History", count: historyCount || undefined },
          ]}
        />
      </FolderTabs>

      {tab === "now" ? (
        <div className={styles.phonePanel} role="region" id="ward-out-of-area-phone-panel-now" aria-label="Away now">
          {leaving.length ? (
            <section className={styles.phoneSection} aria-label="Leaving today">
              <h2 className={styles.phoneSectionTitle}>
                <StatusGlyph tone="info" size={9} />
                Leaving today <span className={styles.count}>{leaving.length}</span>
              </h2>
              <ul className={styles.phoneList}>
                {leaving.map((record) => {
                  const person = byId.get(record.admissionId)!;
                  return (
                    <li key={record.admissionId}>
                      <button type="button" className={styles.phoneLeave} onClick={() => open(record.admissionId)}>
                        <span className={styles.phoneLeaveTime}>
                          {record.estimatedAt === undefined
                            ? DEPART_TIME_NOT_RECORDED
                            : formatInstantWithDay(record.estimatedAt, now)}
                        </span>
                        <span className={styles.two}>
                          <b>{person.name}</b>
                          <span>
                            {shortSiteName(record.homeHospital)} · {record.mode === "road" ? "Road" : "Flight"} ·{" "}
                            {record.provider ?? PROVIDER_NOT_RECORDED}
                          </span>
                        </span>
                        <StatusGlyph tone={record.receivingWardAgreed ? "success" : "neutral"} size={10} />
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          ) : null}
          {/* Audit three review: nobody away reads as the desktop's one empty line, with no empty heading. */}
          {people.length === 0 ? (
            // Gate r10 FIX 8: the same glyph card as History and the desktop's Away now.
            <div className={styles.noMatches} data-testid="ward-out-of-area-phone-needs-empty">
              <EmptyState
                icon={MapIcon}
                title={notBanded > 0 ? "Nobody is shown as far from home" : "Nobody is in a bed far from home"}
                meta={
                  <span data-testid="ward-out-of-area-phone-empty">
                    {notBanded > 0
                      ? `${notBanded} ${notBanded === 1 ? "person has" : "people have"} no travel time recorded.`
                      : "Every record has a travel time."}
                  </span>
                }
              />
            </div>
          ) : (
            <section className={styles.phoneSection} aria-label="Ready to go home">
              {/* Page tops (9 Nov 2026): the rows carry the amber dot; the heading does not repeat it. */}
              <h2 className={styles.phoneSectionTitle}>
                Ready to go home <span className={styles.count}>{ready.length}</span>
              </h2>
              {ready.length ? (
                <ul className={styles.phoneList}>
                  {ready.map((person, i) => (
                    <PersonCard
                      showPlan={planVaries}
                      key={person.entry.admission.id}
                      person={person}
                      withReason
                      first={i === 0}
                      selected={person.entry.admission.id === selectedId}
                      onOpen={() => open(person.entry.admission.id)}
                    />
                  ))}
                </ul>
              ) : (
                <p className={styles.emptyLine}>Nobody is past their discharge date</p>
              )}
            </section>
          )}
          {soon.length ? (
            <section className={styles.phoneSection} aria-label="Due in the next 2 days">
              <h2 className={styles.phoneSectionTitle}>
                Due in the next 2 days <span className={styles.count}>{soon.length}</span>
              </h2>
              <ul className={styles.phoneList}>
                {soon.map((person) => (
                  <PersonCard
                    showPlan={planVaries}
                    key={person.entry.admission.id}
                    person={person}
                    selected={person.entry.admission.id === selectedId}
                    onOpen={() => open(person.entry.admission.id)}
                  />
                ))}
              </ul>
            </section>
          ) : null}
          {/* A plain link to the rest: the grey cross it used to carry means "No plan" in the hero. */}
          {people.length > 0 && !showEveryone && !anyHighlight ? (
            <ShowMoreRow onClick={() => setShowEveryone(true)} controls="ward-out-of-area-phone-panel-everyone">
              <span aria-hidden="true">
                {more > 0 ? `${more} more away from home` : "Show everyone away from home"}
              </span>
              <SrOnly>
                {more > 0 ? `${more} more away from home, show everyone` : "Show everyone away from home"}
              </SrOnly>
            </ShowMoreRow>
          ) : null}
        </div>
      ) : null}

      {tab === "now" && (showEveryone || anyHighlight) ? (
        <div
          className={styles.phonePanel}
          role="region"
          id="ward-out-of-area-phone-panel-everyone"
          aria-label="Everyone"
        >
          <SearchField
            placeholder="Name, UMRN or ward"
            label="Highlight people by name, UMRN or ward"
            value={query}
            onValueChange={onQuery}
          />
          {anyHighlight ? (
            <p className={styles.hlLine}>
              <span aria-live="polite">
                <b className={styles.mono}>{highlightedCount}</b> synthetic records highlighted
              </span>
              <Button variant="ghost" size="sm" onClick={onClear}>
                Clear
              </Button>
            </p>
          ) : null}
          {people.length === 0 ? (
            <p className={styles.emptyLine} data-testid="ward-out-of-area-phone-empty">
              {emptyLine}
            </p>
          ) : null}
          <ul className={styles.phoneList} data-testid="ward-out-of-area-cards">
            {people.map((person) => (
              <PersonCard
                showPlan={planVaries}
                key={person.entry.admission.id}
                person={person}
                testId={`ward-out-of-area-card-${person.entry.admission.id}`}
                selected={person.entry.admission.id === selectedId}
                onOpen={() => open(person.entry.admission.id)}
              />
            ))}
          </ul>
        </div>
      ) : null}

      {tab === "now" ? (
        <div className={styles.phonePanel} role="region" id="ward-out-of-area-phone-panel-beds" aria-label="Beds">
          {shift}
          {beds}
        </div>
      ) : null}

      {tab === "history" ? (
        <div className={styles.phonePanel} role="region" id="ward-out-of-area-phone-panel-history" aria-label="History">
          {history}
        </div>
      ) : null}

      {toolNote ? (
        <p className={styles.phoneToast} role="status">
          {toolNote}
        </p>
      ) : null}

      {selected && mode === "peek" ? (
        <Sheet
          open
          onClose={close}
          title={selected.name}
          description={selected.umrn}
          mobilePlacement="bottom"
          headerActions={stepButtons}
          testId="ward-out-of-area-peek"
        >
          <div className={styles.peek}>
            <dl className={styles.peekGrid}>
              <div>
                <dt>Away</dt>
                <dd className={styles.mono}>{selected.daysLabel}</dd>
              </div>
              <div>
                <dt>Discharge</dt>
                <dd className={selected.offset !== null && selected.offset < 0 ? styles.inkWarning : undefined}>
                  {selected.offset !== null && selected.offset < 0 ? <StatusGlyph tone="warning" size={9} /> : null}
                  {dischargeShort(selected.offset)}
                </dd>
              </div>
              <div>
                <dt>Travel home</dt>
                <dd title={TRAVEL_BAND_LABELS[selected.entry.band]}>
                  <TravelIcon entry={selected.entry} />
                  {TRAVEL_SHORT[selected.entry.band]}
                </dd>
              </div>
              <div>
                <dt>Return</dt>
                <dd>
                  <StatusGlyph tone={STATUS_TONE[selected.status]} size={9} />
                  {RETURN_STATUS_SHORT[selected.status]}
                </dd>
              </div>
            </dl>
            <p className={styles.peekLine}>
              <Icon icon={BedSingle} size={14} />
              <span className={styles.truncate}>
                <b>{selected.entry.unit.name}</b> · {shortSiteName(selected.entry.unit.siteCode)}
              </span>
            </p>
            <p className={styles.peekLine}>
              <Icon icon={House} size={14} />
              <span className={styles.truncate}>
                Home region <b>{selected.entry.admission.homeRegion}</b>
              </span>
            </p>
            {selected.entry.admission.blockReason ? (
              <p className={cx(styles.peekLine, styles.inkWarning)}>
                <StatusGlyph tone="warning" size={9} />
                <span className={styles.truncate}>{selected.entry.admission.blockReason}</span>
              </p>
            ) : null}
            {selected.reviewPassed ? (
              <p className={cx(styles.peekLine, styles.inkWarning)}>
                <StatusGlyph tone="warning" size={9} />
                <span>{selected.reviewPassed}</span>
              </p>
            ) : null}
            <p className={cx(styles.whoStrip, styles.peekWho)}>
              <StatusGlyph tone="neutral" size={9} />
              <b>{selected.who.who}</b>
              <span>{selected.who.what}</span>
            </p>
            <div className={styles.peekActs}>
              <Button variant="pri" icon={Route} onClick={() => setMode("plan")}>
                {selected.record ? "Open recorded return" : selected.started ? "Continue return plan" : "Plan return"}
              </Button>
            </div>
          </div>
        </Sheet>
      ) : null}

      {selected && mode === "plan" ? (
        <Sheet
          open
          onClose={close}
          title={selected.name}
          description={`Return plan · ${selected.umrn}`}
          mobilePlacement="fullscreen"
          headerLeading={
            <Button
              variant="ghost"
              iconOnly
              icon={ChevronLeft}
              aria-label="Back to summary"
              onClick={() => setMode("peek")}
            />
          }
          headerActions={stepButtons}
          bodyClassName={styles.planSheetBody}
          testId="ward-out-of-area-phone-plan"
        >
          <div className={styles.planSheet} data-testid="ward-out-of-area-subject">
            {renderPlan(selected.entry)}
          </div>
        </Sheet>
      ) : null}
    </div>
  );
}
