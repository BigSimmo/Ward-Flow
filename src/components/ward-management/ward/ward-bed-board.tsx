"use client";

import { LayoutGrid, List } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";

import { useEffectiveWardAccess } from "@/components/ward-management/shell/ward-access-store";
import { useWardSharedSave } from "@/components/ward-management/shell/ward-shared-save-context";
import type { Unit } from "@/components/ward-management/ward-model";
import { Card, CardHead, DisabledReason, StatusGlyph, buttonClass, cx, useIsPhone, durMinutes } from "@/components/wf";

import { usePatientNameDisplay } from "@/components/ward-management/ward-discreet-names";

import {
  boardReadyCounts,
  boardBedFits,
  bedNumberLabel,
  fitReason,
  placeQuestion,
  BOARD_RESTING_SAY,
  type BoardPick,
  lookAlikeKeys,
  nameParts,
} from "./ward-bed-board-logic";
import { BED_BOARD_CHIP_WAIT_WARNING_MINUTES } from "../ward-operational-defaults";
import { bedGlyphTone, leaveStateWord, stayWord, type BedItem } from "./ward-bed-tone";
import { isLeavingToday } from "@/components/ward-management/ward-releases-expected-to-free";
import { useOptionalWardFlowSelect } from "@/components/ward-management/ward-flow-provider";
import { morningDischargeCounts, notDueTodayWords } from "../ward-morning-discharges";
import { CriteriaLedTag } from "./ward-criteria-led-tag";
import { useRovingTileGrid } from "./use-roving-tile-grid";
import styles from "./ward-bed-board.module.css";

/** Shown in place of the pick control when a bed manager looks at the board. */
const BED_MANAGER_CANNOT_PLACE = "The ward or the coordinator places a patient";

/** One referral waiting for this ward's answer that the board can place in a bed. */
export type WaitingReferral = {
  /**
   * v10 pass 3: "movement" is a person the coordinator referred to this ward (placed with
   * `ACCEPT_IN_PRINCIPLE` and a bed number); absent is a referral sent straight to the ward.
   */
  kind?: "referral" | "movement";
  accepted?: boolean;
  /** P-611: an ED, ambulance or community referral, pulled through the Pull the bed sheet. */
  startsJourney?: boolean;
  /** PJ-02 and REG-29: the bed already named or held for an accepted person, not yet pulled. */
  heldBed?: number;
  id: string;
  name: string;
  /** For Discreet names on phone (A2-20): initials plus UMRN in place of the name. */
  umrn?: string;
  /** "F", "M" or "Not recorded". */
  sex: string;
  waitedMinutes: number;
  /** N-09: the clock `waitedMinutes` counts from, when no referral time is recorded. */
  waitClock?: "since the request";
  secureBedNeeded: boolean;
  /** Set when this route cannot accept it (for example a transfer the coordinator accepts). */
  blockedReason?: string;
};

export type WardBedBoardProps = {
  unit: Unit;
  beds: readonly BedItem[];
  isMixed: boolean;
  waiting: readonly WaitingReferral[];
  picked: BoardPick | null;
  onPick: (pick: BoardPick | null) => void;
  /** The board's live sentence: what was picked, placed, refused or undone. */
  say: string;
  onBedPress: (bed: BedItem) => void;
  /** The bed placed last, which plays the place animation once. */
  placedBed: number | null;
  /** Find bed or person: matching beds stay lit, the rest dim. */
  query: string;
  onOpenList: () => void;
};

/** Mixed wards draw their locked beds and open beds as two pods across a corridor. */
function podsOf(beds: readonly BedItem[], unit: Unit, isMixed: boolean) {
  if (!isMixed) return [{ id: "all", name: "All beds", rule: unit.cohort, beds }];
  return [
    { id: "locked", name: "Locked beds", rule: "Locked", beds: beds.filter((bed) => bed.designation === "Locked") },
    { id: "open", name: "Open beds", rule: "Open", beds: beds.filter((bed) => bed.designation !== "Locked") },
  ];
}

function surname(name: string | undefined): string {
  if (!name) return "Not recorded";
  return nameParts(name)?.last ?? name.trim();
}

/**
 * U1 (site review, 12 Oct 2026), D-83 (Josh, 26 Oct 2026; fresh audit FA-W-9): an occupied bed reads
 * surname first, then the given name. Both show in full and wrap onto a second line when long (Josh,
 * 6 Nov 2026), so eight Ferrowmoor beds in move mode read "Ferrowmoor, Elena" and "Ferrowmoor, Iris"
 * and stay distinguishable beside their bed numbers.
 */
function occupantParts(
  name: string | undefined,
  umrn?: string | null,
  collidingPairs?: ReadonlySet<string>,
): { surname: string; given: string } | null {
  if (!name) return null;
  const split = nameParts(name);
  if (split === null) return null;
  const { last, given } = split;
  if (collidingPairs?.has(`${last.toLowerCase()}|${given.toLowerCase()}`)) {
    const umrnTail = umrn ? ` · ${umrn.slice(-2)}` : "";
    return { surname: last, given: `${given}${umrnTail}` };
  }
  return { surname: last, given };
}

function CellWord({ bed, collidingPairs }: { bed: BedItem; collidingPairs?: ReadonlySet<string> }) {
  const occupant =
    bed.status === "ready" || bed.status === "closed" || bed.status === "incoming"
      ? null
      : occupantParts(bed.patientAlias, bed.umrn, collidingPairs);
  // An empty bed's word ("Making ready") wraps rather than cuts, as a name does.
  if (occupant === null) return <span className={styles.cellWord}>{cellWord(bed)}</span>;
  return <CellName surname={occupant.surname} given={occupant.given} />;
}

/**
 * Surname, then the given name on its own line (D-83, WH8). Both show in full and wrap inside the
 * cell rather than cut (Josh, 6 Nov 2026: names in full everywhere, TV included), so the visible
 * words always match the accessible name (axe 4.14 label-content-name-mismatch).
 */
function CellName({ surname, given }: { surname: string; given: string }) {
  const shrinkRef = useLongWordShrink(surname);
  return (
    <span className={styles.cellName}>
      <span ref={shrinkRef} className={styles.cellWord}>
        {surname}
      </span>{" "}
      <span className={styles.cellInitial}>
        <span className={styles.srComma}>, </span>
        {given}
      </span>
    </span>
  );
}

/**
 * Audit three review: a surname whose longest word would not fit the tile at its own size drops one
 * size step (data-shrink, CSS), so it does not break mid-word and still shows in full, no ellipsis.
 * The word is measured at the base size against the tile's content width, again as the tile resizes.
 */
function useLongWordShrink(text: string) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const el = ref.current;
    const cell = el?.closest(`.${CSS.escape(styles.cell)}`);
    const ctx = typeof document === "undefined" ? null : document.createElement("canvas").getContext("2d");
    if (!el || !cell || !ctx || typeof ResizeObserver === "undefined") return;
    const longest = text.split(/\s+/).reduce((a, b) => (b.length > a.length ? b : a), "");
    let basePx = 0;
    const check = () => {
      const font = getComputedStyle(el);
      if (!el.dataset.shrink) basePx = parseFloat(font.fontSize);
      if (!basePx) return;
      const box = getComputedStyle(cell);
      const room = cell.clientWidth - parseFloat(box.paddingLeft) - parseFloat(box.paddingRight);
      ctx.font = `${font.fontWeight} ${basePx}px ${font.fontFamily}`;
      if (ctx.measureText(longest).width > room) el.dataset.shrink = "true";
      else delete el.dataset.shrink;
    };
    check();
    // Final r10 F8: measure again once the web font lands (a fallback face is narrower).
    let live = true;
    void document.fonts?.ready.then(() => {
      if (live) check();
    });
    const observer = new ResizeObserver(check);
    observer.observe(cell);
    return () => {
      live = false;
      observer.disconnect();
    };
  }, [text]);
  return ref;
}

/** Audit 1, Josh 20 Oct (CS-16), D-83: a pulled bed names the surname and the given name, as an occupied bed does. */
export function cellWord(bed: BedItem): string {
  if (bed.status === "ready" && !bed.heldFor && bed.preparing) return "Making ready";
  if (bed.status === "ready") {
    if (!bed.heldFor) return "Ready";
    const held = occupantParts(bed.heldFor);
    const word = bed.heldNotPulled ? "Held" : "Pulled";
    return held ? `${word}, ${held.surname}, ${held.given}` : `${word}, ${surname(bed.heldFor)}`;
  }
  if (bed.status === "closed") return "Closed";
  if (bed.status === "incoming") {
    const pulled = occupantParts(bed.patientAlias);
    return pulled ? `Pulled, ${pulled.surname}, ${pulled.given}` : "Pulled";
  }
  return surname(bed.patientAlias);
}

/** The quiet line under a bed's name: its state in a word, and days in bed for a stay. */
function cellSub(bed: BedItem): string {
  if (bed.status === "ready")
    return bed.heldFor
      ? bed.heldLegalChanged
        ? "Legal status changed"
        : bed.heldNotPulled
          ? "Not yet pulled"
          : "Not yet arrived"
      : bed.preparing
        ? "Not offered yet"
        : "Ready to place";
  if (bed.status === "closed") return "Not offered";
  if (bed.status === "incoming") return "Not yet arrived";
  if (bed.status === "occupied" && bed.inUse) return bed.inUse.title;
  const days = stayWord(bed);
  // Live ward desk review (20 Dec 2026): past the typed return time, as Tools > Due back says.
  if (bed.status === "leave") {
    const word = leaveStateWord(bed);
    return word === "On leave" && days ? `${word} · ${days}` : word;
  }
  return days ?? "In bed";
}

function cellLabel(
  bed: BedItem,
  fits: boolean,
  nameFor: (name: string, umrn: string | undefined | null) => string,
  shownSub: string,
  collidingPairs?: ReadonlySet<string>,
): string {
  // A2-20: the accessible name follows Discreet names. Codex on #551: it uses the cell's Ready and
  // Pulled words too, so a pulled bed is never announced as free.
  // axe 4.14 (label-content-name-mismatch): the name holds the cell's visible words in the order
  // shown (number, short tag, name or state word, then the quiet line or the fit reason), and the
  // spoken extras (the full criteria led phrase, "fits") come after them.
  const alias = bed.patientAlias === undefined ? undefined : nameFor(bed.patientAlias, bed.umrn);
  const occupant =
    bed.status === "ready" || bed.status === "closed" || bed.status === "incoming"
      ? null
      : occupantParts(alias, bed.umrn, collidingPairs);
  const word =
    bed.status === "ready" || bed.status === "closed" || bed.status === "incoming"
      ? cellWord(bed)
      : occupant
        ? `${occupant.surname}, ${occupant.given}`
        : alias
          ? surname(alias)
          : "occupant not recorded";
  const chip = bed.criteriaLedChip;
  // D-64: the cell shows the short criteria led discharge tag, and the full phrase is spoken and in the tooltip.
  const extras = [chip?.phrase, fits ? "fits" : undefined].filter(Boolean);
  return `Bed ${bedNumberLabel(bed.bedNumber)}${chip ? `, ${chip.short}` : ""}, ${word}, ${shownSub}${extras.length ? `, ${extras.join(", ")}` : ""}`;
}

function matchesQuery(bed: BedItem, query: string): boolean {
  const needle = query.trim().toLowerCase();
  if (needle === "") return true;
  return [bedNumberLabel(bed.bedNumber), bed.bedLabel, bed.patientAlias ?? "", bed.umrn ?? "", bed.statusText]
    .join(" ")
    .toLowerCase()
    .includes(needle);
}

/**
 * Ward page, Bed board (v10 build guide "Bed board tab: pods, corridor and one cell per bed, with
 * pick up and place"). Controlled: the ward screen holds what is picked up and dispatches the
 * placement, so the bed panel's "Move to another bed" can pick up from outside the board.
 *
 * WH8 (Josh, 3 Nov 2026): choose the person, the beds that fit light up with a short reason, choose a
 * bed, then one confirm sends it. On a desktop a waiting person can also
 * be dragged onto a lit bed, which asks the same confirm.
 */
export function WardBedBoard({
  unit,
  beds,
  isMixed,
  waiting,
  picked,
  onPick,
  say,
  onBedPress,
  placedBed,
  query,
  onOpenList,
}: WardBedBoardProps) {
  const isPhone = useIsPhone();
  const flow = useOptionalWardFlowSelect("bedReleases", "now");
  const nameFor = usePatientNameDisplay();
  // D-151: a bed a save waiting on this page will change says so on its tile, as in the bed list.
  const waitingList = useWardSharedSave()?.waitingBeds;
  const waitingBeds = useMemo(() => new Set(waitingList ?? []), [waitingList]);
  const pods = podsOf(beds, unit, isMixed);
  const collidingPairs = lookAlikeKeys(beds);
  // Audit 24-4 NA2-09 (Josh, 24 Oct 2026): the ward's own ready figure (beds being made ready
  // inside it), with the same "still being made ready" note as every other ready figure. One rule
  // for the header and every pod (`boardReadyCounts`), read from the tiles so a placement shows.
  // Read by property, so the ready-figure guard sees the qualifier is stated (beside Ready below).
  const readyCounts = boardReadyCounts(beds);
  const free = readyCounts.ready;
  const beingMadeReady = readyCounts.beingMadeReady;
  // N-03 (26 Dec 2026): "today" is the shared rule, so a past date, tomorrow and held up are said apart.
  const releases = flow?.bedReleases.filter((release) => release.unitId === unit.id) ?? [];
  const now = flow?.now ?? 0;
  const dueToday = new Set(releases.filter((release) => isLeavingToday(release, now)).map((each) => each.admissionId));
  const leavingToday = beds.filter(
    (bed) => bed.status !== "ready" && bed.status !== "closed" && dueToday.has(bed.admissionId ?? ""),
  );
  const alsoDue = notDueTodayWords(morningDischargeCounts(releases, now));

  // The one confirm (WH8): the bed chosen for the current pick, asked before anything is sent.
  const [confirm, setConfirm] = useState<{ pick: BoardPick; bed: BedItem } | null>(null);
  const confirming = picked && confirm?.pick === picked ? confirm.bed : null;
  const sendRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!confirming) return;
    sendRef.current?.focus({ preventScroll: true });
    // On a phone the question sits under the beds, so bring it into view.
    sendRef.current?.scrollIntoView?.({ block: "nearest" });
  }, [confirming]);

  function chooseBed(bed: BedItem) {
    const fromHere = picked?.kind === "stay" && picked.fromBed === Number(bed.bedNumber);
    if (picked && !fromHere && boardBedFits(beds, bed, picked, isMixed)) {
      setConfirm({ pick: picked, bed });
      return;
    }
    setConfirm(null);
    onBedPress(bed);
  }

  // #820: placing stays with the ward and the coordinator, so a bed manager sees who waits but cannot pick.
  const bedManagerReason = useEffectiveWardAccess().role === "bed_manager" ? BED_MANAGER_CANNOT_PLACE : undefined;
  const pickFor = (referral: WaitingReferral): BoardPick =>
    referral.kind === "movement"
      ? {
          kind: "movement",
          movementId: referral.id,
          name: referral.name,
          umrn: referral.umrn,
          secureBedNeeded: referral.secureBedNeeded,
          accepted: referral.accepted,
          heldBed: referral.heldBed,
        }
      : {
          kind: "referral",
          referralId: referral.id,
          accepted: referral.accepted,
          startsJourney: referral.startsJourney,
          heldBed: referral.heldBed,
          name: referral.name,
          umrn: referral.umrn,
          secureBedNeeded: referral.secureBedNeeded,
        };
  const waitChips = (
    <>
      {waiting.map((waitingReferral) => {
        const referral = bedManagerReason ? { ...waitingReferral, blockedReason: bedManagerReason } : waitingReferral;
        const isMovement = referral.kind === "movement";
        const on =
          (picked?.kind === "referral" && !isMovement && picked.referralId === referral.id) ||
          (picked?.kind === "movement" && isMovement && picked.movementId === referral.id);
        const reasonId = `ward-board-wait-${referral.id}-reason`;
        const canDrag = !isPhone && !referral.blockedReason;
        return (
          <li key={referral.id} className={styles.chipWrap}>
            <button
              type="button"
              className={styles.chip}
              aria-pressed={on}
              aria-disabled={referral.blockedReason ? true : undefined}
              aria-describedby={referral.blockedReason ? reasonId : undefined}
              data-testid={`ward-board-pick-${referral.id}`}
              draggable={canDrag ? true : undefined}
              onDragStart={
                canDrag
                  ? (event) => {
                      event.dataTransfer.effectAllowed = "move";
                      event.dataTransfer.setData("text/plain", referral.id);
                      if (!on) onPick(pickFor(referral));
                    }
                  : undefined
              }
              onClick={() => {
                if (referral.blockedReason) return;
                setConfirm(null);
                onPick(on ? null : pickFor(referral));
              }}
            >
              <span className={styles.chipTop}>
                <StatusGlyph tone="neutral" size={10} />
                <span className={styles.chipName}>{nameFor(referral.name, referral.umrn)}</span>
              </span>
              <span className={styles.chipMeta}>
                {referral.sex} · {/* A long wait is bold, never coloured (clinical sitting 26 Dec 2026, Q15). */}
                <span
                  className={styles.mono}
                  style={
                    referral.waitedMinutes >= BED_BOARD_CHIP_WAIT_WARNING_MINUTES ? { fontWeight: 700 } : undefined
                  }
                >
                  {durMinutes(referral.waitedMinutes)}
                </span>{" "}
                {/* N-09: the clock is named. */}
                {referral.waitClock ?? "since referral"}
              </span>
              <span className={styles.chipTags}>
                <span className={styles.pill}>{referral.accepted ? "Accepted" : "Not decided yet"}</span>
                {referral.secureBedNeeded ? <span className={styles.pill}>Needs a locked bed</span> : null}
              </span>
            </button>
            {referral.blockedReason ? <DisabledReason id={reasonId}>{referral.blockedReason}</DisabledReason> : null}
          </li>
        );
      })}
      {picked?.kind === "stay" ? (
        <li className={styles.chipWrap}>
          <button
            type="button"
            className={styles.chip}
            aria-pressed="true"
            onClick={() => {
              setConfirm(null);
              onPick(null);
            }}
          >
            <span className={styles.chipTop}>
              <StatusGlyph tone="info" size={10} />
              <span className={styles.chipName}>
                {nameFor(picked.name, beds.find((bed) => Number(bed.bedNumber) === picked.fromBed)?.umrn)}
              </span>
            </span>
            <span className={styles.chipMeta}>
              Moving from bed <span className={styles.mono}>{bedNumberLabel(picked.fromBed)}</span>
            </span>
          </button>
        </li>
      ) : null}
      {waiting.length === 0 && picked?.kind !== "stay" ? (
        <li className={styles.none}>Nobody waiting for a bed. To move someone, open their bed.</li>
      ) : null}
    </>
  );

  // Escape inside the confirm closes only the question; the pick stays up (the screen's own Escape
  // puts it down, and skips an event already handled here).
  const planRef = useRef<HTMLDivElement>(null);
  const bedGrid = useRovingTileGrid(pods.flatMap((pod) => pod.beds.map((bed) => String(bed.bedNumber))));
  const closeConfirm = () => {
    const bedNumber = confirming === null ? null : String(confirming.bedNumber);
    setConfirm(null);
    if (bedNumber !== null) {
      planRef.current?.querySelector<HTMLElement>(`[data-testid="ward-board-bed-${bedNumber}"]`)?.focus();
    }
  };
  const cancelOnEscape = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key !== "Escape") return;
    event.preventDefault();
    closeConfirm();
  };

  const question = picked && confirming ? placeQuestion(picked, Number(confirming.bedNumber)) : null;
  const confirmBar =
    question && confirming ? (
      <div className={styles.confirm} role="group" aria-label="Confirm the bed" data-testid="ward-board-confirm">
        <span className={styles.confirmText}>
          <b>{question.ask}</b>
          <span>{picked?.umrn ?? "UMRN not recorded"}</span>
          <span>{fitReason(confirming, picked!, isMixed)}</span>
        </span>
        <span className={styles.confirmActions}>
          <button
            type="button"
            className={buttonClass({ variant: "sec", size: "sm" })}
            onKeyDown={cancelOnEscape}
            onClick={closeConfirm}
          >
            Choose another bed
          </button>
          <button
            ref={sendRef}
            type="button"
            className={buttonClass({ variant: "pri", size: "sm" })}
            data-testid="ward-board-confirm-send"
            onKeyDown={cancelOnEscape}
            onClick={() => {
              closeConfirm();
              onBedPress(confirming);
            }}
          >
            {question.send}
          </button>
        </span>
      </div>
    ) : null;

  const sayRow = (
    <div className={styles.say} hidden={confirmBar !== null ? true : undefined}>
      <span className={styles.sayText} aria-live="polite" data-testid="ward-board-say">
        {say || BOARD_RESTING_SAY}
      </span>
      {picked ? (
        <button
          type="button"
          className={buttonClass({ variant: "sec", size: "sm" })}
          onClick={() => {
            setConfirm(null);
            onPick(null);
          }}
        >
          Put down
        </button>
      ) : null}
    </div>
  );

  const plan = (
    // F16: the whole plan is one Tab stop; the arrow keys move between beds, across both pods.
    <div
      ref={planRef}
      {...bedGrid.listProps}
      className={cx(styles.plan, pods.length > 1 && styles.planTwo)}
      data-picking={picked ? "true" : undefined}
      data-testid="ward-bed-board-plan"
    >
      {pods.map((pod, index) => {
        const podFree = boardReadyCounts(pod.beds).ready;
        return (
          <div key={pod.id} className={styles.podSlot}>
            {index === 1 ? <div className={styles.corridor} aria-hidden="true" /> : null}
            <section className={styles.pod} aria-label={`${pod.name}, ${podFree} ready of ${pod.beds.length}`}>
              <div className={styles.podHead}>
                <b className={styles.podName}>{pod.name}</b>
                <span className={styles.podRule}>{pod.rule}</span>
                <span className={styles.podCount}>
                  <b>{podFree}</b> ready of {pod.beds.length}
                </span>
              </div>
              <div
                className={styles.cells}
                style={{ "--cols": String(isPhone ? 3 : pods.length > 1 ? 4 : 6) } as CSSProperties}
                data-six={!isPhone && pods.length <= 1 ? "true" : undefined}
              >
                {pod.beds.map((bed) => {
                  const fits = boardBedFits(beds, bed, picked, isMixed);
                  const source = picked?.kind === "stay" && picked.fromBed === Number(bed.bedNumber);
                  const glyph = bedGlyphTone(bed);
                  const dim = picked ? !fits && !source : !matchesQuery(bed, query);
                  const waitingSave = waitingBeds.has(`${unit.id}:${Number(bed.bedNumber)}`);
                  // A fit reason while picking keeps the waiting mark beside it (PR #1626 review).
                  const baseSub = fits && picked ? fitReason(bed, picked, isMixed) : cellSub(bed);
                  const shownSub = waitingSave
                    ? fits && picked
                      ? `Waiting to save · ${baseSub}`
                      : "Waiting to save"
                    : baseSub;
                  const label = cellLabel(bed, fits, nameFor, shownSub, collidingPairs);
                  const chosen = confirming !== null && Number(confirming.bedNumber) === Number(bed.bedNumber);
                  return (
                    <button
                      key={bed.bedNumber}
                      type="button"
                      className={styles.cell}
                      {...bedGrid.tileProps(String(bed.bedNumber))}
                      data-state={bed.heldFor ? "held" : bed.preparing ? "preparing" : String(bed.status)}
                      data-fits={fits ? "true" : undefined}
                      data-chosen={chosen ? "true" : undefined}
                      data-act={glyph === "danger" ? "true" : undefined}
                      data-dim={dim ? "true" : undefined}
                      data-placed={placedBed === Number(bed.bedNumber) ? "true" : undefined}
                      data-waiting-save={waitingSave ? "true" : undefined}
                      aria-pressed={source ? true : undefined}
                      // P087: while a pick is held, a bed it cannot go to is unavailable, not only dimmed.
                      // A press still says why it does not fit.
                      aria-disabled={picked && dim ? true : undefined}
                      aria-label={label}
                      title={label}
                      data-testid={`ward-board-bed-${bed.bedNumber}`}
                      onClick={() => {
                        chooseBed(bed);
                      }}
                      onDragOver={
                        fits
                          ? (event) => {
                              event.preventDefault();
                              event.dataTransfer.dropEffect = "move";
                            }
                          : undefined
                      }
                      onDrop={
                        fits
                          ? (event) => {
                              event.preventDefault();
                              chooseBed(bed);
                            }
                          : undefined
                      }
                    >
                      {/* axe 4.14 joins visible words with no gap; these spaces take no room in the flex cell. */}
                      <span className={styles.cellTop}>
                        <span className={styles.cellNo}>{bedNumberLabel(bed.bedNumber)}</span>{" "}
                        {bed.criteriaLedChip ? (
                          <CriteriaLedTag chip={bed.criteriaLedChip} short />
                        ) : glyph ? (
                          <StatusGlyph tone={glyph} size={10} />
                        ) : null}
                      </span>{" "}
                      <span className={styles.cellState}>
                        <CellWord bed={bed} collidingPairs={collidingPairs} />
                      </span>{" "}
                      <span className={fits && picked ? styles.cellReason : styles.cellSub} aria-hidden="true">
                        {shownSub}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
          </div>
        );
      })}
    </div>
  );

  const soon = (
    <div className={styles.soon}>
      <span className={styles.stepLabel}>Leaving today</span>
      {leavingToday.length === 0 ? (
        <span className={styles.none}>Nobody else today</span>
      ) : (
        leavingToday.map((bed) => (
          <button
            key={bed.bedNumber}
            type="button"
            className={styles.soonChip}
            onClick={() => {
              chooseBed(bed);
            }}
          >
            <span className={styles.mono}>{bedNumberLabel(bed.bedNumber)}</span>
            {bed.dischargeConfirmed ? "confirmed" : "expected"}
          </button>
        ))
      )}
      {alsoDue.length > 0 ? (
        <span className={styles.none} data-testid="ward-bed-board-also-due">
          {alsoDue.join(", ")}
        </span>
      ) : null}
    </div>
  );

  const legend = (
    <span className={styles.key} role="group" aria-label="Symbol key">
      <span>
        <StatusGlyph tone="danger" size={9} />
        Act now
      </span>
      <span>
        <StatusGlyph tone="warning" size={9} />
        At risk
      </span>
      <span>
        <StatusGlyph tone="info" size={9} />
        Moving
      </span>
      <span>
        <StatusGlyph tone="neutral" size={9} />
        Waiting
      </span>
      <span>
        <StatusGlyph tone="success" size={9} />
        Ready
      </span>
    </span>
  );

  return (
    <Card className={cx(styles.board, isPhone && styles.boardPhone)} aria-labelledby="ward-bed-board-title">
      <CardHead
        id="ward-bed-board-title"
        icon={isPhone ? undefined : LayoutGrid}
        title={isPhone ? "Waiting for this ward" : "Bed board"}
        meta={isPhone ? undefined : isMixed ? "Locked and open beds" : unit.name}
        aside={
          <span className={styles.headCount}>
            <b>{free}</b> ready of {beds.length}
            {beingMadeReady > 0 ? `, ${beingMadeReady} still being made ready` : null}
          </span>
        }
        action={
          <button type="button" className={buttonClass({ variant: "ghost", size: "sm" })} onClick={onOpenList}>
            <List strokeWidth={1.75} size={14} aria-hidden="true" />
            {isPhone ? "List" : "Every bed list"}
          </button>
        }
      />
      <div className={styles.waitStrip}>
        <span className={styles.stepLabel} id="ward-board-step-who">
          Who needs a bed
          {waiting.length > 1 ? <span className={styles.stepHint}>Longest wait first</span> : null}
        </span>
        <ul className={styles.waitlist} aria-labelledby="ward-board-step-who" data-testid="ward-board-waitlist">
          {waitChips}
        </ul>
      </div>
      <div className={styles.body}>
        <span className={styles.stepLabel}>
          {picked ? "Choose a lit bed" : "Choose a bed"}
          {picked && !isPhone && waiting.length > 0 ? (
            <span className={styles.stepHint}>or drag the person onto it</span>
          ) : null}
        </span>
        {plan}
        {confirmBar}
        {sayRow}
        {soon}
      </div>
      <div className={styles.foot}>
        {legend}
        <span className={styles.footHint}>Keyboard: Enter chooses, Enter again confirms, Escape puts down</span>
      </div>
    </Card>
  );
}
