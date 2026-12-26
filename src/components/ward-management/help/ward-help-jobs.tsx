"use client";

import { useEffectiveWardAccess } from "../shell/ward-access-store";
import type { WardAccess } from "../ward-role-access";
import { howToFor } from "./ward-help-access";

import {
  ArrowRight,
  BedSingle,
  Check,
  ChevronDown,
  ChevronRight,
  ClipboardList,
  Compass,
  ExternalLink,
  History,
  Info,
  Link2,
  ListChecks,
  ListTodo,
  Play,
  Printer,
  SlidersHorizontal,
  ThumbsDown,
  ThumbsUp,
  Ambulance,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useId, useMemo, useRef, useState } from "react";

import { Button, buttonClass, ShowMoreRow, useIsPhone } from "@/components/wf";
import { copyTextToClipboard } from "@/components/ward-management/ward-clipboard";

import { type WardTourRole } from "./ward-help-store";
import { TourRow } from "./ward-help-tour-row";
import type { ScreenHelp } from "./ward-help-content";

import { howToHref } from "./ward-help-href";
import { HOW_TO_IDS, HOW_TO_TOPICS, HOW_TOS, showMeSteps, type HowTo } from "./ward-help-howto";
import { aroundId, capAroundSteps, SCREEN_TOURS, walkPlaysHere } from "./ward-help-screen-tours";
import { checklistsForDesk } from "./ward-help-checklists";
import { WardHelpPracticeCard } from "./ward-help-practice-card";
import { useOptionalWardFlowSelect } from "../ward-flow-provider";
import { showMeAvailable, tasksForDesk } from "./ward-help-task-list";
import { helpLinkHref } from "./ward-help-events";
import { recordHelpFeedback } from "./ward-help-feedback";
import { recordHowToUsed, useRecentHowTos } from "./ward-help-usage";
import s from "./ward-help-panel.module.css";

type Topic = (typeof HOW_TO_TOPICS)[number];

/** Each topic's icon and short chip name. */
const TOPIC_LOOK: Readonly<Record<Topic, { icon: LucideIcon; chip: string }>> = {
  "Beds and referrals": { icon: BedSingle, chip: "Beds" },
  Transport: { icon: Ambulance, chip: "Transport" },
  "Handover and reports": { icon: ClipboardList, chip: "Handover" },
  "Finding your way": { icon: Compass, chip: "Finding your way" },
  "Settings and display": { icon: SlidersHorizontal, chip: "Settings" },
};

/** How many tasks the list shows before "Show more". */
const FIRST = 8;
/** On this screen shows at most four of the page's own jobs. */
const HERE_TILES = 4;

/**
 * Whether Show me can walk this task for this desk on this device (`showMeAvailable`), with the
 * Show me switch on (the help-ask flag; without it a task offers its answer and Go to only).
 */
export function canShowTask(
  task: HowTo,
  role: WardTourRole,
  home: string | undefined,
  phone: boolean,
  showMeOn: boolean,
  pathname: string = typeof window === "undefined" ? "" : window.location.pathname,
  access?: WardAccess,
): boolean {
  return showMeOn && showMeAvailable(task, role, home, phone, access) && walkPlaysHere(task, pathname);
}

/** The small play mark that says Show me can walk a job. `label` names it where no words sit beside it. */
function PlayMark({ label }: { label?: boolean }) {
  return (
    <>
      <span className={s.play} aria-hidden="true" title="Show me can walk you through this">
        <Play aria-hidden="true" strokeWidth={0} />
      </span>
      {label ? <span className="sr-only">Show me available</span> : null}
    </>
  );
}

/** How long Copy link reads "Link copied" before it goes back. */
const COPIED_FOR = 2000;

/**
 * The foot of an open answer: "Was this helpful?" (counted on this device, by id only) and Copy
 * link, which copies an address that opens Help at this job (`#help=<id>`, nothing typed).
 */
function AnswerFoot({ id, path }: { id: string; path: string }) {
  const [voted, setVoted] = useState(false);
  const [copy, setCopy] = useState<"idle" | "done" | "failed">("idle");
  const copyButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (copy !== "done") return undefined;
    const timer = window.setTimeout(() => setCopy("idle"), COPIED_FOR);
    return () => window.clearTimeout(timer);
  }, [copy]);
  const vote = (helpful: boolean) => {
    recordHelpFeedback(id, helpful, HOW_TO_IDS);
    setVoted(true);
    // Yes and No give way to the thanks, so focus moves on to Copy link instead of being lost.
    copyButton.current?.focus();
  };
  return (
    <div className={s.answerFoot} data-testid="ward-help-task-foot">
      {/* Always in the page, so the thanks is announced when its words arrive. */}
      <span className={s.footStatus} role="status">
        {voted ? "Thanks. Counted on this device only." : ""}
      </span>
      {voted ? null : (
        <span className={s.helpful} role="group" aria-label="Was this helpful?">
          <span aria-hidden="true">Was this helpful?</span>
          <Button
            variant="ghost"
            size="sm"
            icon={ThumbsUp}
            onClick={() => vote(true)}
            data-testid="ward-help-helpful-yes"
          >
            Yes
          </Button>
          <Button
            variant="ghost"
            size="sm"
            icon={ThumbsDown}
            onClick={() => vote(false)}
            data-testid="ward-help-helpful-no"
          >
            No
          </Button>
        </span>
      )}
      <span className={s.copy}>
        <Button
          ref={copyButton}
          variant="ghost"
          size="sm"
          icon={copy === "done" ? Check : Link2}
          onClick={() => {
            copyTextToClipboard(helpLinkHref(window.location.origin, path, id)).then(
              () => setCopy("done"),
              () => setCopy("failed"),
            );
          }}
          data-copied={copy === "done" ? "" : undefined}
          data-testid="ward-help-copy-link"
        >
          {copy === "done" ? "Link copied" : "Copy link"}
        </Button>
        <span className={copy === "failed" ? s.copyFailed : "sr-only"} aria-live="polite">
          {copy === "done" ? "Link copied" : copy === "failed" ? "Could not copy the link" : ""}
        </span>
      </span>
    </div>
  );
}

/**
 * One task. The row folds open the answer; a small play mark says Show me can walk it. Open, the
 * answer has the steps Show me will light, one filled "Show me on screen", and "Go to" when the job
 * is done on another screen.
 */
function TaskRow({
  task,
  role,
  home,
  pathname,
  expanded,
  onToggle,
  onClose,
  onShowMe,
  screenName,
  showMeOn,
}: {
  task: HowTo;
  role: WardTourRole;
  home: string | undefined;
  pathname: string;
  expanded: boolean;
  onToggle: () => void;
  onClose: () => void;
  onShowMe: (id: string) => void;
  screenName: (href: string) => string;
  showMeOn: boolean;
}) {
  const id = useId();
  const access = useEffectiveWardAccess();
  const phone = useIsPhone();
  const permitted = howToFor(task, role, access);
  const href = permitted ? howToHref(task.go, role, home) : undefined;
  // Another Settings tab is still somewhere to go, even while Help is open on Settings.
  const goThere = href && (href.includes("#") || href !== pathname) ? href : undefined;
  const showMe = canShowTask(task, role, home, phone, showMeOn, pathname, access);
  const computerOnly = phone && task.computerOnly;
  const steps = permitted ? showMeSteps(task, phone ? "phone" : "desk", role) : [];
  return (
    <li className={s.task} data-testid={`ward-help-task-answer-${task.id}`}>
      <button
        type="button"
        className={s.taskHead}
        aria-expanded={expanded}
        aria-controls={`${id}-answer`}
        onClick={onToggle}
      >
        <span className={s.taskName}>{task.title}</span>
        {goThere && !expanded ? <span className={s.place}>{screenName(goThere)}</span> : null}
        {computerOnly ? <span className={s.elsewhere}>On a computer</span> : showMe ? <PlayMark label /> : null}
        <ChevronDown aria-hidden="true" className={s.caret} strokeWidth={1.75} />
      </button>
      {expanded ? (
        <div id={`${id}-answer`} className={s.answer}>
          <p className={s.answerText}>{task.answer}</p>
          {steps.length && !computerOnly ? (
            <ol className={s.steps} aria-label="Steps">
              {steps.map((step) => (
                <li key={step.title}>
                  <div>
                    <b>{step.title}</b>
                    <span>{step.body}</span>
                  </div>
                </li>
              ))}
            </ol>
          ) : null}
          {computerOnly ? (
            <p className={s.note} data-testid="ward-help-task-computer-only">
              This is done on a computer. The phone screen has no button for it.
            </p>
          ) : null}
          {showMe || goThere ? (
            <div className={s.answerActions}>
              {showMe ? (
                <Button
                  variant="pri"
                  icon={Play}
                  onClick={() => onShowMe(task.id)}
                  data-testid="ward-help-task-show-me"
                >
                  Show me on screen
                </Button>
              ) : null}
              {goThere ? (
                <Link
                  href={goThere}
                  className={buttonClass({ variant: showMe ? "ghost" : "sec" })}
                  onClick={() => {
                    recordHowToUsed(task.id, HOW_TO_IDS);
                    onClose();
                  }}
                  data-testid="ward-help-task-go"
                >
                  Go to {screenName(goThere)}
                  <ArrowRight aria-hidden="true" size={14} strokeWidth={1.75} />
                </Link>
              ) : null}
            </div>
          ) : null}
          {showMe ? (
            <p className={s.safety}>
              <Info aria-hidden="true" strokeWidth={1.75} />
              {goThere
                ? `Show me opens ${screenName(goThere)}, then lights each control in turn. It never presses anything for you.`
                : "Show me lights each control in turn. It never presses anything for you."}
            </p>
          ) : null}
          <AnswerFoot id={task.id} path={href ?? pathname} />
        </div>
      ) : null}
    </li>
  );
}

/** The screen's main actions, folded: "How this screen works". */
function HowItWorks({ actions }: { actions: readonly string[] }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  if (!actions.length) return null;
  return (
    <div className={s.works}>
      <button
        type="button"
        className={s.worksToggle}
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen(!open)}
      >
        <ListChecks aria-hidden="true" className={s.worksIcon} strokeWidth={1.75} />
        How this screen works
        <ChevronDown aria-hidden="true" className={s.caret} strokeWidth={1.75} />
      </button>
      <ul id={id} className={s.worksList} hidden={!open}>
        {actions.map((action) => (
          <li key={action}>{action}</li>
        ))}
      </ul>
    </div>
  );
}

/** Practice needs the live demo record, so it shows only where the Ward Flow data is mounted. */
function PracticeWhenLive({
  role,
  onShowMe,
  showMeOn,
}: {
  role: WardTourRole;
  onShowMe: (id: string) => void;
  showMeOn: boolean;
}) {
  return useOptionalWardFlowSelect("scenario") ? (
    <WardHelpPracticeCard role={role} onShowMe={onShowMe} showMeOn={showMeOn} flush />
  ) : null;
}

/**
 * Show me around this screen (page tops, Josh, 9 Nov 2026): one calm row in Help's slate top, first
 * thing seen on a computer; on a phone it heads How to's list instead (Josh, 15 Nov 2026), in place of the old tile in the On this screen card. Only when Show me can play this
 * screen's walk round (`ward-help-screen-tours.ts`) here; the step count is this size's own.
 */
export function HelpAroundRow({
  role,
  home,
  pathname,
  screen,
  showMeOn,
  onShowMe,
}: {
  role: WardTourRole;
  home: string | undefined;
  pathname: string;
  screen: (ScreenHelp & { id: string }) | undefined;
  showMeOn: boolean;
  onShowMe: (id: string) => void;
}) {
  const phone = useIsPhone();
  const access = useEffectiveWardAccess();
  const walk = screen ? HOW_TOS.find((each) => each.id === aroundId(screen.id)) : undefined;
  if (!walk || !canShowTask(walk, role, home, phone, showMeOn, pathname, access)) return null;
  const steps = capAroundSteps(walk, showMeSteps(walk, phone ? "phone" : "desk", role)).length;
  return (
    <div className={`${s.act} ${s.actRow}`} data-testid="ward-help-show-me-around">
      <span className={s.actText}>
        <span className={s.actTitle}>Show me around this screen</span>
        <span className={s.actSub}>{steps} steps · this screen only</span>
      </span>
      <Button
        variant="pri"
        size="sm"
        aria-label="Start showing me around this screen"
        onClick={() => {
          recordHowToUsed(walk.id, HOW_TO_IDS);
          onShowMe(walk.id);
        }}
      >
        Start
      </Button>
    </div>
  );
}

/**
 * HOW DO I…: this screen first, as a card of its own jobs, then the tour, then the desk's jobs by
 * topic. Topic chips narrow the list; grouping only, never ranking. One answer is open at a time;
 * `openTask` opens one on arrival (Show me's Back to Help returns here with its task open).
 */
export function HelpTasks({
  role,
  home,
  pathname,
  onClose,
  onShowMe,
  onTour,
  onSearch,
  openTask,
  request,
  hereShown = false,
  screenName,
  showMeOn,
  onOpenChecklist,
}: {
  role: WardTourRole;
  home: string | undefined;
  pathname: string;
  onClose: () => void;
  onShowMe: (id: string) => void;
  onTour: () => void;
  onSearch: () => void;
  openTask?: string;
  /** An On this screen tile tap: `n` changes per tap so the same job can be asked for again. */
  request?: { id: string; n: number };
  /** The On this screen card is drawn above, so its tiles are left out of Most useful jobs (D-399). */
  hereShown?: boolean;
  screenName: (href: string) => string;
  showMeOn: boolean;
  /** Opens one checklist as a view inside Help (`ward-help-checklist-view.tsx`). */
  onOpenChecklist?: (id: string) => void;
}) {
  const phone = useIsPhone();
  const access = useEffectiveWardAccess();
  const checklists = useMemo(() => checklistsForDesk(role), [role]);
  const [open, setOpen] = useState<string | undefined>(openTask);
  const [topic, setTopic] = useState<Topic | "all">("all");
  const [all, setAll] = useState(Boolean(openTask));
  const [lists, setLists] = useState(false);
  const mine = useMemo(() => tasksForDesk(role, access), [access, role]);
  // Recently opened (Help overhaul, 9 Nov 2026): this desk's answers last opened on this device,
  // newest first, from the id-only usage record. Shown only once there is something to pick up.
  // The whole device history is filtered to this desk first, so another desk's (or a walk round's)
  // newer answers never push this desk's out of the three shown (PR #1558 review).
  const recentIds = useRecentHowTos(HOW_TO_IDS);
  const recent = useMemo(
    () =>
      recentIds
        .map((id) => mine.find((task) => task.id === id))
        .filter((task): task is HowTo => Boolean(task))
        .slice(0, 3),
    [mine, recentIds],
  );

  const counts = HOW_TO_TOPICS.map((name) => ({ name, n: mine.filter((task) => task.topic === name).length })).filter(
    (entry) => entry.n > 0,
  );
  const anyShowMe = mine.some((task) => canShowTask(task, role, home, phone, showMeOn, pathname, access));
  const shown = topic === "all" ? mine : mine.filter((task) => task.topic === topic);
  // The first jobs in topic order, still grouped by topic once the full list shows.
  const ordered = HOW_TO_TOPICS.flatMap((name) => shown.filter((task) => task.topic === name));
  const groups = HOW_TO_TOPICS.map((name) => ({ name, tasks: shown.filter((task) => task.topic === name) })).filter(
    (group) => group.tasks.length > 0,
  );

  // Usage counts are ids only, the same as the old list: an answer opened, Show me or Go to.
  const showMe = (id: string) => {
    recordHowToUsed(id, HOW_TO_IDS);
    onShowMe(id);
  };
  // Opening a task always reveals it, even when it sits past the first few or outside the topic.
  const reveal = (id: string) => {
    recordHowToUsed(id, HOW_TO_IDS);
    setOpen(id);
    setAll(true);
    setTopic("all");
  };
  // From Recently opened: open the answer in the list below and bring it into view. Only Help's own
  // scrolling body moves (scrollIntoView would also shift the sheet itself), and the answer stops
  // just under its top edge (search and tabs sit in the header above it).
  const bringIntoView = (id: string) => {
    window.requestAnimationFrame(() => {
      const row = document.querySelector<HTMLElement>(`[data-testid="ward-help-task-answer-${id}"]`);
      let body = row?.parentElement ?? null;
      while (body && !/(auto|scroll)/u.test(window.getComputedStyle(body).overflowY)) body = body.parentElement;
      // Focus follows the answer, so keyboard and screen reader users land on it too.
      row?.querySelector<HTMLButtonElement>("button")?.focus({ preventScroll: true });
      if (!row || !body) return;
      const top = row.getBoundingClientRect().top - body.getBoundingClientRect().top + body.scrollTop - 8;
      const still = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
      body.scrollTo?.({ top, behavior: still ? "auto" : "smooth" });
    });
  };

  const reopen = (id: string) => {
    reveal(id);
    bringIntoView(id);
  };
  // An On this screen tile asks for its job: open it the same way Recently opened does, every tap
  // (`n` changes per tap). A request already there on arrival is not replayed on a remount.
  const [seen, setSeen] = useState(request);
  const [toFocus, setToFocus] = useState<string>();
  if (request !== seen) {
    setSeen(request);
    if (request) {
      reveal(request.id);
      setToFocus(request.id);
    }
  }
  useEffect(() => {
    if (toFocus) bringIntoView(toFocus);
    // One run per request object (each tap makes a new one); `toFocus` is set in the same render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seen]);

  const row = (task: HowTo) => (
    <TaskRow
      key={task.id}
      task={task}
      role={role}
      home={home}
      pathname={pathname}
      expanded={open === task.id}
      onToggle={() => (open === task.id ? setOpen(undefined) : reveal(task.id))}
      onClose={onClose}
      onShowMe={showMe}
      screenName={screenName}
      showMeOn={showMeOn}
    />
  );

  // Each fact once (D-399): a job already a tile in On this screen is not repeated in Most useful jobs.
  const tiled = new Set(hereShown ? jobsHere(mine, role, home, pathname).map((task) => task.id) : []);
  const first = ordered.filter((task) => !tiled.has(task.id)).slice(0, FIRST);
  const ckRows = checklists.length && onOpenChecklist;
  return (
    <>
      {/* The two doors into longer lists, as rows at the top of How to (Josh's audit, item 31). */}
      <div className={s.card} data-testid="ward-help-tasks-top">
        <ul className={s.list}>
          {ckRows ? (
            <li className={s.task} data-testid="ward-help-checklists">
              <button
                type="button"
                className={s.taskHead}
                aria-expanded={lists}
                aria-controls="ward-help-checklists-list"
                onClick={() => setLists(!lists)}
                data-testid="ward-help-jump-checklists"
              >
                <span className={s.doorIcon} aria-hidden="true">
                  <ListChecks aria-hidden="true" strokeWidth={1.75} />
                </span>
                <span className={s.doorText}>
                  <b>Checklists</b>
                  <span>Step by step, from start to finish</span>
                </span>
                <span className={s.doorCount}>{checklists.length}</span>
                <ChevronDown aria-hidden="true" className={s.caret} strokeWidth={1.75} />
              </button>
              <ul id="ward-help-checklists-list" className={s.subList} hidden={!lists}>
                {checklists.map((checklist) => (
                  <li key={checklist.id}>
                    <button
                      type="button"
                      className={s.taskHead}
                      onClick={() => onOpenChecklist(checklist.id)}
                      data-testid={`ward-help-checklist-open-${checklist.id}`}
                    >
                      <ListChecks aria-hidden="true" className={s.subIcon} strokeWidth={1.75} />
                      <span className={s.taskName}>{checklist.title}</span>
                      <span className={s.place}>{checklist.steps.length} steps</span>
                      <ChevronRight aria-hidden="true" className={s.caret} strokeWidth={1.75} />
                    </button>
                  </li>
                ))}
              </ul>
            </li>
          ) : null}
          <li className={s.task}>
            <button
              type="button"
              className={s.taskHead}
              aria-expanded={all}
              aria-controls="ward-help-jobs-list"
              onClick={() => {
                setTopic("all");
                setAll(!all);
              }}
              data-testid="ward-help-jump-jobs"
            >
              <span className={s.doorIcon} aria-hidden="true">
                <ListTodo aria-hidden="true" strokeWidth={1.75} />
              </span>
              <span className={s.doorText}>
                <b>Your jobs</b>
                <span>Every job for this desk, by topic</span>
              </span>
              <span className={s.doorCount}>{mine.length}</span>
              <ChevronDown aria-hidden="true" className={s.caret} strokeWidth={1.75} />
            </button>
          </li>
        </ul>
      </div>

      {recent.length ? (
        <section className={s.section} aria-labelledby="ward-help-recent" data-testid="ward-help-recent">
          <h3 id="ward-help-recent" className={s.sectionHead}>
            Recently opened
          </h3>
          <div className={s.card}>
            <ul className={s.list}>
              {recent.map((task) => (
                <li key={task.id} className={s.task}>
                  <button
                    type="button"
                    className={s.taskHead}
                    onClick={() => reopen(task.id)}
                    data-testid={`ward-help-recent-${task.id}`}
                  >
                    <History aria-hidden="true" className={s.rowIcon} strokeWidth={1.75} />
                    <span className={s.taskName}>{task.title}</span>
                    <ChevronRight aria-hidden="true" className={s.caret} strokeWidth={1.75} />
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </section>
      ) : null}

      {/* Learning the app in one place: the desk tour, the welcome cards and practice, as one card of rows. */}
      <section className={s.section} aria-labelledby="ward-help-learn" data-testid="ward-help-learn">
        <h3 id="ward-help-learn" className={s.sectionHead}>
          Learn BedChart
        </h3>
        <div className={`${s.card} ${s.learn}`}>
          <TourRow role={role} onTour={onTour} />
          {/* The access admin records no ward work, so there is nothing to practise. */}
          {role === "admin" ? null : <PracticeWhenLive role={role} onShowMe={onShowMe} showMeOn={showMeOn} />}
        </div>
      </section>

      <section
        className={s.section}
        aria-labelledby="ward-help-jobs"
        data-testid="ward-help-tasks"
        id="ward-help-jobs-list"
      >
        <h3 id="ward-help-jobs" className={s.sectionHead}>
          {all ? "Your jobs" : "Most useful jobs"}
          {anyShowMe ? (
            <span className={s.legend}>
              <PlayMark />
              Show me on screen
            </span>
          ) : null}
        </h3>
        {all ? (
          <div className={s.chips} role="group" aria-label="Show jobs about" data-leave-free="">
            <button type="button" className={s.chip} aria-pressed={topic === "all"} onClick={() => setTopic("all")}>
              All
            </button>
            {counts.map((entry) => {
              const Icon = TOPIC_LOOK[entry.name].icon;
              return (
                <button
                  key={entry.name}
                  type="button"
                  className={s.chip}
                  aria-pressed={topic === entry.name}
                  onClick={() => setTopic(entry.name)}
                >
                  <Icon aria-hidden="true" strokeWidth={1.75} />
                  {TOPIC_LOOK[entry.name].chip}
                </button>
              );
            })}
          </div>
        ) : null}
        {all ? (
          groups.map((group) => {
            const Icon = TOPIC_LOOK[group.name].icon;
            return (
              <div key={group.name} className={s.section}>
                <h4 className={s.sectionHead}>
                  <Icon aria-hidden="true" className={s.sectionHeadGlyph} strokeWidth={1.75} />
                  {group.name}
                </h4>
                <div className={s.card}>
                  <ul className={s.list}>{group.tasks.map(row)}</ul>
                </div>
              </div>
            );
          })
        ) : (
          <div className={s.card}>
            <ul className={s.list}>{first.map(row)}</ul>
            {shown.length > FIRST ? (
              <ShowMoreRow onClick={() => setAll(true)} expanded={false}>
                All jobs
              </ShowMoreRow>
            ) : null}
          </div>
        )}
        {all && topic === "all" ? (
          <button type="button" className={s.inlineLink} onClick={() => setAll(false)}>
            Show the top jobs only
          </button>
        ) : null}
      </section>

      <p className={s.note}>
        Another desk&rsquo;s job?{" "}
        <button type="button" className={s.inlineLink} onClick={onSearch}>
          Search
        </button>{" "}
        covers every desk.
      </p>
    </>
  );
}

/**
 * On this screen: the screen's name and purpose, then Show me around this screen as the first row
 * (Start), then the screen's own jobs, the folded "How this screen works" and the printable guide.
 * It renders only inside the How to panel, above the jobs list.
 */
/** The jobs On this screen shows as tiles: this desk's jobs done on this page, the first four. */
function jobsHere(
  mine: readonly HowTo[],
  role: WardTourRole,
  home: string | undefined,
  pathname: string,
): readonly HowTo[] {
  return mine.filter((task) => howToHref(task.go, role, home)?.split("#")[0] === pathname).slice(0, HERE_TILES);
}

export function HelpHereCard({
  role,
  home,
  pathname,
  screen,
  showMeOn,
  onShowMe,
  onOpenJob,
}: {
  role: WardTourRole;
  home: string | undefined;
  pathname: string;
  screen: (ScreenHelp & { id: string }) | undefined;
  showMeOn: boolean;
  onShowMe: (id: string) => void;
  /** Any tile's job: opens its steps in How to (D-398); only Show me inside them starts the walk. */
  onOpenJob: (id: string) => void;
}) {
  const phone = useIsPhone();
  const access = useEffectiveWardAccess();
  const hereTiles = useMemo(
    () => jobsHere(tasksForDesk(role, access), role, home, pathname),
    [access, home, pathname, role],
  );
  // Item 29 (D-398): a job title always opens its steps; only Show me inside them starts the walk.
  const reveal = (id: string) => {
    recordHowToUsed(id, HOW_TO_IDS);
    onOpenJob(id);
  };
  return (
    <>
      {screen ? (
        <section className={`${s.card} ${s.here}`} aria-labelledby="ward-help-here" data-testid="ward-help-tasks-here">
          <div className={s.hereHead}>
            <p className={s.hereEyebrow}>On this screen</p>
            <h3 id="ward-help-here" className={s.hereTitle}>
              <span className="sr-only">On this screen: </span>
              {screen.title}
            </h3>
            <p className={s.herePurpose}>{screen.purpose}</p>
          </div>
          <HelpAroundRow
            role={role}
            home={home}
            pathname={pathname}
            screen={screen}
            showMeOn={showMeOn}
            onShowMe={onShowMe}
          />
          {hereTiles.length ? (
            <div className={s.tiles}>
              {hereTiles.map((task) => {
                return (
                  <button key={task.id} type="button" className={s.tile} onClick={() => reveal(task.id)}>
                    <span className={s.tileTitle}>{task.title}</span>
                    <span className={s.tileAction}>
                      {/* D-399: a tap opens the steps, so the tile shows the open chevron; the play mark sits
                          only beside Show me inside the answer. */}
                      <ChevronRight aria-hidden="true" className={s.caret} strokeWidth={1.75} />
                    </span>
                  </button>
                );
              })}
            </div>
          ) : null}
          <HowItWorks actions={phone ? (screen.phoneActions ?? screen.actions) : screen.actions} />
          {SCREEN_TOURS.some((tour) => tour.around === screen.id) ? (
            <a
              href={`/help/screens/${screen.id}.html`}
              target="_blank"
              rel="noopener noreferrer"
              className={s.printRow}
              data-testid="ward-help-screen-print"
            >
              <Printer aria-hidden="true" strokeWidth={1.75} />
              Printable screen guide (A4)
              <span className="sr-only"> (opens in a new tab)</span>
              <ExternalLink aria-hidden="true" className={s.printGo} strokeWidth={1.75} />
            </a>
          ) : null}
        </section>
      ) : null}
    </>
  );
}
