"use client";

import { useEffectiveWardAccess } from "../shell/ward-access-store";
import { howToFor } from "./ward-help-access";

import { Info, X } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";

import { OverlayPortal, useModalFocus } from "@/components/wf";
import { hasOpenSheet, subscribeToSheetStack, topSheetRoot } from "@/components/wf/sheet-focus";
import { navigateWithDirtyGuard } from "@/components/ward-management/use-dirty-state-guard";
import { WARD_OFFLINE_LINK_NOTICE } from "@/components/ward-management/shell/ward-offline-links";
import { showMeAvailable } from "./ward-help-task-list";
import { capAroundSteps, walkPlaysHere } from "./ward-help-screen-tours";

import { howToHref } from "./ward-help-href";
import { HOW_TOS, showMeSteps } from "./ward-help-howto";
import { useTourRole } from "./ward-help-store";
import { findTourTarget, SPOT_NOT_HERE, usePlacedCard, useSpotlight } from "./ward-spotlight";
import { useTourFacts } from "./ward-tour-facts";
import { forgetLastViews } from "../shell/ward-last-view";
import type { TourTarget } from "./ward-tour-steps";
import { useSwipe, useTourDevice, walkDevice } from "./ward-tour-device";
import styles from "./ward-tour.module.css";

/**
 * SHOW ME: a short walk through one how-to (`ward-help-howto.ts`) over the real screen. It opens the
 * screen the job is done on, then lights each control in turn with a line on what to do, using the
 * tour's card and spotlight (`ward-spotlight.ts`). It presses nothing: the person does the job.
 * Back to Help, on the first and last steps, returns to Help with this task open.
 */
export function WardShowMe({ id, onClose, onBack }: { id: string; onClose: () => void; onBack: () => void }) {
  const role = useTourRole();
  const access = useEffectiveWardAccess();
  // Phone, tablet (the rail across the top) or desk: where the card sits. On a tablet the walk's
  // steps are the computer's (`walkDevice`), laid out across the top.
  const device = useTourDevice();
  const stepsFor = walkDevice(device);
  const { home, deskHome } = useTourFacts(role);
  const howTo = HOW_TOS.find((candidate) => candidate.id === id);
  const capabilityAllowed = Boolean(howTo && howToFor(howTo, role, access));
  const [stepIndex, setIndex] = useState(0);
  const cardRef = useRef<HTMLDivElement>(null);
  const nextRef = useRef<HTMLButtonElement>(null);
  const spotRef = useRef<HTMLDivElement>(null);
  const pathname = usePathname() ?? "";
  const permitted = Boolean(
    howTo &&
    capabilityAllowed &&
    showMeAvailable(howTo, role, deskHome ?? home, stepsFor === "phone", access) &&
    walkPlaysHere(howTo, pathname),
  );
  // Keep the desk's own steps and skip unsupported devices before a walk can navigate.
  const everyStep = useMemo(
    () => (permitted ? showMeSteps(howTo, stepsFor, role) : []),
    [howTo, stepsFor, role, permitted],
  );
  // A walk round a whole screen opens with its seven essential steps; "Show the rest" plays on.
  const [rest, setRest] = useState(false);
  const steps = useMemo(() => (rest ? everyStep : capAroundSteps(howTo, everyStep)), [rest, everyStep, howTo]);
  const hidden = everyStep.length - steps.length;
  const restricted = Boolean(howTo && !capabilityAllowed);
  const router = useRouter();
  // A computer and a phone walk different steps, so a window narrowed mid-walk (or a tablet
  // turned) keeps the walk on its last step rather than running past the end and vanishing.
  const index = Math.min(stepIndex, Math.max(steps.length - 1, 0));
  const step = steps[index];
  const last = index >= steps.length - 1;

  // Open the screen the job is done on, once, when Show me starts somewhere else. Already on that
  // screen, a different Settings tab is opened through the hash, which Settings listens for.
  const destination = permitted ? howToHref(howTo?.go, role, deskHome ?? home) : undefined;
  // D-257: Theme, Row density and Buzz sound sit in the Display and Alerts sheets on a phone too, so
  // their section hash opens the sheet that holds the control.
  const href = destination;
  const went = useRef(false);
  // M111 (10 Nov 2026): offline, the router cannot fetch another screen and falls back to a full
  // load, which leaves the app (A1-18). Show me stays put and says so, as an offline link tap does.
  // Read once, when the run starts: the person taps Show me again once back online.
  const [startedOffline] = useState(() => typeof navigator !== "undefined" && navigator.onLine === false);
  const offline = startedOffline && permitted && Boolean(href) && pathname !== href?.split("#")[0];
  useEffect(() => {
    if (!permitted || went.current || !href || offline) return;
    const [path, tab] = href.split("#");
    // Find (26 Nov 2026) holds People, Wards, EDs and teams at one address, one `?tab=` each, so the
    // same path on another tab is still somewhere else: Find's walk round from its Wards tab opens People.
    const [bare, query = ""] = path.split("?");
    const otherTab = new URLSearchParams(query).get("tab") !== new URLSearchParams(window.location.search).get("tab");
    navigateWithDirtyGuard(() => {
      went.current = true;
      if (pathname !== bare || otherTab) {
        // Item 17 would reopen the screen on a filter or tab left earlier this shift, which can hide the very parts
        // the walk round lights (Find on its EDs tab has no People parts), so Show me opens it as it normally is.
        forgetLastViews();
        router.push(href);
      } else if (tab && window.location.hash !== `#${tab}`) window.location.hash = tab;
    });
  }, [href, pathname, router, permitted, offline]);
  useEffect(() => {
    if (!permitted && !restricted) onBack();
  }, [permitted, restricted, onBack]);

  // A step names its desktop control first and a phone stand-in after it; the first on screen is lit.
  const target = step?.target;
  const targets = useMemo<readonly TourTarget[] | undefined>(
    () => (target ? (Array.isArray(target) ? target : [target as TourTarget]) : undefined),
    [target],
  );
  const [ownsFocus, setOwnsFocus] = useState(false);
  const { box, missing, held, element } = useSpotlight(targets, `${index}|${pathname}`, device);
  // The next five steps' controls, so the card keeps clear of what the person is about to be shown.
  const upNext = everyStep.slice(index + 1, index + 6).map((each) => each.target);
  const nextKey = upNext.map((each) => JSON.stringify(each)).join("|");
  const nextTargets = useMemo<readonly (readonly TourTarget[])[]>(
    () => upNext.map((each) => (Array.isArray(each) ? each : [each as TourTarget])),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- keyed by the targets' own selectors
    [nextKey],
  );
  usePlacedCard(cardRef, spotRef, box, device, ownsFocus ? step : undefined, missing, nextTargets);

  // Navigation can open the first target's PhoneSheet after the guide mounts. Join above that
  // context once it is ready, then keep this stack position: a dialog opened by the person
  // afterwards takes priority, and an unrelated dialog also keeps its turn if it opens while the
  // initial target is being found. The one exception (Josh, 15 Nov 2026): a dialog the person opens
  // that holds this step's or the next step's control, such as the form a lit button opens. The
  // card joins above it, and the whole dialog stays usable, so the walk carries on inside it.
  const ahead = steps[index + 1]?.target;
  const [host, setHost] = useState<HTMLElement | null>(null);
  // The sheet the card last joined above; only a newer one can call it up again.
  const joinedAbove = useRef<HTMLElement | null>(null);
  useEffect(() => {
    if (!howTo || !step) return;
    const wanted = [step.target, ahead].flatMap((each) => (each ? (Array.isArray(each) ? each : [each]) : []));
    const holdsWalk = (top: HTMLElement) =>
      wanted.some((each: TourTarget) => {
        const found = findTourTarget(each);
        return Boolean(found && top.contains(found));
      });
    function onStack() {
      const top = topSheetRoot();
      if (host && !host.isConnected) setHost(null);
      if (ownsFocus) {
        // A newer dialog than the card: rejoin above it only when it holds the walk.
        if (top && top !== joinedAbove.current && !top.contains(cardRef.current) && holdsWalk(top)) {
          joinedAbove.current = top;
          setHost(top);
          setOwnsFocus(false);
        }
        return;
      }
      if (element ? !top || top.contains(element) || holdsWalk(top) : (!targets?.length || missing) && !top) {
        joinedAbove.current = top;
        // Rejoining waits a turn: the sheet stack keeps a just-closed layer's old place for one
        // microtask, which would put the card back under the dialog.
        if (host) later = window.setTimeout(() => setOwnsFocus(true), 0);
        else setOwnsFocus(true);
      }
    }
    let later: number | undefined;
    onStack();
    const stop = subscribeToSheetStack(onStack);
    return () => {
      window.clearTimeout(later);
      stop();
    };
  }, [ownsFocus, howTo, step, ahead, element, targets, missing, host]);

  // The card shows while it waits for its turn above any sheet, so Escape must still close it then.
  // An open sheet keeps its own Escape; once the card owns focus, useModalFocus handles it.
  useEffect(() => {
    if (ownsFocus || !howTo || !step) return;
    function onKey(event: globalThis.KeyboardEvent) {
      if (event.key !== "Escape" || event.defaultPrevented || hasOpenSheet()) return;
      event.preventDefault();
      onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [ownsFocus, howTo, step, onClose]);

  // The restricted notice has no steps, so the admit effect never runs; it owns focus as soon as it shows.
  const { rootRef } = useModalFocus({
    open: ownsFocus || restricted || offline,
    onClose,
    panelRef: cardRef,
    initialFocusRef: nextRef,
    interactionRoots: [element, host],
  });

  // A step change can take away the focused button (Back on the first step), so focus goes to Next.
  useEffect(() => {
    if (ownsFocus && document.activeElement === document.body) nextRef.current?.focus();
  }, [index, ownsFocus]);

  // A swipe across the card on a touch screen: left is Next, right is Back.
  const swipe = useSwipe(
    last ? undefined : () => setIndex(index + 1),
    index > 0 ? () => setIndex(index - 1) : undefined,
  );

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === "ArrowRight" && !last) {
      event.preventDefault();
      setIndex(index + 1);
    } else if (event.key === "ArrowLeft" && index > 0) {
      event.preventDefault();
      setIndex(index - 1);
    }
  }

  if (howTo && restricted)
    return (
      <OverlayPortal layer="modal" name="ward-show-me">
        <div ref={rootRef} className={styles.layer} data-testid="ward-show-me-restricted">
          <div ref={cardRef} className={styles.card} role="dialog" aria-modal="true" aria-label={howTo.title}>
            <p>
              {howTo.requiresWholeNetwork
                ? "Only the statewide coordinator may change global settings."
                : "This task is not available to your desk."}
            </p>
            <button ref={nextRef} type="button" onClick={onBack}>
              Back to Help
            </button>
            <button type="button" onClick={onClose}>
              Close
            </button>
          </div>
        </div>
      </OverlayPortal>
    );
  if (!permitted || !howTo || !step) return null;
  if (offline)
    return (
      <OverlayPortal layer="modal" name="ward-show-me">
        <div ref={rootRef} className={styles.layer} data-testid="ward-show-me" data-device={device}>
          <div
            ref={cardRef}
            className={styles.card}
            role="dialog"
            aria-modal="true"
            aria-label={howTo.title}
            data-testid="ward-show-me-card"
            data-offline=""
          >
            <p className={styles.who}>{howTo.around ? howTo.title : `Show me · ${howTo.title}`}</p>
            <p className={styles.body} role="status">
              {WARD_OFFLINE_LINK_NOTICE}
            </p>
            <div className={styles.buttons}>
              <button type="button" className={styles.skip} onClick={onBack} data-testid="ward-show-me-back">
                Back to Help
              </button>
              <button ref={nextRef} type="button" className={styles.primary} onClick={onClose}>
                Close
              </button>
            </div>
          </div>
        </div>
      </OverlayPortal>
    );

  return (
    <OverlayPortal key={ownsFocus ? "ready" : "waiting"} layer="modal" name="ward-show-me">
      <div
        ref={rootRef}
        className={styles.layer}
        style={{ pointerEvents: "none" }}
        data-testid="ward-show-me"
        data-device={device}
        data-flow="show-me"
      >
        {/* Keyed apart, so a new spot is never the dim's box reused and flown in from the corner. */}
        {box ? (
          <div
            key="spot"
            ref={spotRef}
            className={styles.spot}
            style={{
              transform: `translate(${box.left}px, ${box.top}px)`,
              width: box.width,
              height: box.height,
              borderRadius: box.radius,
            }}
            data-testid="ward-show-me-spot"
            data-held={held ? "" : undefined}
            aria-hidden="true"
          />
        ) : (
          <div key="dim" className={styles.dim} aria-hidden="true" />
        )}
        {/* eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- catches the arrow keys bubbling up from the focused button inside, and a swipe across the card */}
        <div
          ref={cardRef}
          className={styles.card}
          style={{ pointerEvents: "auto" }}
          role="dialog"
          aria-labelledby="ward-show-me-title"
          aria-describedby="ward-show-me-body"
          onKeyDown={onKeyDown}
          {...swipe}
          id="ward-show-me-card"
          data-testid="ward-show-me-card"
          data-step={index}
        >
          <div className={styles.head}>
            {/* A walk round's title already starts "Show me around", so it is not said twice. */}
            <p className={styles.who}>{howTo.around ? howTo.title : `Show me · ${howTo.title}`}</p>
            <button
              type="button"
              className={styles.close}
              onClick={onClose}
              aria-label="Close Show me"
              title="Close"
              data-testid="ward-show-me-close"
            >
              <X aria-hidden="true" strokeWidth={1.75} />
            </button>
          </div>
          <div className={styles.steps}>
            <div className={styles.segments} aria-hidden="true">
              {steps.map((each, at) => (
                <i key={at} data-on={at <= index ? "" : undefined} />
              ))}
            </div>
            <p className={styles.meta}>
              Step {index + 1} of {steps.length}
            </p>
          </div>
          <h2 id="ward-show-me-title" className={styles.title} aria-live="polite">
            {step.title}
          </h2>
          <p id="ward-show-me-body" className={styles.body}>
            {step.body}
          </p>
          {device === "desk" && steps.length > 1 ? (
            // Said for sighted keyboard users; the buttons' own key shortcuts tell a screen reader.
            <p className={styles.hint} aria-hidden="true">
              Use ← and → to move
            </p>
          ) : null}
          {target && missing ? (
            <p className={styles.notHere} role="note" data-testid="ward-show-me-not-here">
              <Info aria-hidden="true" strokeWidth={1.75} />
              <span>{SPOT_NOT_HERE}</span>
            </p>
          ) : null}
          <div className={styles.buttons}>
            {/* The quiet way back to Help, on the first step and on the last (so Done is not the only
                way on); between them, Back steps back. */}
            {index === 0 || last ? (
              <button
                type="button"
                className={styles.skip}
                onClick={onBack}
                data-testid={index === 0 ? "ward-show-me-back" : "ward-show-me-help"}
              >
                Back to Help
              </button>
            ) : null}
            {index > 0 ? (
              <button
                type="button"
                className={styles.secondary}
                onClick={() => setIndex(index - 1)}
                aria-keyshortcuts="ArrowLeft"
                data-testid="ward-show-me-back"
              >
                Back
              </button>
            ) : null}
            {last && hidden > 0 ? (
              <button
                type="button"
                className={styles.secondary}
                onClick={() => {
                  setRest(true);
                  setIndex(index + 1);
                }}
                data-testid="ward-show-me-rest"
              >
                Show the rest
              </button>
            ) : null}
            <button
              ref={nextRef}
              type="button"
              className={styles.primary}
              onClick={last ? onClose : () => setIndex(index + 1)}
              aria-keyshortcuts={last ? undefined : "ArrowRight"}
              data-testid={last ? "ward-show-me-done" : "ward-show-me-next"}
            >
              {last ? "Done" : "Next"}
            </button>
          </div>
        </div>
      </div>
    </OverlayPortal>
  );
}
