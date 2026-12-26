"use client";

// The Movements screen's Shape of the day panel and its transport and movement rows. Split out of
// movements-screen.tsx to keep that file under the line cap.
import { dayOf, minuteOfDay, type Instant, splitDuration } from "@/components/ward-management/ward-clock";
import { ChartColumn, CircleCheck } from "lucide-react";
import { StatusGlyph } from "@/components/wf";
import sh from "./movements-shape-of-day.module.css";
import { inEdWaitText, minutesInEdUntil } from "@/components/ward-management/ward-shared-figures";
import { startTransition, useId, useRef, type Dispatch, type KeyboardEvent, type SetStateAction } from "react";
import type { Movement, Referral, Unit } from "@/components/ward-management/ward-model";
import type { Patient } from "@/components/ward-management/ward-patients";
import { resolveSubjectPatient } from "@/components/ward-management/ward-patient-resolver";
import { type TransportLegRow } from "./movements-derivations";
import styles from "./movements.module.css";

/**
 * Shape of the day, redesigned (1 Nov 2026). Two graph tabs in Waiting's style: the flow across today
 * by hour (opened and resolved), and today's outcomes. Every number is a count over the synthetic
 * records on screen. How long people wait at each stage is counted on the Stages cards
 * (stage-wait-counts.tsx), which replaced the "Where they wait" grid (SA-02).
 */
type ShapeTab = "waiting" | "resolved";

export function ShapeOfTheDay({
  arrivedMovements,
  closedMovements,
  closedToday,
  didNotProceedMovements,
  now,
  openDetail,
  openMovements,
  patients,
  referrals,
  setShapeTab,
  shapeTab,
  units,
}: {
  arrivedMovements: Movement[];
  /** Every closed movement: the Flow today chart counts the calendar day from these, not the working-day list. */
  closedMovements: Movement[];
  closedToday: Movement[];
  didNotProceedMovements: Movement[];
  legs: TransportLegRow[];
  noTransportRecord: Movement[];
  now: Instant;
  openDetail: (id: string) => void;
  openMovements: Movement[];
  patients: Patient[];
  referrals: Referral[];
  setShapeTab: Dispatch<SetStateAction<ShapeTab>>;
  shapeTab: ShapeTab;
  unacceptedTransport: Movement[];
  units: Unit[];
  waitingMovements: Movement[];
}) {
  const tab = shapeTab;
  // WAI-ARIA tabs pattern: each tab controls its panel, one tab stop, arrows/Home/End move it.
  // Panels keep their own aria-label: aria-labelledby would override it with the tab text and count.
  const idPrefix = useId();
  const tabId = (id: string) => `${idPrefix}-tab-${id}`;
  const panelId = (id: string) => `${idPrefix}-panel-${id}`;
  const tabRefs = useRef(new Map<string, HTMLButtonElement>());

  // Flow today: opened and resolved in each hour since midnight.
  const today = dayOf(now);
  const hourNow = Math.floor(minuteOfDay(now) / 60);
  // The closed list runs 07:00 to 07:00 (D-338 item 3); this chart stays on the calendar day it says,
  // so it reads every closed movement, not that list (journeys closed 00:00 to 07:00 stay in).
  const closedSinceMidnight = closedMovements.filter(
    (movement) => movement.closure !== undefined && dayOf(movement.closure.at) === today,
  );
  const raised = [...openMovements, ...closedMovements].filter((movement) => dayOf(movement.openedAt) === today);
  const hours = Array.from({ length: hourNow + 1 }, (_, hour) => ({
    hour,
    opened: raised.filter((movement) => Math.floor(minuteOfDay(movement.openedAt) / 60) === hour).length,
    resolved: closedSinceMidnight.filter((movement) => Math.floor(minuteOfDay(movement.closure!.at) / 60) === hour)
      .length,
  }));
  const hourMax = Math.max(1, ...hours.flatMap((row) => [row.opened, row.resolved]));
  const net = raised.length - closedSinceMidnight.length;

  // Outcomes: arrived against did not proceed, and how long the arrivals took.
  // Item 2c: the median leaves out anyone with no ED arrival recorded (an aggregate).
  const took = arrivedMovements
    .map((movement) => minutesInEdUntil(movement, movement.closure?.at ?? now))
    .filter((minutes) => minutes !== undefined)
    .sort((a, b) => a - b);
  const medianTook = took.length ? took[Math.floor((took.length - 1) / 2)] : undefined;
  const name = (movement: Movement) => resolveSubjectPatient(movement, { patients, referrals }).formalName;
  const wardOf = (movement: Movement) => units.find((unit) => unit.id === movement.acceptedUnitId)?.name ?? "No ward";

  const tabs = [
    { id: "waiting" as const, label: "Flow today", Icon: ChartColumn, value: undefined },
    { id: "resolved" as const, label: "Outcomes", Icon: CircleCheck, value: closedToday.length },
  ];

  const onTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    const index = tabs.findIndex((entry) => entry.id === tab);
    const next =
      event.key === "ArrowRight"
        ? (index + 1) % tabs.length
        : event.key === "ArrowLeft"
          ? (index - 1 + tabs.length) % tabs.length
          : event.key === "Home"
            ? 0
            : event.key === "End"
              ? tabs.length - 1
              : undefined;
    if (next === undefined) return;
    event.preventDefault();
    const nextId = tabs[next].id;
    startTransition(() => setShapeTab(nextId));
    tabRefs.current.get(nextId)?.focus();
  };

  return (
    <div className={sh.shape}>
      <div className={sh.tabs} role="tablist" aria-label="Shape of the day">
        {tabs.map(({ id, label, Icon, value }) => (
          <button
            key={id}
            ref={(node) => {
              if (node) tabRefs.current.set(id, node);
              else tabRefs.current.delete(id);
            }}
            id={tabId(id)}
            type="button"
            role="tab"
            aria-selected={tab === id}
            aria-controls={tab === id ? panelId(id) : undefined}
            tabIndex={tab === id ? 0 : -1}
            className={sh.tab}
            onClick={() => startTransition(() => setShapeTab(id))}
            onKeyDown={onTabKeyDown}
          >
            <Icon size={14} aria-hidden="true" />
            {label}
            {value === undefined ? null : <span className={sh.tabCount}>{value}</span>}
          </button>
        ))}
      </div>

      {tab === "waiting" ? (
        <div className={sh.panel} role="tabpanel" id={panelId("waiting")} aria-label="Flow today">
          <dl className={sh.figures}>
            <div>
              <dt>Raised today</dt>
              <dd>{raised.length}</dd>
            </div>
            <div>
              <dt>Resolved today</dt>
              <dd>{closedSinceMidnight.length}</dd>
            </div>
            <div>
              <dt>Net change</dt>
              <dd>{net > 0 ? `+${net}` : net}</dd>
            </div>
            <div>
              <dt>Still open</dt>
              <dd>{openMovements.length}</dd>
            </div>
          </dl>
          <div
            className={sh.chart}
            role="img"
            aria-label={`By hour since midnight: ${raised.length} raised and ${closedSinceMidnight.length} resolved today.`}
          >
            {hours.map((row) => (
              <div
                key={row.hour}
                className={sh.hour}
                title={`${String(row.hour).padStart(2, "0")}:00 to ${String(row.hour + 1).padStart(2, "0")}:00: ${row.opened} raised, ${row.resolved} resolved`}
                data-now={row.hour === hourNow ? "true" : undefined}
              >
                <span className={sh.bars}>
                  <i data-series="opened" style={{ height: `${(row.opened / hourMax) * 100}%` }} />
                  <i data-series="resolved" style={{ height: `${(row.resolved / hourMax) * 100}%` }} />
                </span>
                <span className={sh.hourLabel}>
                  {row.hour % 3 === 0 || row.hour === hourNow ? String(row.hour).padStart(2, "0") : ""}
                </span>
              </div>
            ))}
          </div>
          <ul className={sh.legend}>
            <li>
              <i data-series="opened" aria-hidden="true" />
              Raised
            </li>
            <li>
              <i data-series="resolved" aria-hidden="true" />
              Resolved
            </li>
          </ul>
        </div>
      ) : null}

      {tab === "resolved" ? (
        <div className={sh.panel} role="tabpanel" id={panelId("resolved")} aria-label="Outcomes today">
          <dl className={sh.figures}>
            <div>
              <dt>
                <StatusGlyph tone="success" size={9} />
                Arrived
              </dt>
              <dd>{arrivedMovements.length}</dd>
            </div>
            <div>
              <dt>
                <StatusGlyph tone="closed" size={9} />
                Did not proceed
              </dt>
              <dd>{didNotProceedMovements.length}</dd>
            </div>
            <div>
              <dt>Typical time to arrive</dt>
              <dd>{medianTook === undefined ? "None yet" : splitDuration(medianTook)}</dd>
            </div>
          </dl>
          {closedToday.length === 0 ? (
            <p className={styles.absent}>Nothing has been resolved today.</p>
          ) : (
            <div className={sh.outcomeCols}>
              {[
                { id: "arrived", title: "Arrived", list: arrivedMovements },
                { id: "dnp", title: "Did not proceed", list: didNotProceedMovements },
              ].map((col) =>
                col.list.length === 0 ? null : (
                  <section key={col.id} className={sh.outcomeCol} aria-label={col.title}>
                    <h4>
                      {col.title} <span>{col.list.length}</span>
                    </h4>
                    <ul>
                      {col.list.map((movement) => (
                        <li key={movement.id}>
                          <button type="button" className={sh.outcomeRow} onClick={() => openDetail(movement.id)}>
                            <strong>{name(movement)}</strong>
                            <span className={sh.outcomeTime}>
                              {inEdWaitText(movement, movement.closure?.at ?? now, splitDuration)}
                            </span>
                            <small>{col.id === "arrived" ? wardOf(movement) : movement.closure?.reason}</small>
                          </button>
                        </li>
                      ))}
                    </ul>
                  </section>
                ),
              )}
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}
