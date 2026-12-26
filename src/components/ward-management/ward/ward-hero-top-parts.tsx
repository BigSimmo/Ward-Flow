import { HeroAct, HeroFigures, SrOnly, WindowWord } from "@/components/wf";
import type { Unit } from "@/components/ward-management/ward-model";
import type { BedStateCounts } from "@/components/ward-management/ward-bed-states";
import type { WardBedFilter } from "./ward-telemetry-ribbon";
import styles from "./ward-hero-top-parts.module.css";

/** Count label "Label · window" (shared parts spec 2): the kit's window word, in the hero's quiet ink. */
function windowed(label: string, window: Parameters<typeof WindowWord>[0]["word"]) {
  return (
    <>
      {label}
      <WindowWord word={window} className={styles.win} />
    </>
  );
}

export type WardHeroTopInput = {
  unit: Unit;
  states: BedStateCounts;
  /** Wave 4 (ruling 9): accepted people coming to this ward, the Arrivals · today figure. */
  arrivalsToday: number;
  openArrivals: () => void;
  actNowCount: number;
  /** Audit two B7: the decisions due plus overdue, the same count as the Decisions tab badge. */
  decisionsDue: number;
  /** Decisions is the open tab: its own count is the one total on the page, so the step leaves it out. */
  decisionsOpen?: boolean;
  /** Something on Decisions is past its time (the morning numbers), so the step is red; else amber. */
  decisionsOverdue: boolean;
  /** REG-225: the morning numbers are still to confirm, so a single decision can be named. */
  rollupOpen?: boolean;
  /** D-214 item 4: a stale ward count's age ("20 h"), said beside Ready so it never reads as current. */
  countOld?: string;
  /** Audit two #115: opens the first decision still due. */
  openNextDecision: () => void;
  /** Referrals still waiting for this ward's answer: the step opens the longest wait first. */
  waitingReferrals?: number;
  /** Those of them that are bed requests: the only waiting referrals `decisionsDue` counts. */
  waitingBedRequests?: number;
  /** Ruling 10: stays with no observation level recorded (`obsNotRecordedCount`, ward-screen-derivations). */
  obsNotRecorded: number;
  /** The bed board's filter, so a figure that sets it says it is pressed. */
  bedFilter: WardBedFilter;
  pickBedFilter: (next: WardBedFilter) => void;
  openShiftTodo: () => void;
};

/**
 * Page tops (Josh approved, 9 Nov 2026): the ward hero's figures and its one next step, as Home's top.
 * Every value is one the ward screen already derived; a figure filters the bed board. UX review (D-270):
 * the Checking band left the hero for the page's checks card (`wardHeroFoot` in ward-screen), so the
 * check counts are read there.
 */
export function wardHeroTopParts({
  unit,
  states,
  arrivalsToday,
  openArrivals,
  decisionsDue,
  decisionsOpen = false,
  decisionsOverdue,
  rollupOpen = false,
  countOld,
  openNextDecision,
  waitingReferrals = 0,
  waitingBedRequests = waitingReferrals,
  bedFilter,
  pickBedFilter,
  openShiftTodo,
}: WardHeroTopInput) {
  // D-179 item 8: the beds still being made ready, said beside Ready (`bedStates` fills it from
  // `bedsPendingPreparation`), as the Ward answer and the shortlist say it.
  const pendingPreparation = states.beingMadeReady;
  const wardFigures = (
    <HeroFigures
      label="Ward capacity"
      items={[
        {
          id: "ready",
          // D-179 item 8: Ready leaves out beds still being made ready, which are said beside it.
          value: <span data-testid="ward-hero-ready">{states.ready}</span>,
          label: (
            <>
              {windowed("Ready", "now")}
              {pendingPreparation > 0 ? (
                <span data-testid="ward-hero-being-made-ready">{`, ${pendingPreparation} being made ready`}</span>
              ) : null}
              {countOld ? <span data-testid="ward-hero-count-old">{`, count ${countOld} old`}</span> : null}
            </>
          ),
          onClick: () => pickBedFilter("free"),
          pressed: bedFilter === "free",
          testId: "ward-hero",
        },
        {
          id: "occupied",
          value: states.occupied,
          unit: (
            <>
              <span aria-hidden="true"> / </span>
              <SrOnly> of </SrOnly>
              {unit.beds}
            </>
          ),
          label: windowed("Occupied", "now"),
          onClick: () => pickBedFilter("occupied"),
          pressed: bedFilter === "occupied",
        },
        {
          // Ruling 9 (D-191): replaces "ready by 15:00", which counted releases past their date.
          id: "arrivals",
          value: arrivalsToday,
          label: windowed("Arrivals", "today"),
          onClick: openArrivals,
          testId: "ward-hero-arrivals",
        },
      ]}
    />
  );
  // Audit two B7 and #115 (Josh decides): one count family with the Decisions tab, and the step opens
  // the next decision due. With nothing due the step opens This shift, as before.
  // REG-225: with one decision due, the button says the job.
  const nextLabel =
    decisionsDue === 1
      ? waitingReferrals > 0
        ? "Answer the referral"
        : rollupOpen
          ? "Confirm morning numbers"
          : "Open the discharge"
      : waitingReferrals > 0
        ? "Open next: oldest referral"
        : "Open next: first decision";
  // The step opens a waiting referral first (18 Dec 2026). When that referral is not the one decision
  // counted, the title names the decision, so the two are never read as the same job.
  const onlyDecision =
    decisionsDue === 1 && waitingReferrals > 0 && waitingBedRequests === 0
      ? rollupOpen
        ? ": morning numbers"
        : ": a discharge"
      : "";
  const wardAct =
    decisionsDue > 0 ? (
      <HeroAct
        tone={decisionsOverdue ? "danger" : "warning"}
        title={
          decisionsOpen
            ? "Decisions due"
            : `${decisionsDue} ${decisionsDue === 1 ? "decision" : "decisions"} due${onlyDecision}`
        }
        action={{
          label: nextLabel,
          phoneLabel: "Open",
          onClick: openNextDecision,
          testId: "ward-hero-act-now",
        }}
      />
    ) : (
      <HeroAct
        tone="calm"
        title="No decisions due"
        action={{ label: "Open this shift", phoneLabel: "Open", onClick: openShiftTodo, testId: "ward-hero-act-now" }}
      />
    );
  return { wardFigures, wardAct };
}
