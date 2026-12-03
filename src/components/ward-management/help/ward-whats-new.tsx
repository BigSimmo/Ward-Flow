"use client";

import { useEffect, useState, useSyncExternalStore } from "react";

import { OverlayPortal } from "@/components/wf";

import { readWardAccessSnapshot } from "@/components/ward-management/shell/ward-access-store";

import { openWardHelp } from "./ward-help-events";
import { useCornerCardEscape } from "./use-corner-card-escape";
import styles from "./ward-whats-new.module.css";

/**
 * WHAT'S NEW (Josh, 24 and 25 Oct 2026): a short note after each daily release, shown once per
 * device for the changes it has not seen, and gone once closed. Help keeps the full recent list. A
 * device that has never had the tour gets the tour instead, and the tour's start marks every change
 * read (`TOUR_AUTO_STARTED_EVENT`), so nobody sees both on their first visit.
 *
 * Each change is its own file in `whats-new/`, so parallel pull requests never edit the same lines
 * (Josh, 4 Nov 2026). A pull request that changes something staff will see adds one file,
 * `whats-new/<YYYY-MM-DD-short-slug>.json`, holding `{ "line": "One plain sentence." }`.
 * `scripts/ward-flow/whats-new-list.mjs` combines the files from the last 6 months, and the build inlines
 * the result here as `__WARD_WHATS_NEW__`. The live site only moves at the daily release, so the note
 * appears the morning after the merge, and the release workflow copies the new lines into its
 * GitHub release notes. Lines describe merged, visible changes only. The stored value is the list of
 * ids this device has seen (older devices stored only the newest id, still read below).
 */
export type WhatsNewEntry = {
  readonly id: string;
  readonly date: string;
  readonly line: string;
  /** D-331: the change alters how people work, so the note lists it first and marks it. */
  readonly workflow?: true;
  /** D-331: the desks (access roles) the change is for; absent means every desk. */
  readonly desks?: readonly string[];
};

/** Desks that see every line, whatever desks it names: they direct the others. */
const SEES_EVERY_DESK: ReadonlySet<string> = new Set(["coordinator", "admin"]);

/** Whether a desk sees this line: lines naming no desk are for all, and coordinators see all. */
export function whatsNewForDesk(entry: WhatsNewEntry, desk: string | undefined): boolean {
  return desk === undefined || entry.desks === undefined || SEES_EVERY_DESK.has(desk) || entry.desks.includes(desk);
}

// Inlined by the build and the tests (`next.config.ts`, `vitest.config.mts`) as a JSON string.
declare const __WARD_WHATS_NEW__: string | undefined;

/** Oldest first: the last 6 months of entry files, by date and then id. Empty where nothing inlined it. */
export const WHATS_NEW: readonly WhatsNewEntry[] =
  typeof __WARD_WHATS_NEW__ === "string" ? (JSON.parse(__WARD_WHATS_NEW__) as WhatsNewEntry[]) : [];

/** The most the corner card lists; Help lists the rest. */
export const WHATS_NEW_CARD_LIMIT = 4;

export const WHATS_NEW_STORAGE_KEY = "ward_flow_choice_whats_new_seen";
// The same key and event as `ward-tour-auto-start.tsx`, written out so this note does not load the tour.
const TOUR_AUTO_DONE_STORAGE_KEY = "ward_flow_choice_tour_auto_done";
export const TOUR_AUTO_STARTED_EVENT = "ward-flow-tour-auto-started";

/** The ids a stored value marks seen: a JSON list, or null for a value older devices wrote. */
function seenIds(seen: string | null): ReadonlySet<string> | null {
  if (seen === null || !seen.startsWith("[")) return null;
  try {
    const ids: unknown = JSON.parse(seen);
    return new Set(Array.isArray(ids) ? ids.filter((id): id is string => typeof id === "string") : []);
  } catch {
    return new Set();
  }
}

/**
 * The one-file list's order before 4 Nov 2026, when a device stored only the newest id it had seen.
 * Such a value marks that id and every one before it here seen, so moving to sorted entry files
 * neither repeats a closed line nor hides an unread one.
 */
export const LEGACY_ORDER = [
  "2026-10-31-role-names-hidden-names",
  "2026-11-01-ed-handover-table",
  "2026-11-01-alerts-redesign",
  "2026-11-01-design-audit-tidy",
  "2026-11-02-one-page-per-clinic",
  "2026-11-02-downtime-one-table",
  "2026-11-02-prelaunch-wording",
  "2026-11-02-help-show-me-around",
  "2026-11-03-tools-overhaul",
  "2026-11-03-save-and-safety-fixes",
  "2026-11-03-reminders-in-alerts",
  "2026-11-03-one-page-scroll",
  "2026-11-03-home-flow",
  "2026-11-03-report-data-correctness",
  "2026-11-03-coordinator-quick-actions",
  "2026-11-03-dropdowns-tips-dots",
  "2026-11-03-waiting-and-all-eds",
  "2026-11-03-integrity-save-confirmation",
  "2026-11-03-journey-recovery",
  "2026-11-03-one-alerts-switch",
  "2026-11-03-simpler-new-referral",
];

/**
 * The changes a device has not seen, newest first. The stored value lists the ids seen, so a change
 * that sorts among older ones still shows. A value older devices stored is the newest id they saw:
 * that id and everything before it in the old order (or, for an id not in it, in `list`) are seen. A
 * device that has seen none gets the newest few, as does one whose stored id has since left the list.
 */
export function unseenWhatsNew(
  seen: string | null,
  list: readonly WhatsNewEntry[] = WHATS_NEW,
  desk?: string,
): WhatsNewEntry[] {
  let ids = seenIds(seen);
  let at = -1;
  if (ids === null && seen !== null) {
    const legacy = LEGACY_ORDER.indexOf(seen);
    if (legacy >= 0) ids = new Set(LEGACY_ORDER.slice(0, legacy + 1));
    else at = list.findIndex((entry) => entry.id === seen);
  }
  return (
    list
      .slice(at + 1)
      .filter((entry) => !ids?.has(entry.id) && whatsNewForDesk(entry, desk))
      .toReversed()
      // D-331: changes to how people work come first, each group still newest first.
      .toSorted((a, b) => Number(Boolean(b.workflow)) - Number(Boolean(a.workflow)))
      .slice(0, WHATS_NEW_CARD_LIMIT)
  );
}

/** Fired when changes are marked read, so a signed-in account can remember them too. */
export const WHATS_NEW_SEEN_EVENT = "ward-flow-whats-new-seen";

/**
 * Every id a stored value marks read, as a list: a JSON list as it is, and a value older devices
 * wrote as that id and everything before it in the old order.
 */
export function whatsNewSeenIds(seen: string | null, list: readonly WhatsNewEntry[] = WHATS_NEW): string[] {
  const ids = seenIds(seen);
  if (ids !== null || seen === null) return [...(ids ?? [])];
  const legacy = LEGACY_ORDER.indexOf(seen);
  if (legacy >= 0) return LEGACY_ORDER.slice(0, legacy + 1);
  const at = list.findIndex((entry) => entry.id === seen);
  return list.slice(0, at + 1).map((entry) => entry.id);
}

/** How many read ids a device keeps. */
export const WHATS_NEW_SEEN_LIMIT = 200;

/**
 * The read ids to store, capped: older history first, then the current changes oldest to newest,
 * keeping the last ones, so the cap drops the oldest ids and never a change the note would show again.
 */
export function cappedWhatsNewSeen(
  ids: readonly string[],
  held: readonly string[],
  list: readonly WhatsNewEntry[] = WHATS_NEW,
): string[] {
  const position = new Map(list.map((entry, index) => [entry.id, index]));
  const all = [...new Set([...ids, ...held])];
  const current = all.filter((id) => position.has(id)).sort((a, b) => (position.get(a) ?? 0) - (position.get(b) ?? 0));
  const older = all.filter((id) => !position.has(id));
  return [...older, ...current].slice(-WHATS_NEW_SEEN_LIMIT);
}

/** Adds `ids` to the changes read on this device (all current ones when none are named). */
export function markWhatsNewSeen(
  ids: readonly string[] = WHATS_NEW.map((entry) => entry.id),
  fromAccount = false,
): void {
  if (ids.length === 0) return;
  // The note shown this visit stays until what it shows is read: an account reply naming only older
  // changes must not close a note about newer ones.
  const named = new Set(ids);
  if (shownThisVisit?.every((entry) => named.has(entry.id))) shownThisVisit = null;
  try {
    const held = whatsNewSeenIds(window.localStorage.getItem(WHATS_NEW_STORAGE_KEY));
    window.localStorage.setItem(WHATS_NEW_STORAGE_KEY, JSON.stringify(cappedWhatsNewSeen(ids, held)));
  } catch {
    // Without storage the note never shows (see `readUnseen`), so there is nothing to record.
    return;
  }
  window.dispatchEvent(new CustomEvent(WHATS_NEW_SEEN_EVENT, { detail: { fromAccount } }));
}

const NONE: readonly WhatsNewEntry[] = [];
/** The note as first shown on this visit, kept until it is closed (WF-25: show once). */
let shownThisVisit: readonly WhatsNewEntry[] | null = null;

/**
 * Records the shown changes as seen without closing the note, so it stays for this visit but a
 * reload or another tab never shows it again.
 */
function recordWhatsNewShown(entries: readonly WhatsNewEntry[]): void {
  shownThisVisit = entries;
  try {
    const held = whatsNewSeenIds(window.localStorage.getItem(WHATS_NEW_STORAGE_KEY));
    // Every current change, as Got it records, so the older ones the card had no room for do not
    // bring it back on the next page.
    const ids = WHATS_NEW.map((entry) => entry.id);
    window.localStorage.setItem(WHATS_NEW_STORAGE_KEY, JSON.stringify(cappedWhatsNewSeen(ids, held)));
  } catch {
    // Unreadable storage shows nothing anyway.
    return;
  }
  // So a signed-in account remembers them too, even if the note is left without Got it.
  window.dispatchEvent(new CustomEvent(WHATS_NEW_SEEN_EVENT, { detail: { fromAccount: false } }));
}
let cached: { key: string; value: readonly WhatsNewEntry[] } = { key: "", value: NONE };

/**
 * Only on a device that has had the tour. Unreadable storage shows nothing. The result is kept so
 * repeated reads return the same list, as `useSyncExternalStore` needs.
 */
function readUnseen(): readonly WhatsNewEntry[] {
  if (shownThisVisit) return shownThisVisit;
  try {
    const storage = window.localStorage;
    if (storage.getItem(TOUR_AUTO_DONE_STORAGE_KEY) === null) return NONE;
    const seen = storage.getItem(WHATS_NEW_STORAGE_KEY);
    const desk = readWardAccessSnapshot().access.role;
    const key = `seen:${seen}:${desk}`;
    if (cached.key !== key) cached = { key, value: unseenWhatsNew(seen, WHATS_NEW, desk) };
    return cached.value;
  } catch {
    return NONE;
  }
}

// Changes read on another of this account's devices close the note here too.
const subscribeSeen = (onChange: () => void) => {
  window.addEventListener(WHATS_NEW_SEEN_EVENT, onChange);
  return () => window.removeEventListener(WHATS_NEW_SEEN_EVENT, onChange);
};
const readNone = () => NONE;

const MODAL_SELECTOR = '[role="dialog"][aria-modal="true"], [role="alertdialog"][aria-modal="true"], dialog[open]';

/** Whether a modal dialog or drawer is on screen, watched only while the note would show. */
function useModalOpen(watch: boolean): boolean {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!watch || typeof MutationObserver === "undefined") return;
    const check = () => setOpen(document.querySelector(MODAL_SELECTOR) !== null);
    check();
    const observer = new MutationObserver(check);
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["open", "aria-modal"],
    });
    return () => observer.disconnect();
  }, [watch]);
  return watch && open;
}

/**
 * The note itself: a small card in the corner, never a dialog, so it blocks nothing on screen. It is
 * portalled out of the header, whose backdrop filter would otherwise pin a fixed card to the header.
 * It sits in the lowest overlay layer, so any drawer, dialog or toast opens over it and keeps its
 * buttons clickable (P004, 27 Oct 2026); the toast layer had put it above all of them.
 */
export function WardWhatsNew() {
  // Read once from the device; the server and hydration read "nothing new".
  const unseen = useSyncExternalStore(subscribeSeen, readUnseen, readNone);
  const [closed, setClosed] = useState(false);
  useEffect(() => {
    const markAll = () => markWhatsNewSeen();
    window.addEventListener(TOUR_AUTO_STARTED_EVENT, markAll);
    return () => window.removeEventListener(TOUR_AUTO_STARTED_EVENT, markAll);
  }, []);
  const close = () => {
    markWhatsNewSeen();
    setClosed(true);
  };
  // WF-25 (live test, 4 Nov 2026): the note shows once. It is recorded as seen when it first shows,
  // so a reload or the next page never brings it back, and it steps aside while a dialog or drawer
  // is open so it never covers that dialog's Send or Cancel.
  const showing = unseen.length > 0 && !closed;
  // Declared before the record below, so a remount (Strict Mode) records the visit again.
  useEffect(
    () => () => {
      shownThisVisit = null;
    },
    [],
  );
  const modalOpen = useModalOpen(showing);
  // Recorded only once the note is on screen: a dialog opened before this loaded hides it, and the
  // watcher above has not looked yet on the first render, so the page is checked here too.
  useEffect(() => {
    if (showing && !modalOpen && document.querySelector(MODAL_SELECTOR) === null) recordWhatsNewShown(unseen);
  }, [showing, modalOpen, unseen]);
  // Escape is "Got it", only while the note is on screen, so closing a dialog never closes it too.
  useCornerCardEscape(showing && !modalOpen, close);
  if (unseen.length === 0 || closed || modalOpen) return null;
  return (
    <OverlayPortal layer="overlay" name="ward-whats-new">
      <section className={styles.card} aria-labelledby="ward-whats-new-title" data-testid="ward-whats-new">
        <h2 id="ward-whats-new-title" className={styles.title}>
          What&apos;s new
        </h2>
        <ul className={styles.list}>
          {unseen.map((entry) => (
            <li key={entry.id}>
              {entry.workflow ? <strong className={styles.workflow}>Changes how you work. </strong> : null}
              {entry.line}
            </li>
          ))}
        </ul>
        <div className={styles.buttons}>
          <button
            type="button"
            className={styles.primary}
            onClick={() => {
              close();
              openWardHelp("new");
            }}
          >
            See all in Help
          </button>
          <button type="button" className={styles.secondary} onClick={close} data-testid="ward-whats-new-close">
            Got it
          </button>
        </div>
      </section>
    </OverlayPortal>
  );
}
