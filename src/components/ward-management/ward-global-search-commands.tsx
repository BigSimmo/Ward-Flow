"use client";
import type { WardGlobalSearchProps } from "./ward-global-search";
import { ignoreUnavailableActivation } from "@/components/primitive-recipes/ignore-unavailable-activation";
import styles from "./ward-global-search.module.css";
import { WARD_REFERRAL_INTAKE_HREF } from "./ward-nav";
type DeskRole = "coordinator" | "ward" | "ed" | "officer";
export function WardSearchCommands({
  demoOff,
  demoOffId,
  demoOffText,
  resultsCurrent,
  canRunAction,
  canOpenHref,
  onAdvanceClock,
  onSwitchDesk,
  onHandover,
  shortcutsExpanded,
  onToggleShortcuts,
  savedHere = null,
  onToggleSaveView,
}: {
  demoOff: boolean;
  demoOffId: string;
  demoOffText: string;
  resultsCurrent: boolean;
  canRunAction: NonNullable<WardGlobalSearchProps["canRunAction"]>;
  canOpenHref: NonNullable<WardGlobalSearchProps["canOpenHref"]>;
  /** Absent in shared mode (D-150): the signed-in site runs on real Perth time. */
  onAdvanceClock?: () => void;
  onSwitchDesk: (role: DeskRole, href: string) => void;
  onHandover: () => void;
  shortcutsExpanded: boolean;
  onToggleShortcuts: () => void;
  /** Whether this screen is in My views; null when this screen cannot be saved (feature 45). */
  savedHere?: boolean | null;
  onToggleSaveView?: () => void;
}) {
  return (
    <div
      role="group"
      aria-label="Quick commands"
      className={styles.quickCommands}
      data-testid="ward-global-search-quick-commands"
    >
      <span className={styles.group} data-testid="ward-global-search-group-commands">
        <span>Quick commands</span>
      </span>
      {demoOff ? (
        <p id={demoOffId} className={styles.commandNote} data-testid="ward-global-search-demo-off">
          {demoOffText}
        </p>
      ) : null}
      <div className={styles.commandList}>
        {canRunAction("advance-clock") && onAdvanceClock ? (
          <button
            type="button"
            className={styles.commandBtn}
            aria-disabled={!resultsCurrent || demoOff}
            aria-describedby={demoOff ? demoOffId : undefined}
            data-testid="ward-global-search-cmd-advance-clock"
            onClick={!resultsCurrent || demoOff ? ignoreUnavailableActivation : onAdvanceClock}
          >
            <span className={styles.commandLabel}>Advance demo clock</span>
            <kbd className={styles.hintKbd}>+15m</kbd>
          </button>
        ) : null}
        {canOpenHref("/bedchart") ? (
          <button
            type="button"
            className={styles.commandBtn}
            disabled={!resultsCurrent}
            data-testid="ward-global-search-cmd-desk-coordinator"
            onClick={() => onSwitchDesk("coordinator", "/bedchart")}
          >
            <span className={styles.commandLabel}>Switch to Coordinator desk</span>
            <kbd className={styles.hintKbd}>Coordinator</kbd>
          </button>
        ) : null}
        {canOpenHref("/bedchart/wards") ? (
          <button
            type="button"
            className={styles.commandBtn}
            disabled={!resultsCurrent}
            data-testid="ward-global-search-cmd-desk-ward"
            onClick={() => onSwitchDesk("ward", "/bedchart/wards")}
          >
            <span className={styles.commandLabel}>Switch to Ward desk</span>
            <kbd className={styles.hintKbd}>Ward</kbd>
          </button>
        ) : null}
        {canOpenHref("/bedchart/ed") ? (
          <button
            type="button"
            className={styles.commandBtn}
            disabled={!resultsCurrent}
            data-testid="ward-global-search-cmd-desk-ed"
            onClick={() => onSwitchDesk("ed", "/bedchart/ed")}
          >
            <span className={styles.commandLabel}>Switch to ED desk</span>
            <kbd className={styles.hintKbd}>ED</kbd>
          </button>
        ) : null}
        {canOpenHref("/bedchart/transport/officer") ? (
          <button
            type="button"
            className={styles.commandBtn}
            disabled={!resultsCurrent}
            data-testid="ward-global-search-cmd-desk-officer"
            onClick={() => onSwitchDesk("officer", "/bedchart/transport/officer")}
          >
            <span className={styles.commandLabel}>Switch to Transport desk</span>
            <kbd className={styles.hintKbd}>Transport</kbd>
          </button>
        ) : null}
        {canOpenHref("/bedchart/handover") ? (
          <button
            type="button"
            className={styles.commandBtn}
            disabled={!resultsCurrent}
            data-testid="ward-global-search-cmd-handover"
            onClick={onHandover}
          >
            <span className={styles.commandLabel}>Open Handover sheet</span>
            <kbd className={styles.hintKbd}>/handover</kbd>
          </button>
        ) : null}
        {savedHere !== null && onToggleSaveView ? (
          <button
            type="button"
            className={styles.commandBtn}
            disabled={!resultsCurrent}
            aria-pressed={savedHere}
            aria-label="Save this screen and its filters to My views"
            data-testid="ward-global-search-cmd-save-view"
            onClick={onToggleSaveView}
          >
            {/* One name; aria-pressed says whether it is saved, and pressing again removes it. */}
            <span className={styles.commandLabel}>Save this screen and its filters to My views</span>
            <kbd className={styles.hintKbd}>{savedHere ? "Saved" : "Save"}</kbd>
          </button>
        ) : null}
        <button
          type="button"
          className={styles.commandBtn}
          disabled={!resultsCurrent}
          aria-expanded={shortcutsExpanded}
          data-testid="ward-global-search-cmd-shortcuts"
          onClick={onToggleShortcuts}
        >
          <span className={styles.commandLabel}>Keyboard shortcuts</span>
          <kbd className={styles.hintKbd}>?</kbd>
        </button>
      </div>
      {shortcutsExpanded ? (
        <div
          className={styles.shortcutsSheet}
          role="region"
          aria-label="Keyboard shortcuts"
          data-testid="ward-global-search-shortcuts-sheet"
        >
          <span className={styles.shortcutRow}>
            <span>Global search &amp; commands</span>
            <span>
              <kbd className={styles.hintKbd}>Ctrl+K</kbd> <kbd className={styles.hintKbd}>/</kbd>
            </span>
          </span>
          {canRunAction("new-referral") && canOpenHref(WARD_REFERRAL_INTAKE_HREF) ? (
            <span className={styles.shortcutRow}>
              <span>New referral</span>
              <kbd className={styles.hintKbd}>Shift+R</kbd>
            </span>
          ) : null}
          <span className={styles.shortcutRow}>
            <span>Alerts drawer</span>
            <kbd className={styles.hintKbd}>Shift+T</kbd>
          </span>
          <span className={styles.shortcutRow}>
            <span>Activity drawer</span>
            <kbd className={styles.hintKbd}>Shift+A</kbd>
          </span>
          <span className={styles.shortcutRow}>
            <span>Toggle navigation rail</span>
            <kbd className={styles.hintKbd}>[</kbd>
          </span>
          <span className={styles.shortcutRow}>
            <span>Go to a page (Home, ED, Waiting, Wards…)</span>
            <kbd className={styles.hintKbd}>G, then H, E, W, B</kbd>
          </span>
          <span className={styles.shortcutRow}>
            <span>Dismiss / clear</span>
            <kbd className={styles.hintKbd}>Esc</kbd>
          </span>
        </div>
      ) : null}
    </div>
  );
}
